/* Чиста логіка знімка тривог — без Node- та Workers-специфічних API.
   Використовується і CLI-генератором, і Cloudflare Worker'ом, тому правила
   пріоритету рівнів живуть в одному місці. */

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
export const TYPE_LABELS = {
  air_raid: 'Повітряна тривога',
  artillery_shelling: 'Загроза обстрілу',
  urban_fights: 'Вуличні бої',
  chemical: 'Хімічна загроза',
  nuclear: 'Ядерна загроза'
};

export function isoTimestamp(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/* Порівнюємо назви, не зважаючи на подвійні та нерозривні пробіли. */
export function normalizePlace(value) {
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

export function matchesLocation(alert, locations = DEFAULT_LOCATIONS) {
  if (!alert || typeof alert !== 'object') return false;
  const title = normalizePlace(alert.location_title);
  const oblast = normalizePlace(alert.location_oblast);
  if (oblast && oblast !== OBLAST) return false;
  return locations.some((location) => normalizePlace(location) === title);
}
