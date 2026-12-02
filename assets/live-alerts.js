/* Живий стан повітряних тривог.
   Знімок готує Cloudflare Worker (cloudflare/worker.js): його cron щохвилини
   опитує alerts.in.ua і кладе результат у KV. Токен живе лише як секрет
   Worker'а, тому в браузер він не потрапляє.
   Резервне дзеркало — гілка live (застарілий, але чесний знімок).
   Тривога інформаційна: заняття проходять онлайн, перенесення вона не означає. */
(function (global) {
  'use strict';

  var CONFIG = {
    /* Адреса Worker'а після `npx wrangler deploy`, наприклад
       'https://udhtu-alerts.<субдомен>.workers.dev/alerts.json'.
       Порожній рядок означає «використовувати лише дзеркало». */
    workerUrl: '',
    mirrorUrl: 'https://raw.githubusercontent.com/mixmaxdp/schedule/live/alerts-live.json',
    refreshMs: 60 * 1000,
    staleMs: 15 * 60 * 1000,
    timeoutMs: 8000,
    title: 'Дані: alerts.in.ua / eTryvoga, рівень міста, району або області. ' +
      'Тривога не означає перенесення — заняття проходять онлайн.'
  };

  var VIEW = {
    checking: { cls: 'is-checking', label: 'Перевіряємо стан тривог…', prefix: '' },
    quiet: { cls: 'is-quiet', label: 'Тривог немає', prefix: 'станом на ' },
    active: { cls: 'is-active', label: 'Тривога в Дніпропетровській обл.', prefix: 'з ' },
    stale: { cls: 'is-stale', label: 'Дані застаріли', prefix: 'оновлено ' },
    unknown: { cls: 'is-unknown', label: 'Стан тривог недоступний', prefix: '' }
  };

  /* Знімок каже, який саме рівень спрацював: місто, район чи область. */
  var AREA_LABELS = {
    'м. Дніпро': 'Тривога в Дніпрі',
    'Дніпровський район': 'Тривога в Дніпровському районі'
  };

  function activeLabel(area) {
    return AREA_LABELS[area] || 'Тривога в Дніпропетровській обл.';
  }

  var clockFormat = null;
  try {
    clockFormat = new Intl.DateTimeFormat('uk-UA', {
      timeZone: 'Europe/Kyiv',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  } catch (error) {
    clockFormat = null;
  }

  var root = null;
  var labelEl = null;
  var timeEl = null;
  var lastKind = null;
  var lastLoad = 0;
  var inFlight = false;

  /* Мітка часу — київська, бо за нею живе розклад. Поза Україною це виглядає
     як «час із майбутнього», тому таким глядачам додаємо пояснення. */
  var KYIV_ZONES = [
    'Europe/Kyiv', 'Europe/Kiev', 'Europe/Uzhgorod',
    'Europe/Zaporozhye', 'Europe/Simferopol'
  ];
  var zoneSuffix = '';
  try {
    var viewerZone = global.Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (viewerZone && KYIV_ZONES.indexOf(viewerZone) === -1) {
      zoneSuffix = ' за Києвом';
    }
  } catch (error) {
    zoneSuffix = '';
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  /* Час у Києві, бо саме за ним живе розклад. */
  function clock(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    if (clockFormat) return clockFormat.format(date);
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function render(kind, at, customLabel) {
    var view = VIEW[kind] || VIEW.unknown;
    var label = customLabel || view.label;
    var stamp = at ? view.prefix + at + zoneSuffix : '';

    root.className = 'airstatus ' + view.cls;
    labelEl.textContent = label;
    timeEl.textContent = stamp;

    /* aria-label оновлюємо лише на зміні стану, щоб екранний диктор
       не повторював повідомлення щохвилини разом із новою міткою часу. */
    if (kind !== lastKind) {
      lastKind = kind;
      root.setAttribute('aria-label', label + (stamp ? ' · ' + stamp : ''));
    }

    return kind;
  }

  /* Повертає true, якщо знімок придатний: тоді наступне джерело не потрібне. */
  function apply(data) {
    if (!data || typeof data !== 'object') {
      render('unknown');
      return false;
    }

    var generated = new Date(data.generated);
    if (isNaN(generated.getTime())) {
      render('unknown');
      return false;
    }

    if (Date.now() - generated.getTime() > CONFIG.staleMs) {
      render('stale', clock(data.generated));
      return true;
    }

    var rows = Array.isArray(data.alerts) ? data.alerts : [];
    if (data.active && rows.length) {
      render('active', clock(rows[0].started), activeLabel(data.area));
      return true;
    }

    render('quiet', clock(data.generated));
    return true;
  }

  function sources() {
    return [CONFIG.workerUrl, CONFIG.mirrorUrl].filter(Boolean);
  }

  function fetchOnce(url) {
    var controller = null;
    if (typeof global.AbortController === 'function') {
      controller = new global.AbortController();
    }
    var timer = global.setTimeout(function () {
      if (controller) controller.abort();
    }, CONFIG.timeoutMs);

    return global.fetch(url + '?t=' + Date.now(), {
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (value) {
        global.clearTimeout(timer);
        return value;
      }, function (error) {
        global.clearTimeout(timer);
        throw error;
      });
  }

  /* Worker — свіжий шлях, дзеркало — резервний. Пробуємо по черзі, щоб збій
     одного джерела не залишав смугу порожньою. */
  function loadFrom(list, index) {
    if (index >= list.length) return Promise.reject(new Error('no sources'));

    return fetchOnce(list[index]).then(function (data) {
      if (apply(data)) return true;
      return loadFrom(list, index + 1);
    }, function () {
      return loadFrom(list, index + 1);
    });
  }

  function load() {
    if (inFlight || typeof global.fetch !== 'function') return;
    inFlight = true;

    loadFrom(sources(), 0)
      .catch(function () {
        render('unknown');
      })
      .then(function () {
        inFlight = false;
        lastLoad = Date.now();
      });
  }

  function start() {
    root = document.getElementById('airStatus');
    if (!root) return;

    labelEl = root.querySelector('.airstatus__label');
    timeEl = root.querySelector('.airstatus__time');
    if (!labelEl || !timeEl) return;

    root.title = CONFIG.title;
    render('checking');

    if (typeof global.fetch !== 'function') {
      render('unknown');
      return;
    }

    load();
    global.setInterval(load, CONFIG.refreshMs);

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' &&
        Date.now() - lastLoad > CONFIG.refreshMs) {
        load();
      }
    });
  }

  global.LiveAlerts = {
    config: CONFIG,
    refresh: load,
    state: function () { return lastKind; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(window);
