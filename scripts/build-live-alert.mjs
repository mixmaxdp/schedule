#!/usr/bin/env node
/* Знімок живого стану повітряних тривог для сайту (резервний шлях).
   Джерело: api.alerts.in.ua — потрібен токен. Токен читається лише зі змінної
   середовища ALERTS_TOKEN і ніколи не записується у файли репозиторію.
   Використання: ALERTS_TOKEN=… node scripts/build-live-alert.mjs out/alerts-live.json */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import {
  buildSnapshot as buildSnapshotCore,
  matchesLocation as matchesLocationCore
} from '../shared/alerts-snapshot.mjs';

export {
  DEFAULT_LOCATIONS,
  OBLAST,
  TYPE_LABELS,
  isoTimestamp,
  normalizePlace
} from '../shared/alerts-snapshot.mjs';

export const API_URL = 'https://api.alerts.in.ua/v1/alerts/active.json';

export const buildSnapshot = buildSnapshotCore;

export function matchesLocation(alert, locations) {
  return matchesLocationCore(alert, locations);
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
