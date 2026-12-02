/*
 * Cloudflare Worker: живий стан повітряних тривог для розкладу УДХТУ.
 *
 * Навіщо: GitHub Actions cron у цьому репозиторії відстає на 9–11 годин і просто
 * викидає п'ятихвилинний розклад, тому знімок там неможливий. Тут cron Worker'а
 * щохвилини опитує alerts.in.ua, а відвідувачі читають готовий знімок з KV —
 * GitHub і токен повністю поза гарячим шляхом.
 *
 * Токен alerts.in.ua живе лише як секрет Worker (ALERTS_TOKEN) і ніколи не
 * потрапляє ні в репозиторій, ні в браузер.
 *
 * Схема:
 *   scheduled() → alerts.in.ua → buildSnapshot() → KV[dnipro]
 *   fetch()     → KV[dnipro] → JSON з CORS
 * Якщо upstream впав, KV не чіпаємо: старий знімок продовжує віддаватися, а
 * клієнт сам показує «Дані застаріли» після 15 хвилин.
 */
import { buildSnapshot } from '../shared/alerts-snapshot.mjs';

const API_URL = 'https://api.alerts.in.ua/v1/alerts/active.json';

/* Один ключ на місто: знімок і час останньої вдалої перевірки лежать разом,
   тому кожне оновлення — це один запис у KV. */
const STATE_KEY = 'dnipro';

/* Переписуємо KV навіть без змін раз на 3 хвилини. Це не марна робота: `generated`
   означає «на який момент дані перевірені», і саме його показує сайт. Без такого
   запису тихий період заморожує мітку часу, і клієнт через 15 хвилин помилково
   малює «Дані застаріли», хоча cron щохвилини бачить той самий спокій.
   480 записів на добу вкладаються у безкоштовні 1000. */
const HEARTBEAT_MS = 3 * 60 * 1000;

const CLIENT_MAX_AGE = 30;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400'
};

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...CORS,
      ...headers
    }
  });
}

function storeFor(env, deps) {
  if ('store' in deps) return deps.store;
  const kv = env && env.ALERTS;
  return kv && typeof kv.get === 'function' ? kv : null;
}

/* Порівнюємо лише змістовну частину: `generated` і `checked` змінюються
   щоразу, тому за ними не можна визначати, чи змінилася тривога. */
export function fingerprint(snapshot) {
  return JSON.stringify({
    area: snapshot.area,
    active: snapshot.active,
    alerts: snapshot.alerts
  });
}

async function readState(store) {
  if (!store) return null;
  try {
    const value = await store.get(STATE_KEY, 'json');
    if (!value || typeof value !== 'object') return null;
    if (!value.snapshot || typeof value.snapshot !== 'object') return null;
    return value;
  } catch (error) {
    return null;
  }
}

