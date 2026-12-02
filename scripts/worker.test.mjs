/* Тести Cloudflare Worker'а без Workers-рантайму: KV і fetch інжектуються. */
import test from 'node:test';
import assert from 'node:assert/strict';

import worker, {
  fingerprint,
  handleAlertsRequest,
  refreshSnapshot,
  runScheduled
} from '../cloudflare/worker.js';

const T0 = Date.parse('2026-12-02T09:00:00.000Z');
const MINUTE = 60 * 1000;

function fakeStore() {
  const data = new Map();
  let writes = 0;

  return {
    data,
    get writes() { return writes; },
    async get(key, type) {
      const raw = data.get(key);
      if (raw === undefined) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      data.set(key, value);
      writes += 1;
    }
  };
}

function cityAlert(started) {
  return {
    id: 'a1',
    location_title: 'м. Дніпро',
    location_oblast: 'Дніпропетровська область',
    location_type: 'city',
    alert_type: 'air_raid',
    alert_level: 'red',
    started_at: started || '2026-12-02T08:42:00.000Z',
    finished_at: null
  };
}

/* Фейковий upstream: віддає задані рядки й рахує виклики. */
function upstream(rows, status = 200) {
  const calls = [];
  const fetchImpl = (url, options) => {
    calls.push({ url, options });
    return Promise.resolve(new Response(JSON.stringify({ alerts: rows }), {
      status,
      headers: { 'content-type': 'application/json' }
    }));
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

function failing() {
  const fetchImpl = () => Promise.reject(new TypeError('network down'));
  fetchImpl.calls = [];
  return fetchImpl;
}

const get = (path = '/alerts.json') => new Request('https://w.example' + path);
const env = (extra = {}) => ({ ALERTS_TOKEN: 'tok', ...extra });

test('answers 503 when the secret is missing and storage is empty', async () => {
  const response = await handleAlertsRequest(get(), {}, { store: fakeStore(), now: () => T0 });

  assert.equal(response.status, 503);
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.equal(response.headers.get('x-cache'), 'BYPASS');
  assert.deepEqual(await response.json(), { error: 'not_configured' });
});

test('builds a snapshot on a cold cache and stores it', async () => {
  const store = fakeStore();
  const fetchImpl = upstream([cityAlert()]);

  const response = await handleAlertsRequest(get(), env(), {
    store, fetchImpl, now: () => T0
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-cache'), 'LIVE');
  assert.match(response.headers.get('cache-control'), /max-age=30/);
  assert.equal(body.active, true);
  assert.equal(body.area, 'м. Дніпро');
  assert.equal(body.generated, '2026-12-02T09:00:00.000Z');
  assert.equal(fetchImpl.calls.length, 1);
  assert.match(
    fetchImpl.calls[0].url,
    /^https:\/\/api\.alerts\.in\.ua\/v1\/alerts\/active\.json\?token=tok$/
  );
  assert.equal(JSON.stringify(body).includes('tok'), false);
  assert.equal(store.writes, 1);
});

test('serves the stored snapshot without touching upstream', async () => {
  const store = fakeStore();
  await refreshSnapshot(env(), { store, fetchImpl: upstream([cityAlert()]), now: () => T0 });

  const idle = upstream([cityAlert()]);
  const response = await handleAlertsRequest(get(), env(), {
    store, fetchImpl: idle, now: () => T0 + MINUTE
  });

  assert.equal(response.headers.get('x-cache'), 'KV');
  assert.equal(response.headers.get('x-checked-at'), '2026-12-02T09:00:00.000Z');
  assert.equal(idle.calls.length, 0);
  assert.equal((await response.json()).active, true);
});

test('is a no-op while the state is unchanged inside the heartbeat window', async () => {
  const store = fakeStore();
  const once = await refreshSnapshot(env(), {
    store, fetchImpl: upstream([cityAlert()]), now: () => T0
  });
  const twice = await refreshSnapshot(env(), {
    store, fetchImpl: upstream([cityAlert()]), now: () => T0 + 2 * MINUTE
  });

  assert.equal(once.wrote, true);
  assert.equal(twice.wrote, false);
  assert.equal(twice.snapshot.generated, '2026-12-02T09:00:00.000Z');
  assert.equal(store.writes, 1);
});

test('rewrites the state on heartbeat so the timestamp stays honest', async () => {
  const store = fakeStore();
  await refreshSnapshot(env(), { store, fetchImpl: upstream([cityAlert()]), now: () => T0 });

  const beat = await refreshSnapshot(env(), {
    store,
    fetchImpl: upstream([cityAlert()]),
    now: () => T0 + 4 * MINUTE
  });

  assert.equal(beat.wrote, true);
  assert.equal(beat.checkedAt, '2026-12-02T09:04:00.000Z');
  /* `generated` — це «станом на»: після перевірки він мусить оновитися, інакше
     тихий період показує стару мітку й смуга сама себе оголошує застарілою. */
  assert.equal(beat.snapshot.generated, '2026-12-02T09:04:00.000Z');
  assert.deepEqual(beat.snapshot.alerts, [
    {
      type: 'air_raid',
      label: 'Повітряна тривога',
      level: 'red',
      started: '2026-12-02T08:42:00.000Z'
    }
  ]);
  assert.equal(store.writes, 2);
});

test('a served quiet snapshot never looks stale while the cron is alive', async () => {
  const store = fakeStore();
  const envWithStore = env();

  /* 12 хвилин тиші: три серцебиття, жодної зміни тривог. */
  for (let minute = 0; minute <= 12; minute += 3) {
    await refreshSnapshot(envWithStore, {
      store, fetchImpl: upstream([]), now: () => T0 + minute * MINUTE
    });
  }

  const response = await handleAlertsRequest(get(), envWithStore, {
    store, now: () => T0 + 12 * MINUTE
  });
  const body = await response.json();

  assert.equal(body.active, false);
  assert.equal(body.generated, '2026-12-02T09:12:00.000Z');
  assert.ok(T0 + 12 * MINUTE - Date.parse(body.generated) < 15 * MINUTE);
});

test('adopts a changed alert set immediately', async () => {
  const store = fakeStore();
  await refreshSnapshot(env(), { store, fetchImpl: upstream([cityAlert()]), now: () => T0 });

  const quiet = await refreshSnapshot(env(), {
    store, fetchImpl: upstream([]), now: () => T0 + MINUTE
  });

  assert.equal(quiet.wrote, true);
  assert.equal(quiet.snapshot.active, false);
  assert.equal(quiet.snapshot.generated, '2026-12-02T09:01:00.000Z');
});

test('keeps the last good snapshot when upstream breaks', async () => {
  const store = fakeStore();
  await refreshSnapshot(env(), { store, fetchImpl: upstream([cityAlert()]), now: () => T0 });

  await assert.rejects(
    refreshSnapshot(env(), { store, fetchImpl: failing(), now: () => T0 + 10 * MINUTE }),
    /network down/
  );

  const response = await handleAlertsRequest(get(), env(), {
    store, fetchImpl: failing(), now: () => T0 + 10 * MINUTE
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-cache'), 'KV');
  assert.equal((await response.json()).area, 'м. Дніпро');
  assert.equal(store.writes, 1);
});

test('answers 503 when upstream breaks and nothing is stored', async () => {
  const response = await handleAlertsRequest(get(), env(), {
    store: fakeStore(), fetchImpl: failing(), now: () => T0
  });

  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { error: 'upstream_unavailable' });
});

test('answers 503 when upstream returns an error status', async () => {
  const response = await handleAlertsRequest(get(), env(), {
    store: fakeStore(), fetchImpl: upstream([], 401), now: () => T0
  });

  assert.equal(response.status, 503);
});

test('reports a quiet snapshot when upstream has no alerts', async () => {
  const response = await handleAlertsRequest(get(), env(), {
    store: fakeStore(), fetchImpl: upstream([]), now: () => T0
  });
  const body = await response.json();

  assert.equal(body.active, false);
  assert.deepEqual(body.alerts, []);
});

test('ignores the cache-busting query when reading the store', async () => {
  const store = fakeStore();
  await refreshSnapshot(env(), { store, fetchImpl: upstream([]), now: () => T0 });

  const idle = upstream([]);
  const second = await handleAlertsRequest(get('/alerts.json?t=2'), env(), {
    store, fetchImpl: idle, now: () => T0
  });

  assert.equal(second.headers.get('x-cache'), 'KV');
  assert.equal(idle.calls.length, 0);
});

test('handles CORS preflight, HEAD and rejects other methods', async () => {
  const preflight = await handleAlertsRequest(
    new Request('https://w.example/alerts.json', { method: 'OPTIONS' }),
    {},
    { store: fakeStore() }
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'GET, OPTIONS');

  const store = fakeStore();
  await refreshSnapshot(env(), { store, fetchImpl: upstream([cityAlert()]), now: () => T0 });
  const head = await handleAlertsRequest(
    new Request('https://w.example/alerts.json', { method: 'HEAD' }),
    env(),
    { store }
  );
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('x-cache'), 'KV');
  assert.equal(await head.text(), '');

  const post = await handleAlertsRequest(
    new Request('https://w.example/alerts.json', { method: 'POST' }),
    {},
    { store: fakeStore() }
  );
  assert.equal(post.status, 405);
});

test('exposes health and 404 for unknown paths', async () => {
  const health = await worker.fetch(new Request('https://w.example/health'), env({ ALERTS: {} }));
  assert.equal(health.status, 200);
  const body = await health.json();
  assert.equal(body.configured, true);
  assert.equal(body.storage, true);

  const root = await worker.fetch(new Request('https://w.example/'), {});
  assert.equal((await root.json()).configured, false);

  const missing = await worker.fetch(new Request('https://w.example/nope'), {});
  assert.equal(missing.status, 404);
});

test('still serves live data without a KV binding', async () => {
  const response = await handleAlertsRequest(get(), env(), {
    store: null, fetchImpl: upstream([cityAlert()]), now: () => T0
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-cache'), 'LIVE');
  assert.equal((await response.json()).active, true);
});

test('fingerprint ignores timestamps but notices alert changes', () => {
  const base = { area: 'м. Дніпро', active: true, alerts: [{ started: '2026-12-02T08:42:00.000Z' }] };
  const sameWithNewTime = {
    generated: '2026-12-02T09:05:00.000Z',
    ...base
  };

  assert.equal(fingerprint(base), fingerprint(sameWithNewTime));
  assert.notEqual(
    fingerprint(base),
    fingerprint({ ...base, alerts: [] })
  );
});

test('scheduled run refreshes the store from scheduledTime', async () => {
  const store = fakeStore();
  const fetchImpl = upstream([cityAlert()]);
  let waited = null;

  const result = await worker.scheduled(
    { scheduledTime: T0 },
    env({ ALERTS: store }),
    { waitUntil: (promise) => { waited = promise; } },
    { store, fetchImpl }
  );

  assert.equal(result.wrote, true);
  assert.equal(result.snapshot.generated, '2026-12-02T09:00:00.000Z');
  assert.equal(store.writes, 1);
  assert.equal(fetchImpl.calls.length, 1);
  assert.equal(typeof waited.then, 'function');
});

test('scheduled run survives an upstream failure without clearing the store', async () => {
  const store = fakeStore();
  await refreshSnapshot(env(), { store, fetchImpl: upstream([cityAlert()]), now: () => T0 });

  const result = await runScheduled(
    { scheduledTime: T0 + 10 * MINUTE },
    env({ ALERTS: store }),
    null,
    { store, fetchImpl: failing() }
  );

  assert.equal(result, null);
  assert.equal(store.writes, 1);
  assert.equal((await store.get('dnipro', 'json')).snapshot.active, true);
});
