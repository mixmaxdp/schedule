#!/usr/bin/env node
/* Знімок живого стану повітряних тривог для сайту.
   Джерело: api.alerts.in.ua — потрібен токен. Токен читається лише зі змінної
   середовища ALERTS_TOKEN і ніколи не записується у файли репозиторію.
   Використання: ALERTS_TOKEN=… node scripts/build-live-alert.mjs out/alerts-live.json */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const API_URL = 'https://api.alerts.in.ua/v1/alerts/active.json';
export const OBLAST = 'Дніпропетровська область';

/* API віддає тривоги на кількох рівнях одночасно: місто, громада, район, область.
   Для Дніпра область у відповіді майже ніколи не з'являється, а громада й район
   дублюють місто. Тому беремо найточніший рівень, який є, і не змішуємо рівні. */
export const DEFAULT_LOCATIONS = [
  'м. Дніпро',
  'Дніпровський район',
  OBLAST
];

/* Типи тривог alerts.in.ua → підписи для інтерфейсу. */
const TYPE_LABELS = {
  air_raid: 'Повітряна тривога',
  artillery_shelling: 'Загроза обстрілу',
  urban_fights: 'Вуличні бої',
  chemical: 'Хімічна загроза',
  nuclear: 'Ядерна загроза'
};

function isoTimestamp(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/* Порівнюємо назви, не зважаючи на подвійні та нерозривні пробіли. */
function normalizePlace(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function toRows(payload) {
  const list = payload && Array.isArray(payload.alerts) ? payload.alerts : [];
  return list.filter((alert) => alert && typeof alert === 'object');
}

/* Назви районів повторюються в різних областях (наприклад, Дніпровський район
   є і в Києві), тому звіряємо ще й область. */
function rowsFor(rows, location) {
  const target = normalizePlace(location);
  return rows.filter((alert) =>
    normalizePlace(alert.location_title) === target &&
    (!alert.location_oblast || normalizePlace(alert.location_oblast) === OBLAST));
}

function snapshotFor(area, matched, generated) {
  const seen = new Set();
  const alerts = [];

  for (const alert of matched) {
    const id = alert.id === undefined || alert.id === null ? '' : String(alert.id);
    if (id) {
      if (seen.has(id)) continue;
      seen.add(id);
    }

    alerts.push({
      type: String(alert.alert_type || 'unknown'),
      label: TYPE_LABELS[alert.alert_type] || 'Повітряна тривога',
      level: String(alert.alert_level || 'auto'),
      started: isoTimestamp(alert.started_at)
    });
  }

  alerts.sort((a, b) => String(a.started).localeCompare(String(b.started)));

  return {
    generated,
    oblast: OBLAST,
    area,
    active: alerts.length > 0,
    alerts
  };
}

/**
 * Перетворює відповідь API на компактний знімок для Дніпра.
 * `active` означає «є активна тривога саме для цього міста» (або, якщо міського
 * запису немає, для його району чи області), а не «десь в області щось горить».
 */
export function buildSnapshot(payload, options = {}) {
  const locations = options.locations || DEFAULT_LOCATIONS;
  const generated = isoTimestamp(options.now ?? new Date()) ||
    new Date().toISOString();
  const rows = toRows(payload);

  for (const location of locations) {
    const matched = rowsFor(rows, location);
    if (matched.length) return snapshotFor(location, matched, generated);
  }

  return {
    generated,
    oblast: OBLAST,
    area: locations[0],
    active: false,
    alerts: []
  };
}

function matchesLocation(alert, locations = DEFAULT_LOCATIONS) {
  if (!alert || typeof alert !== 'object') return false;
  const title = normalizePlace(alert.location_title);
  const oblast = normalizePlace(alert.location_oblast);
  if (oblast && oblast !== OBLAST) return false;
  return locations.some((location) => normalizePlace(location) === title);
}

async function main() {
  const out = process.argv[2];
  if (!out) {
    console.error('usage: node scripts/build-live-alert.mjs <output.json>');
    process.exit(64);
  }

  const token = process.env.ALERTS_TOKEN;
  if (!token) {
    console.error('ALERTS_TOKEN is not configured');
    process.exit(2);
  }

  const response = await fetch(API_URL + '?token=' + encodeURIComponent(token), {
    headers: { accept: 'application/json' }
  });

  if (!response.ok) {
    throw new Error('alerts.in.ua responded ' + response.status);
  }

  const snapshot = buildSnapshot(await response.json(), { now: new Date() });
  writeFileSync(out, JSON.stringify(snapshot, null, 2) + '\n');
  console.log(out + ': ' + (snapshot.active
    ? snapshot.alerts.length + ' active (' + snapshot.area + ')'
    : 'quiet'));
}

const invokedDirectly = process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

export { TYPE_LABELS, matchesLocation, normalizePlace, isoTimestamp };