async function writeState(store, state) {
  if (!store) return false;
  try {
    await store.put(STATE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    return false;
  }
}

async function fetchSnapshot(token, fetchImpl, generated) {
  const response = await fetchImpl(API_URL + '?token=' + encodeURIComponent(token), {
    headers: { accept: 'application/json' }
  });

  if (!response.ok) {
    throw new Error('alerts.in.ua responded ' + response.status);
  }

  return buildSnapshot(await response.json(), { now: generated });
}

/**
 * Опитує API і, якщо стан змінився (або минуло 3 хвилини), оновлює KV.
 * Кидає помилку, якщо секрет не заданий або upstream недоступний — виклик
 * вирішує, що робити: `scheduled` просто логує, `fetch` віддає старий знімок.
 */
export async function refreshSnapshot(env = {}, deps = {}) {
  const token = env.ALERTS_TOKEN;
  if (!token) {
    const error = new Error('not_configured');
    error.code = 'not_configured';
    throw error;
  }

  const now = deps.now || Date.now;
  const generated = new Date(now()).toISOString();
  const snapshot = await fetchSnapshot(token, deps.fetchImpl || globalThis.fetch, generated);

  const store = storeFor(env, deps);
  const previous = await readState(store);

  const changed = !previous || fingerprint(previous.snapshot) !== fingerprint(snapshot);
  const checkedAt = previous && Date.parse(previous.checkedAt);
  const heartbeatDue = !Number.isFinite(checkedAt) || now() - checkedAt >= HEARTBEAT_MS;

  if (!changed && !heartbeatDue) {
    return { snapshot: previous.snapshot, checkedAt: previous.checkedAt, wrote: false };
  }

  /* Пишемо свіжий знімок навіть коли тривог не побільшало: `generated` — це
     «станом на», і після перевірки він має дорівнювати часу перевірки, інакше
     сайт показує стару мітку й сам себе оголошує застарілим. */
  const state = { checkedAt: generated, snapshot };
  await writeState(store, state);

  return { snapshot, checkedAt: generated, wrote: true };
}

function ageHeaders(state) {
  const generated = Date.parse(state.snapshot && state.snapshot.generated);
  const age = Number.isFinite(generated) ? Math.max(0, Date.now() - generated) : null;
  return age === null ? {} : { 'x-snapshot-age': String(Math.round(age / 1000)) };
}

/**
 * Ядро обробника, винесене окремо, щоб його можна було тестувати в Node
 * без Workers-рантайму: KV і fetch інжектуються через `deps`.
 */
export async function handleAlertsRequest(request, env = {}, deps = {}) {
  if (request.method === 'HEAD') {
    /* HEAD віддає ті самі заголовки без тіла: клієнтам він не потрібен, але
       health-чеки й моніторинги інколи ним користуються. */
    const response = await handleAlertsRequest(new Request(request.url), env, deps);
    return new Response(null, { status: response.status, headers: response.headers });
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  if (request.method !== 'GET') {
    return json({ error: 'method_not_allowed' }, 405, { allow: 'GET, OPTIONS' });
  }

  const store = storeFor(env, deps);
  const state = await readState(store);

  if (state) {
    return json(state.snapshot, 200, {
      'cache-control': 'public, max-age=' + CLIENT_MAX_AGE + ', stale-while-revalidate=60',
      'x-cache': 'KV',
      'x-checked-at': state.checkedAt,
      ...ageHeaders(state)
    });
  }

  /* KV порожній (перший деплой або cron ще не встиг): пробуємо самі, щоб
     сайт не показував «недоступний» на рівному місці. */
  if (!env.ALERTS_TOKEN) {
    return json({ error: 'not_configured' }, 503, {
      'cache-control': 'no-store',
      'x-cache': 'BYPASS'
    });
  }

  try {
    const result = await refreshSnapshot(env, { ...deps, store });
    return json(result.snapshot, 200, {
      'cache-control': 'public, max-age=' + CLIENT_MAX_AGE + ', stale-while-revalidate=60',
      'x-cache': 'LIVE',
      'x-checked-at': result.checkedAt,
      ...ageHeaders({ snapshot: result.snapshot })
    });
  } catch (error) {
    return json({ error: 'upstream_unavailable' }, 503, {
      'cache-control': 'no-store',
      'x-cache': 'MISS'
    });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/alerts.json') {
      return handleAlertsRequest(request, env);
    }

    if (url.pathname === '/' || url.pathname === '/health') {
      return json({
        service: 'udhtu-alerts',
        endpoint: '/alerts.json',
        configured: Boolean(env && env.ALERTS_TOKEN),
        storage: Boolean(env && env.ALERTS),
        source: 'alerts.in.ua / eTryvoga, city → raion → oblast',
        site: 'https://mixmaxdp.github.io/schedule/'
      });
    }

    return json({ error: 'not_found' }, 404);
  },

  async scheduled(controller, env, ctx, deps) {
    return runScheduled(controller, env, ctx, deps);
  }
};

/**
 * Тіло cron-запуску, винесене окремо, щоб тести могли підмінити fetch і KV.
 * Ніколи не кидає: збій upstream не має валити розклад Worker'а, а старий
 * знімок у KV і далі обслуговує сайт.
 */
export async function runScheduled(controller, env = {}, ctx = null, deps = {}) {
  const run = refreshSnapshot(env, {
    ...deps,
    now: deps.now ||
      (() => (controller && controller.scheduledTime) || Date.now())
  }).then(
    (result) => {
      console.log(result.wrote ? 'snapshot updated' : 'snapshot unchanged');
      return result;
    },
    (error) => {
      console.error('alerts refresh failed: ' + error.message);
      return null;
    }
  );

  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(run);
  return run;
}
