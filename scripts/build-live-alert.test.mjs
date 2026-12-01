/* Тести генератора живого знімка тривог. Мережа не потрібна — лише фікстури.
   Форма фікстур повторює реальну відповідь alerts.in.ua: місто, громада, район. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSnapshot, matchesLocation } from './build-live-alert.mjs';

const NOW = new Date('2026-12-01T08:20:00.000Z');

function alert(overrides) {
  return {
    id: 1,
    location_title: 'м. Дніпро',
    location_oblast: 'Дніпропетровська область',
    location_type: 'city',
    alert_type: 'air_raid',
    alert_level: 'red',
    started_at: '2026-12-01T08:09:19.000Z',
    finished_at: null,
    ...overrides
  };
}

test('keeps the city-level air raid and stamps the generation time', () => {
  const snapshot = buildSnapshot({ alerts: [alert()] }, { now: NOW });

  assert.equal(snapshot.generated, '2026-12-01T08:20:00.000Z');
  assert.equal(snapshot.oblast, 'Дніпропетровська область');
  assert.equal(snapshot.area, 'м. Дніпро');
  assert.equal(snapshot.active, true);
  assert.deepEqual(snapshot.alerts, [
    {
      type: 'air_raid',
      label: 'Повітряна тривога',
      level: 'red',
      started: '2026-12-01T08:09:19.000Z'
    }
  ]);
});

test('prefers the city over its hromada and raion duplicates', () => {
  const snapshot = buildSnapshot({
    alerts: [
      alert({ id: 1 }),
      alert({ id: 2, location_title: 'Дніпровська територіальна громада', location_type: 'hromada' }),
      alert({ id: 3, location_title: 'Дніпровський район', location_type: 'raion' })
    ]
  }, { now: NOW });

  assert.equal(snapshot.area, 'м. Дніпро');
  assert.equal(snapshot.alerts.length, 1);
});

test('falls back to the raion when the city row is missing', () => {
  const snapshot = buildSnapshot({
    alerts: [alert({ id: 4, location_title: 'Дніпровський район', location_type: 'raion' })]
  }, { now: NOW });

  assert.equal(snapshot.area, 'Дніпровський район');
  assert.equal(snapshot.active, true);
});

test('falls back to the oblast only when nothing closer exists', () => {
  const snapshot = buildSnapshot({
    alerts: [alert({ id: 5, location_title: 'Дніпропетровська область', location_type: 'oblast' })]
  }, { now: NOW });

  assert.equal(snapshot.area, 'Дніпропетровська область');
  assert.equal(snapshot.active, true);
});

test('ignores other cities and raions of the same oblast', () => {
  const snapshot = buildSnapshot({
    alerts: [
      alert({ id: 6, location_title: 'м. Кривий Ріг' }),
      alert({ id: 7, location_title: 'Криворізький район', location_type: 'raion' }),
      alert({ id: 8, location_title: 'м. Нікополь' }),
      alert({ id: 9, location_title: 'Покровська територіальна громада', location_type: 'hromada' })
    ]
  }, { now: NOW });

  assert.equal(snapshot.active, false);
  assert.deepEqual(snapshot.alerts, []);
  assert.equal(snapshot.area, 'м. Дніпро');
});

test('ignores the same city name from another oblast', () => {
  const snapshot = buildSnapshot({
    alerts: [alert({ location_oblast: 'Інша область', location_title: 'м. Дніпро' })]
  }, { now: NOW });

  assert.equal(snapshot.active, false);
});

test('does not mix levels: a nearby hromada does not light up the city', () => {
  const snapshot = buildSnapshot({
    alerts: [
      alert({ id: 10, location_title: 'Покровська територіальна громада', location_type: 'hromada', alert_type: 'artillery_shelling' }),
      alert({ id: 11, location_title: 'Марганецька територіальна громада', location_type: 'hromada', alert_type: 'artillery_shelling' })
    ]
  }, { now: NOW });

  assert.equal(snapshot.active, false);
});

test('reports a quiet snapshot when the api returns nothing', () => {
  const snapshot = buildSnapshot({ alerts: [] }, { now: NOW });

  assert.equal(snapshot.active, false);
  assert.deepEqual(snapshot.alerts, []);
});

test('sorts several alerts of the city from the earliest start', () => {
  const snapshot = buildSnapshot({
    alerts: [
      alert({ id: 12, started_at: '2026-12-01T09:40:00.000Z' }),
      alert({ id: 13, started_at: '2026-12-01T08:09:00.000Z', alert_type: 'artillery_shelling' })
    ]
  }, { now: NOW });

  assert.deepEqual(snapshot.alerts.map((row) => row.started), [
    '2026-12-01T08:09:00.000Z',
    '2026-12-01T09:40:00.000Z'
  ]);
  assert.equal(snapshot.alerts[0].label, 'Загроза обстрілу');
});

test('collapses duplicate ids', () => {
  const snapshot = buildSnapshot({
    alerts: [alert({ id: 14 }), alert({ id: 14 })]
  }, { now: NOW });

  assert.equal(snapshot.alerts.length, 1);
});

test('falls back to a readable label for unknown alert types', () => {
  const snapshot = buildSnapshot({
    alerts: [alert({ alert_type: 'mystery_type' })]
  }, { now: NOW });

  assert.equal(snapshot.alerts[0].type, 'mystery_type');
  assert.equal(snapshot.alerts[0].label, 'Повітряна тривога');
});

test('survives malformed payloads', () => {
  for (const payload of [null, undefined, {}, { alerts: null }, { alerts: 'nope' }, []]) {
    const snapshot = buildSnapshot(payload, { now: NOW });
    assert.equal(snapshot.active, false);
    assert.deepEqual(snapshot.alerts, []);
  }
});

test('ignores junk rows and missing timestamps', () => {
  const snapshot = buildSnapshot({
    alerts: [null, 'text', 42, alert({ started_at: 'not-a-date' })]
  }, { now: NOW });

  assert.equal(snapshot.alerts.length, 1);
  assert.equal(snapshot.alerts[0].started, null);
});

test('matches a location despite extra whitespace', () => {
  assert.equal(
    matchesLocation(alert({ location_title: '  м.\u00a0 Дніпро ' })),
    true
  );
});

test('rejects rows without a matching location title', () => {
  assert.equal(matchesLocation(alert({ location_title: undefined })), false);
  assert.equal(matchesLocation(null), false);
});
