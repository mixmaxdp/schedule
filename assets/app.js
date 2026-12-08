/* Інтерфейс: вибір спеціальності, тижнева сітка, список, деталі та календарі. */
(function () {
  'use strict';

  /* Основна сторінка підключає data-institutes.js, тому INSTITUTES містить
     три ННІ, а S вказує на активний. Якщо реєстру немає (старі закешовані
     копії), усе працює як раніше з window.SCHEDULE. */
  var INSTITUTES = window.SCHEDULE_INSTITUTES || null;
  var activeInstitute = INSTITUTES ? INSTITUTES[0] : null;
  var S = activeInstitute ? activeInstitute.data : window.SCHEDULE;
  var D = window.ScheduleDates;
  var C = window.ScheduleCalendar;
  var ALERTS = window.ALERTS || { days: {} };

  var DEFAULT_LOGO = {
    src: 'assets/logo-udhtu.png',
    alt: 'УДХТУ',
    title: 'Український державний хіміко-технологічний університет'
  };

  var TYPE_META = {
    lecture: { label: 'Лекція', cls: 'is-lecture' },
    practical: { label: 'Практичні', cls: 'is-practical' },
    seminar: { label: 'Семінар', cls: 'is-seminar' },
    lab: { label: 'Лабораторні', cls: 'is-lab' },
    consultation: { label: 'Консультація', cls: 'is-consultation' }
  };

  var CADENCE = {
    all: { label: 'Щотижня', short: 'щотиж.', cls: 'is-weekly' },
    numerator: { label: 'Чисельник', short: 'чис.', cls: 'is-odd' },
    denominator: { label: 'Знаменник', short: 'знам.', cls: 'is-even' },
    once: { label: 'Одноразово', short: 'однораз.', cls: 'is-once' }
  };

  var CYRILLIC_HOMOGLYPHS = {
    'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K',
    'М': 'M', 'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X', 'У': 'Y'
  };

  var state = {
    institute: activeInstitute ? activeInstitute.id : null,
    selection: null,
    dates: new Map(),
    modal: null,
    weeks: null,
    weekIndex: 0,
    todayIndex: 0,
    lessons: null
  };

  var el = {};

  /* ---------- ННІ ---------- */

  function instituteById(id) {
    if (!INSTITUTES) return null;
    for (var i = 0; i < INSTITUTES.length; i += 1) {
      if (INSTITUTES[i].id === id) return INSTITUTES[i];
    }
    return null;
  }

  function activeId() {
    return activeInstitute ? activeInstitute.id : 'udhtu';
  }

  function storageKey(id) {
    return id === 'udhtu' ? 'udhtu-group' : 'udhtu-group-' + id;
  }

  function storedGroupFor(id) {
    try {
      return localStorage.getItem(storageKey(id));
    } catch (error) {
      return null;
    }
  }

  /* #G3 — старі посилання УДХТУ; #dmety/C1 — ННІ + код; #dmety — лише ННІ. */
  function parseHash(raw) {
    var value = String(raw || '').replace(/^#/, '');
    if (!value) return null;

    var slash = value.indexOf('/');
    if (slash > 0) {
      var id = value.slice(0, slash);
      if (!instituteById(id)) return null;
      return { institute: id, key: value.slice(slash + 1) };
    }

    if (instituteById(value)) return { institute: value, key: '' };
    return { institute: 'udhtu', key: value };
  }

  function hashForSelection(selection) {
    return activeId() === 'udhtu'
      ? '#' + selection.key
      : '#' + activeId() + '/' + selection.key;
  }

  function emptyBodyHtml(institute) {
    var codes = institute.data.GROUPS.map(function (group) { return group.label; }).join(', ');
    var extra = institute.id === 'udhtu'
      ? ' Якщо ви другокурсник напряму «Агрономія», оберіть «Н1 · ІІ курс».'
      : '';
    return 'Коди спеціальностей — у шапці розкладу: <strong>' + codes + '</strong>.' + extra;
  }

  function updateInstituteChrome(institute) {
    document.title = 'Розклад занять · аспіранти І курсу · ' + institute.full + ' 2026/2027';

    if (el.nniLink) {
      el.nniLink.textContent = institute.full;
      el.nniLink.href = institute.site;
    }

    if (el.brandLogo) {
      var logo = institute.logo || DEFAULT_LOGO;
      el.brandLogo.src = (window.SCHEDULE_BASE || '') + logo.src;
      el.brandLogo.alt = logo.alt;
      el.brandLogo.title = logo.title;
      el.brandLogo.setAttribute('data-logo', institute.id);
    }

    if (el.sourceLink) {
      el.sourceLink.href = encodeURI((window.SCHEDULE_BASE || '') + institute.source.url);
    }
    if (el.sourceText) {
      el.sourceText.textContent = ': «' + institute.source.title + '», ' +
        institute.source.approved + '. ';
    }

    if (el.emptyBody) {
      el.emptyBody.innerHTML = emptyBodyHtml(institute);
    }

    Array.prototype.forEach.call(el.nniButtons || [], function (button) {
      var active = button.getAttribute('data-nni') === institute.id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setInstitute(id, options) {
    var next = instituteById(id);
    if (!next) return;
    options = options || {};

    activeInstitute = next;
    S = next.data;
    state.institute = next.id;
    state.selection = null;
    state.dates.clear();
    state.weeks = null;
    state.lessons = null;
    state.modal = null;

    try {
      localStorage.setItem('udhtu-nni', next.id);
    } catch (error) {
      /* приватний режим — просто ігноруємо */
    }

    updateInstituteChrome(next);
    renderChips();
    fillDatalist();

    el.input.value = '';
    el.hint.classList.remove('is-error');
    el.result.hidden = true;
    el.empty.hidden = false;

    if (options.silent) return;

    var stored = storedGroupFor(next.id);
    if (stored && resolveSelection(stored)) {
      applySelection(stored, false);
      return;
    }

    el.hint.textContent = 'Введіть код спеціальності з шапки розкладу — наприклад ' +
      next.example + '.';

    var hash = next.id === 'udhtu' ? '' : '#' + next.id;
    if (window.location.hash !== hash) {
      history.replaceState(null, '', hash || (window.location.pathname + window.location.search));
    }
  }

  /* ---------- утиліти ---------- */

  function normalizeCode(raw) {
    var value = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    value = value.replace(/[А-ЯЁ]/g, function (letter) {
      return CYRILLIC_HOMOGLYPHS[letter] || letter;
    });
    if (value === 'H1') return 'N1-1';
    if (value === 'N1') return 'N1-1';
    return value;
  }

  function groupByCode(code) {
    for (var i = 0; i < S.GROUPS.length; i += 1) {
      if (S.GROUPS[i].code === code) return S.GROUPS[i];
    }
    return null;
  }

  function variantByKey(key) {
    for (var i = 0; i < S.GROUPS.length; i += 1) {
      var group = S.GROUPS[i];
      if (!group.variants) continue;
      for (var j = 0; j < group.variants.length; j += 1) {
        if (group.variants[j].key === key) {
          return { group: group, variant: group.variants[j] };
        }
      }
    }
    return null;
  }

  function resolveSelection(input) {
    var key = normalizeCode(input);
    if (!key) return null;

    var variant = variantByKey(key);
    if (variant) {
      return {
        key: variant.variant.key,
        code: variant.group.code,
        course: variant.variant.course,
        group: variant.group,
        variant: variant.variant
      };
    }

    var group = groupByCode(key);
    if (!group) return null;
    return {
      key: group.variants ? group.variants[0].key : group.code,
      code: group.code,
      course: group.variants ? group.variants[0].course : null,
      group: group,
      variant: group.variants ? group.variants[0] : null
    };
  }

  function displayLabel(selection) {
    return selection.variant ? selection.variant.label : selection.group.label;
  }

  function lessonMatches(lesson, selection) {
    if (lesson.groups.indexOf(selection.code) === -1) return false;
    if (!lesson.course) return true;
    var required = lesson.course[selection.code];
    if (required === undefined || required === null) return true;
    return required === (selection.course || 1);
  }

  function lessonsFor(selection) {
    return S.LESSONS
      .filter(function (lesson) { return lessonMatches(lesson, selection); })
      .sort(function (a, b) {
        if (a.day !== b.day) return a.day - b.day;
        return a.slot - b.slot;
      });
  }

  function datesFor(lesson) {
    if (!state.dates.has(lesson.id)) {
      state.dates.set(lesson.id, D.occurrences(lesson, S.SEMESTER));
    }
    return state.dates.get(lesson.id);
  }

  /* ---------- повітряні тривоги ---------- */

  function minutesOfTime(value) {
    var parts = String(value).split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function formatClock(minutes) {
    return pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
  }

  function formatDuration(minutes) {
    if (minutes < 60) return minutes + ' хв';
    var hours = Math.floor(minutes / 60);
    var rest = minutes % 60;
    return hours + ' год' + (rest ? ' ' + rest + ' хв' : '');
  }

  /* Інтервали тривоги, які перетнулися з конкретною парою. */
  function lessonAlerts(lesson, date) {
    if (!date || !ALERTS.days) return [];
    var spans = ALERTS.days[date] || [];
    var from = minutesOfTime(lesson.start);
    var to = minutesOfTime(lesson.end);
    var result = [];

    spans.forEach(function (span) {
      var start = Math.max(from, span[0]);
      var end = Math.min(to, span[1]);
      if (end > start) result.push({ start: start, end: end, minutes: end - start });
    });

    return result;
  }

  function lessonAlertMinutes(lesson, date) {
    return lessonAlerts(lesson, date).reduce(function (sum, span) {
      return sum + span.minutes;
    }, 0);
  }

  function alertIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6Z"/>' +
      '<path d="M10 19a2 2 0 0 0 4 0"/></svg>';
  }

  /* «Веліченко Олександр Борисович» → «Веліченко О. Б.» */
  function shortName(fullName) {
    var parts = fullName.split(' ');
    if (parts.length < 3) return fullName;
    return parts[0] + ' ' + parts[1].charAt(0) + '. ' + parts[2].charAt(0) + '.';
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function nowTime() {
    var now = new Date();
    return pad2(now.getHours()) + ':' + pad2(now.getMinutes());
  }

  function plural(number, one, few, many) {
    var mod10 = number % 10;
    var mod100 = number % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
    return many;
  }

  function nextClass(lessons) {
    var today = D.todayISO();
    var clock = nowTime();
    var best = null;
    lessons.forEach(function (lesson) {
      datesFor(lesson).forEach(function (date) {
        if (date < today) return;
        if (date === today && lesson.start <= clock) return;
        if (!best || (date + lesson.start) < (best.date + best.lesson.start)) {
          best = { date: date, lesson: lesson };
        }
      });
    });
    return best;
  }

  /* ---------- картки ---------- */

  function typeBadge(type) {
    var meta = TYPE_META[type] || TYPE_META.lecture;
    return '<span class="badge ' + meta.cls + '">' + meta.label + '</span>';
  }

  function cadenceFor(lesson) {
    /* Одноразова подія (наприклад, консультація замість пари) не «щотижня». */
    return datesFor(lesson).length === 1
      ? CADENCE.once
      : (CADENCE[lesson.parity] || CADENCE.all);
  }

  function cadenceBadge(lesson, compact) {
    var meta = cadenceFor(lesson);
    if (!compact) {
      return '<span class="badge badge--ghost ' + meta.cls + '">' + meta.label + '</span>';
    }
    return '<span class="badge badge--ghost badge--cadence ' + meta.cls +
      '" title="' + meta.label + '" aria-label="' + meta.label + '">' +
      meta.short + '</span>';
  }

  function makeCard(lesson, mode, date) {
    var card = document.createElement('article');
    card.className = 'card ' + (TYPE_META[lesson.type] || TYPE_META.lecture).cls;
    card.tabIndex = 0;

    var dates = datesFor(lesson);
    var compact = mode === 'grid';
    var alertMinutes = lessonAlertMinutes(lesson, date);

    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', lesson.subject + ', ' + lesson.start + '–' + lesson.end +
      (alertMinutes ? ', тривога під час заняття, ' + formatDuration(alertMinutes) : ''));

    card.innerHTML = [
      '<header class="card__head">',
      compact ? '' : '<span class="card__time">' + lesson.start + '–' + lesson.end + '</span>',
      typeBadge(lesson.type),
      compact ? '' : cadenceBadge(lesson),
      '</header>',
      '<h3 class="card__title">' + lesson.subject + '</h3>',
      '<p class="card__subtitle">' + lesson.subtitle + '</p>',
      '<p class="card__teacher">' + shortName(lesson.teacher) + '</p>',
      alertMinutes
        ? '<p class="card__alert">' + alertIcon() +
          'Тривога під час заняття · ' + formatDuration(alertMinutes) + '</p>'
        : '',
      '<footer class="card__foot">',
      '<span class="card__meta">' + dates.length + ' ' +
        plural(dates.length, 'заняття', 'заняття', 'занять') + '</span>',
      compact
        ? '<span class="card__foot-end">' + cadenceBadge(lesson, true) +
          '<span class="card__cta">Деталі →</span></span>'
        : '<span class="card__cta">Деталі →</span>',
      '</footer>'
    ].join('');

    function open() { openModal(lesson); }
    card.addEventListener('click', open);
    card.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });

    return card;
  }

  /* ---------- тижнева сітка ---------- */

  function renderWeek(lessons, week) {
    var grid = document.createElement('div');
    grid.className = 'week';

    /* Показуємо лише ті пари, які реально є в цієї групи. */
    var used = [];
    S.SLOTS.forEach(function (slot, index) {
      var busy = lessons.some(function (lesson) {
        return index >= lesson.slot && index < lesson.slot + (lesson.span || 1);
      });
      if (busy) used.push({ index: index, slot: slot });
    });
    var positionOf = {};
    used.forEach(function (entry, position) {
      positionOf[entry.index] = position;
    });
    grid.style.gridTemplateRows = 'auto repeat(' + Math.max(used.length, 1) + ', minmax(136px, auto))';

    var corner = document.createElement('div');
    corner.className = 'week__corner';
    corner.textContent = 'Пара';
    grid.appendChild(corner);

    for (var day = 1; day <= 5; day += 1) {
      var head = document.createElement('div');
      head.className = 'week__day';
      var date = week && week.days[day];
      head.innerHTML = '<span>' + D.DAY_NAMES[day] + '</span><small>' +
        (date ? D.formatDayMonth(date) : D.DAY_SHORT[day]) + '</small>';
      grid.appendChild(head);
    }

    used.forEach(function (entry, position) {
      var label = document.createElement('div');
      label.className = 'week__slot';
      label.innerHTML = '<strong>' + entry.slot.start + '</strong><span>' + entry.slot.end + '</span>';
      label.style.gridColumn = '1';
      label.style.gridRow = String(position + 2);
      grid.appendChild(label);
    });

    lessons.forEach(function (lesson) {
      var card = makeCard(lesson, 'grid', week && week.days[lesson.day]);
      card.style.gridColumn = String(lesson.day + 1);
      card.style.gridRow = (positionOf[lesson.slot] + 2) + ' / span ' + (lesson.span || 1);
      grid.appendChild(card);
    });

    return grid;
  }

  /* ---------- список (мобільний / детальний) ---------- */

  function renderAgenda(lessons, week) {
    var wrap = document.createElement('div');
    wrap.className = 'agenda';

    var byDay = new Map();
    lessons.forEach(function (lesson) {
      if (!byDay.has(lesson.day)) byDay.set(lesson.day, []);
      byDay.get(lesson.day).push(lesson);
    });

    [1, 2, 3, 4, 5].forEach(function (day) {
      var list = byDay.get(day) || [];
      var section = document.createElement('section');
      section.className = 'agenda__day' + (list.length ? '' : ' is-empty');

      var head = document.createElement('header');
      head.className = 'agenda__head';
      var date = week && week.days[day];
      head.innerHTML = '<h3>' + D.DAY_NAMES[day] +
        (date ? ' <small class="agenda__date">' + D.formatDayMonth(date) + '</small>' : '') +
        '</h3><span>' +
        (list.length ? list.length + ' ' + plural(list.length, 'заняття', 'заняття', 'занять') : 'вільно') +
        '</span>';
      section.appendChild(head);

      if (!list.length) {
        var empty = document.createElement('p');
        empty.className = 'agenda__empty';
        empty.textContent = 'Занять немає';
        section.appendChild(empty);
      } else {
        list.forEach(function (lesson) {
          section.appendChild(makeCard(lesson, 'list', week && week.days[lesson.day]));
        });
      }

      wrap.appendChild(section);
    });

    return wrap;
  }

  /* ---------- підсумок ---------- */

  function renderSummary(selection, lessons) {
    var subjects = new Set(lessons.map(function (lesson) { return lesson.subject; }));
    var students = selection.variant ? selection.variant.students : selection.group.students;
    var next = nextClass(lessons);
    var totalMeetings = lessons.reduce(function (sum, lesson) {
      return sum + datesFor(lesson).length;
    }, 0);

    var groupLabel = selection.variant ? selection.variant.label : selection.group.label;
    var specialty = selection.group.specialty;
    var specialtyHint = selection.variant && selection.variant.note
      ? specialty + ' · ' + selection.variant.note
      : specialty;

    el.summary.innerHTML = [
      '<div class="stat">',
      '<span class="stat__label">Спеціальність</span>',
      '<strong class="stat__value">' + groupLabel + '</strong>',
      '<span class="stat__hint">' + specialtyHint + '</span>',
      '</div>',
      '<div class="stat">',
      '<span class="stat__label">Аспірантів</span>',
      '<strong class="stat__value">' + (students == null ? '—' : students) + '</strong>',
      '<span class="stat__hint">' + (students == null ? 'немає даних у PDF' : 'денна форма') + '</span>',
      '</div>',
      '<div class="stat">',
      '<span class="stat__label">Дисциплін</span>',
      '<strong class="stat__value">' + subjects.size + '</strong>',
      '<span class="stat__hint">' + totalMeetings + ' ' +
        plural(totalMeetings, 'заняття', 'заняття', 'занять') + ' за семестр</span>',
      '</div>',
      '<div class="stat stat--next">',
      '<span class="stat__label">Наступне заняття</span>',
      next
        ? '<strong class="stat__value">' + D.formatDate(next.date, { day: 'numeric', month: 'long' }) + '</strong>' +
          '<span class="stat__hint">' + next.lesson.start + ' · ' + next.lesson.subject + '</span>'
        : '<strong class="stat__value">—</strong><span class="stat__hint">Семестр завершено</span>',
      '</div>'
    ].join('');
  }

  /* ---------- модальне вікно ---------- */

  function calendarButtons(lesson, dates) {
    var wrap = document.createElement('div');
    wrap.className = 'cal';
    if (!dates.length) return wrap;

    var google = C.googleUrl(lesson, dates);
    var outlook = C.outlookUrl(lesson, dates[0], dates);

    wrap.innerHTML = [
      '<a class="btn btn--cal btn--google" target="_blank" rel="noopener" href="' + google + '">',
      '<span class="btn__dot"></span>Google Календар</a>',
      '<a class="btn btn--cal btn--outlook" target="_blank" rel="noopener" href="' + outlook + '">',
      '<span class="btn__dot"></span>Outlook</a>',
      '<button type="button" class="btn btn--cal btn--ics">',
      '<span class="btn__dot"></span>iCal / .ics</button>'
    ].join('');

    wrap.querySelector('.btn--ics').addEventListener('click', function () {
      var suffix = dates.length === 1 ? dates[0] : 'cycle';
      /* id нових ННІ вже починається з їхнього ідентифікатора — не дублюємо. */
      var prefix = lesson.id.indexOf(activeId() + '-') === 0 ? '' : activeId() + '-';
      C.download(prefix + lesson.id + '-' + suffix + '.ics', C.lessonICS(lesson, dates));
    });

    return wrap;
  }

  function alertBlockHtml(lesson) {
    var dates = datesFor(lesson);
    var rows = [];
    var total = 0;

    dates.forEach(function (date) {
      var minutes = lessonAlertMinutes(lesson, date);
      if (!minutes) return;
      rows.push({ date: date, minutes: minutes, spans: lessonAlerts(lesson, date) });
      total += minutes;
    });

    if (!rows.length) return '';

    var updated = ALERTS.updated
      ? D.formatDate(ALERTS.updated.slice(0, 10), { day: 'numeric', month: 'long' })
      : '';

    return '<section class="modal__alerts" aria-label="Повітряна тривога">' +
      '<h3>Повітряна тривога</h3>' +
      '<p class="modal__alerts-sum">Тривога під час <strong>' + rows.length + ' із ' +
        dates.length + '</strong> занять · разом ' + formatDuration(total) + '</p>' +
      '<ul class="modal__alerts-list">' +
        rows.map(function (row) {
          var intervals = row.spans.map(function (span) {
            return formatClock(span.start) + '–' + formatClock(span.end);
          }).join(', ');
          return '<li title="' + intervals + '">' +
            D.formatDate(row.date, { day: 'numeric', month: 'short' }) +
            ' · ' + formatDuration(row.minutes) + '</li>';
        }).join('') +
      '</ul>' +
      '<p class="modal__alerts-note">Дані: alerts.in.ua / eTryvoga, рівень області' +
        (updated ? ' · оновлено ' + updated : '') +
        '. Тривога не означає перенесення — заняття проходять онлайн.</p>' +
      '</section>';
  }

  function renderModalBody(lesson, selectedDate) {
    var allDates = datesFor(lesson);
    var dates = selectedDate ? [selectedDate] : allDates;
    var target = selectedDate ? dates : allDates;

    var parts = [];
    parts.push('<div class="modal__badges">' + typeBadge(lesson.type) + cadenceBadge(lesson) + '</div>');
    parts.push('<h2 id="modalTitle">' + lesson.subject + '</h2>');
    parts.push('<p class="modal__subtitle">' + lesson.subtitle +
      (/годин/i.test(lesson.subtitle) ? '' : ' · ' + lesson.hours + ' години') + '</p>');

    parts.push('<dl class="detail">');
    parts.push('<div><dt>Коли</dt><dd>' + D.DAY_NAMES[lesson.day] + ', ' + lesson.start + '–' + lesson.end + '</dd></div>');
    parts.push('<div><dt>Викладач</dt><dd><strong>' + lesson.teacher + '</strong><br>' + lesson.teacherInfo + '</dd></div>');
    var cycleSpan = allDates.length === 1
      ? D.formatDate(allDates[0], { day: 'numeric', month: 'short' })
      : allDates.length
        ? D.formatDate(allDates[0], { day: 'numeric', month: 'short' }) + ' — ' +
          D.formatDate(allDates[allDates.length - 1], { day: 'numeric', month: 'short' })
        : D.formatRange(lesson);
    parts.push('<div><dt>Період</dt><dd>' + cycleSpan + ' · ' +
      cadenceFor(lesson).label.toLowerCase() + '</dd></div>');
    parts.push('<div><dt>Формат</dt><dd>' + lesson.format + '</dd></div>');
    parts.push('</dl>');

    if (lesson.links && lesson.links.length) {
      parts.push('<div class="modal__links">' + lesson.links.map(function (link) {
        return '<a class="link" href="' + link.url + '" target="_blank" rel="noopener">' +
          link.label + ' ↗</a>';
      }).join('') + '</div>');
    }

    if (lesson.note) {
      parts.push('<p class="note">' + lesson.note + '</p>');
    }

    /* Обидва тексти стоять в одній комірці сітки, тому висота підказки
       дорівнює довшому з них і кнопки календаря не зміщуються при виборі дати. */
    parts.push('<p class="modal__hint" aria-live="polite">' +
      '<span class="modal__hint-text' + (selectedDate ? ' is-hidden' : '') +
      '" data-hint="cycle"' + (selectedDate ? ' aria-hidden="true"' : '') + '>' +
      'Кнопки нижче додадуть увесь цикл (' + allDates.length + ' ' +
      plural(allDates.length, 'заняття', 'заняття', 'занять') +
      '), або оберіть потрібну дату, щоб додати тільки її *</span>' +
      '<span class="modal__hint-text' + (selectedDate ? '' : ' is-hidden') +
      '" data-hint="single"' + (selectedDate ? '' : ' aria-hidden="true"') + '>' +
      'Обрано одне заняття — кнопки нижче додадуть лише його *</span>' +
      '</p>');

    var holder = document.createElement('div');
    holder.innerHTML = parts.join('');
    holder.appendChild(calendarButtons(lesson, target));

    /* Блок тривог стоїть після кнопок календаря, щоб вони лишалися видимими
       без прокрутки; вміст не залежить від обраної дати, тому не «стрибає». */
    var alertHtml = alertBlockHtml(lesson);
    if (alertHtml) {
      var alertWrap = document.createElement('div');
      alertWrap.innerHTML = alertHtml;
      holder.appendChild(alertWrap.firstChild);
    }

    var dateSection = document.createElement('div');
    dateSection.className = 'modal__dates';
    /* Кнопка «увесь цикл» є в розмітці завжди (неактивна — прихована), щоб
       рядок заголовка не змінював висоту й дати не стрибали при виборі. */
    dateSection.innerHTML = '<div class="modal__section-head"><h3>Дати занять</h3>' +
      '<button type="button" class="link link--reset' + (selectedDate ? '' : ' is-placeholder') +
      '" id="resetDate"' + (selectedDate ? '' : ' disabled aria-hidden="true" tabindex="-1"') +
      '>увесь цикл</button>' +
      '</div><div class="dates">' + allDates.map(function (date) {
        var active = selectedDate === date;
        return '<button type="button" class="date' + (active ? ' is-active' : '') +
          '" data-date="' + date + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
          D.formatDate(date, { day: 'numeric', month: 'short' }) + '</button>';
      }).join('') + '</div>';
    holder.appendChild(dateSection);

    var note = document.createElement('p');
    note.className = 'modal__fineprint';
    note.textContent = '* Outlook-посилання додає найближче заняття. Щоб додати весь цикл у Outlook, ' +
      'скористайтеся файлом .ics — він відкривається і в Outlook, і в Apple Calendar.';
    holder.appendChild(note);

    return holder;
  }

  function openModal(lesson) {
    state.modal = { lesson: lesson, selectedDate: null };
    paintModal();
    el.modal.hidden = false;
    el.modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-locked');
    el.modal.querySelector('.modal__close').focus();
  }

  function paintModal() {
    if (!state.modal) return;
    el.modalBody.innerHTML = '';
    el.modalBody.appendChild(renderModalBody(state.modal.lesson, state.modal.selectedDate));
    bindDateActions();
  }

  function bindDateActions() {
    Array.prototype.forEach.call(el.modalBody.querySelectorAll('.date'), function (button) {
      button.addEventListener('click', function () {
        if (!state.modal) return;
        var date = button.getAttribute('data-date');
        state.modal.selectedDate = state.modal.selectedDate === date ? null : date;
        updateModalSelection();
      });
    });

    var reset = el.modalBody.querySelector('#resetDate');
    if (reset) {
      reset.addEventListener('click', function () {
        if (!state.modal) return;
        state.modal.selectedDate = null;
        updateModalSelection();
      });
    }
  }

  /* Оновлює вибір дати на місці: кнопки дат не перестворюються, тому фокус
     не «стрибає» на інший чип і зайвий outline не з'являється. */
  function updateModalSelection() {
    if (!state.modal) return;
    var lesson = state.modal.lesson;
    var selected = state.modal.selectedDate;
    var allDates = datesFor(lesson);
    var target = selected ? [selected] : allDates;

    Array.prototype.forEach.call(el.modalBody.querySelectorAll('.date'), function (button) {
      var active = button.getAttribute('data-date') === selected;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    var hint = el.modalBody.querySelector('.modal__hint');
    if (hint) {
      var cycleHint = hint.querySelector('[data-hint="cycle"]');
      var singleHint = hint.querySelector('[data-hint="single"]');
      if (cycleHint && singleHint) {
        cycleHint.classList.toggle('is-hidden', !!selected);
        singleHint.classList.toggle('is-hidden', !selected);
        if (selected) {
          cycleHint.setAttribute('aria-hidden', 'true');
          singleHint.removeAttribute('aria-hidden');
        } else {
          cycleHint.removeAttribute('aria-hidden');
          singleHint.setAttribute('aria-hidden', 'true');
        }
      }
    }

    var cal = el.modalBody.querySelector('.cal');
    if (cal) cal.parentNode.replaceChild(calendarButtons(lesson, target), cal);

    var reset = el.modalBody.querySelector('#resetDate');
    if (reset) {
      reset.classList.toggle('is-placeholder', !selected);
      reset.disabled = !selected;
      if (selected) {
        reset.removeAttribute('aria-hidden');
        reset.removeAttribute('tabindex');
      } else {
        reset.setAttribute('aria-hidden', 'true');
        reset.setAttribute('tabindex', '-1');
      }
    }
  }

  function closeModal() {
    el.modal.hidden = true;
    el.modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked');
    state.modal = null;
  }

  /* ---------- вибір спеціальності ---------- */

  function renderChips() {
    el.chips.innerHTML = '';
    S.GROUPS.forEach(function (group) {
      if (group.variants) {
        group.variants.forEach(function (variant) {
          el.chips.appendChild(makeChip(
            variant.key,
            variant.label,
            group.specialty + (variant.note ? ' · ' + variant.note : ''),
            group
          ));
        });
        return;
      }
      el.chips.appendChild(makeChip(group.code, group.label, group.specialty, group));
    });
  }

  function makeChip(key, label, hint, group) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.dataset.key = key;
    button.innerHTML = '<span class="chip__code">' + label + '</span>' +
      '<span class="chip__hint">' + (hint || '') + '</span>';
    button.title = label + ' · ' + hint + (group && group.field ? ' · Галузь: ' + group.field : '');
    button.addEventListener('click', function () {
      applySelection(key, true);
    });
    return button;
  }

  function fillDatalist() {
    el.datalist.innerHTML = '';
    S.GROUPS.forEach(function (group) {
      var option = document.createElement('option');
      option.value = group.label;
      option.textContent = group.label + ' · ' + group.specialty;
      el.datalist.appendChild(option);
    });
  }

  /* ---------- головний рендер ---------- */

  function applySelection(input, shouldScroll) {
    var selection = resolveSelection(input);
    if (!selection) {
      el.hint.textContent = 'Невідомий код спеціальності. Доступні: ' +
        S.GROUPS.map(function (group) { return group.label; }).join(', ') + '.';
      el.hint.classList.add('is-error');
      el.result.hidden = true;
      el.empty.hidden = false;
      return;
    }

    state.selection = selection;
    el.hint.classList.remove('is-error');
    el.hint.textContent = selection.variant
      ? selection.variant.label + ' · ' + selection.group.specialty +
        (selection.variant.note ? ' · ' + selection.variant.note : '')
      : selection.group.label + ' · ' + selection.group.specialty;

    try {
      localStorage.setItem(storageKey(activeId()), selection.key);
    } catch (error) {
      /* приватний режим — просто ігноруємо */
    }

    el.input.value = displayLabel(selection);

    Array.prototype.forEach.call(el.chips.querySelectorAll('.chip'), function (chip) {
      var active = chip.dataset.key === selection.key;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    var nextHash = hashForSelection(selection);
    if (window.location.hash !== nextHash) {
      history.replaceState(null, '', nextHash);
    }

    el.empty.hidden = true;
    renderResult(selection, shouldScroll !== false);
  }

  /* ---------- тижні семестру ---------- */

  function semesterWeeks() {
    var first = D.parseISO(D.startOfWeekISO(S.SEMESTER.start));
    var last = D.parseISO(D.startOfWeekISO(S.SEMESTER.end));
    var weeks = [];
    for (var ms = first; ms <= last; ms = D.addDays(ms, 7)) {
      weeks.push(D.weekOf(D.toISO(ms)));
    }
    return weeks;
  }

  function todayWeekIndex(weeks) {
    var today = D.startOfWeekISO(D.todayISO());
    if (today <= weeks[0].start) return 0;
    if (today >= weeks[weeks.length - 1].start) return weeks.length - 1;
    for (var i = 0; i < weeks.length; i += 1) {
      if (weeks[i].start === today) return i;
    }
    return 0;
  }

  /* У тижні показуємо лише заняття, які справді відбуваються:
     чисельник/знаменник і пізніший початок дисципліни враховуються. */
  function lessonsInWeek(lessons, week) {
    return lessons.filter(function (lesson) {
      var date = week.days[lesson.day];
      return !!date && datesFor(lesson).indexOf(date) !== -1;
    });
  }

  function weekRange(week) {
    return D.formatShortDate(week.start) + '-' + D.formatShortDate(week.end);
  }

  function renderWeekParts(lessons) {
    var week = state.weeks[state.weekIndex];
    var inWeek = lessonsInWeek(lessons, week);
    var isCurrent = week.start === D.startOfWeekISO(D.todayISO());
    var parity = D.parityOf(D.parseISO(week.start), S.SEMESTER);

    el.weekTitle.textContent = (isCurrent
      ? 'Розклад на поточний тиждень '
      : 'Розклад на тиждень ') + weekRange(week);

    el.weekMeta.textContent = 'Тиждень ' + (state.weekIndex + 1) + ' із ' +
      state.weeks.length + ' · ' + (parity === 'numerator' ? 'чисельник' : 'знаменник');

    el.prevWeek.disabled = state.weekIndex === 0;
    el.nextWeek.disabled = state.weekIndex === state.weeks.length - 1;
    el.todayWeek.disabled = state.weekIndex === state.todayIndex;

    el.weekWrap.innerHTML = '';
    if (inWeek.length) {
      el.weekWrap.appendChild(renderWeek(inWeek, week));
    } else {
      var empty = document.createElement('p');
      empty.className = 'week-empty';
      empty.textContent = 'Цього тижня занять немає.';
      el.weekWrap.appendChild(empty);
    }

    el.agendaWrap.innerHTML = '';
    el.agendaWrap.appendChild(renderAgenda(inWeek, week));
  }

  function setWeek(index) {
    var next = Math.min(Math.max(index, 0), state.weeks.length - 1);
    if (next === state.weekIndex) return;
    state.weekIndex = next;
    renderWeekParts(state.lessons);
  }

  function renderResult(selection, shouldScroll) {
    var lessons = lessonsFor(selection);
    if (!state.weeks) state.weeks = semesterWeeks();
    state.todayIndex = todayWeekIndex(state.weeks);
    state.weekIndex = state.todayIndex;
    state.lessons = lessons;

    el.result.hidden = false;
    renderSummary(selection, lessons);
    renderWeekParts(lessons);

    el.allIcs.onclick = function () {
      var entries = lessons.map(function (lesson) {
        return { lesson: lesson, dates: datesFor(lesson) };
      });
      C.download(activeId() + '-rozklad-' + selection.key + '.ics', C.scheduleICS(entries));
    };

    if (shouldScroll) {
      scrollToResult();
    }
  }

  /* Прокручуємо до початку результату, але з відступом на висоту липкої
     шапки — інакше картки спеціальності ховаються під нею. */
  function scrollToResult() {
    var topbar = document.querySelector('.topbar');
    var offset = (topbar ? topbar.getBoundingClientRect().height : 0) + 12;
    var top = window.scrollY + el.result.getBoundingClientRect().top - offset;
    var reduce = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
      top: Math.max(0, Math.round(top)),
      behavior: reduce ? 'auto' : 'smooth'
    });
  }

  /* ---------- ініціалізація ---------- */

  function cacheElements() {
    el.input = document.getElementById('groupInput');
    el.datalist = document.getElementById('groupList');
    el.hint = document.getElementById('pickerHint');
    el.chips = document.getElementById('groupChips');
    el.result = document.getElementById('result');
    el.summary = document.getElementById('summary');
    el.weekWrap = document.getElementById('weekView');
    el.agendaWrap = document.getElementById('agendaView');
    el.weekTitle = document.getElementById('weekTitle');
    el.weekMeta = document.getElementById('weekMeta');
    el.prevWeek = document.getElementById('prevWeek');
    el.nextWeek = document.getElementById('nextWeek');
    el.todayWeek = document.getElementById('todayWeek');
    el.allIcs = document.getElementById('allIcs');
    el.modal = document.getElementById('modal');
    el.modalBody = document.getElementById('modalBody');
    el.empty = document.getElementById('empty');
    el.emptyBody = document.getElementById('emptyBody');
    el.nniLink = document.getElementById('nniLink');
    el.brandLogo = document.getElementById('brandLogo');
    el.sourceLink = document.getElementById('sourceLink');
    el.sourceText = document.getElementById('sourceText');
    el.nniButtons = document.querySelectorAll('[data-nni]');
  }

  function bindEvents() {
    document.getElementById('picker').addEventListener('submit', function (event) {
      event.preventDefault();
      applySelection(el.input.value.trim(), true);
    });

    Array.prototype.forEach.call(el.nniButtons || [], function (button) {
      button.addEventListener('click', function () {
        setInstitute(button.getAttribute('data-nni'));
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (node) {
      node.addEventListener('click', closeModal);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && state.modal) closeModal();
    });

    el.prevWeek.addEventListener('click', function () {
      setWeek(state.weekIndex - 1);
    });
    el.nextWeek.addEventListener('click', function () {
      setWeek(state.weekIndex + 1);
    });
    el.todayWeek.addEventListener('click', function () {
      setWeek(state.todayIndex);
    });

    window.addEventListener('hashchange', function () {
      var next = parseHash(window.location.hash);
      if (!next) return;

      if (INSTITUTES && next.institute !== activeId()) {
        var institute = instituteById(next.institute);
        if (!institute) return;
        activeInstitute = institute;
        S = institute.data;
        state.institute = institute.id;
        state.selection = null;
        state.dates.clear();
        state.weeks = null;
        state.lessons = null;
        state.modal = null;
        updateInstituteChrome(institute);
        renderChips();
        fillDatalist();
        el.input.value = '';
        el.hint.classList.remove('is-error');
        el.result.hidden = true;
        el.empty.hidden = false;
        try {
          localStorage.setItem('udhtu-nni', institute.id);
        } catch (error) {
          /* приватний режим — просто ігноруємо */
        }
      }

      if (next.key) {
        applySelection(next.key, true);
        return;
      }

      el.input.value = '';
      el.result.hidden = true;
      el.empty.hidden = false;
      el.hint.textContent = 'Введіть код спеціальності з шапки розкладу — наприклад ' +
        (activeInstitute ? activeInstitute.example : 'G3, E3 або Н1') + '.';
    });
  }

  function init() {
    cacheElements();

    var parsed = parseHash(window.location.hash);
    var storedInstitute = null;
    try {
      storedInstitute = localStorage.getItem('udhtu-nni');
    } catch (error) {
      storedInstitute = null;
    }

    if (INSTITUTES) {
      var startId = parsed && parsed.institute
        ? parsed.institute
        : (instituteById(storedInstitute) ? storedInstitute : activeId());
      activeInstitute = instituteById(startId) || activeInstitute;
      S = activeInstitute.data;
      state.institute = activeInstitute.id;
    }

    if (activeInstitute) updateInstituteChrome(activeInstitute);
    renderChips();
    fillDatalist();
    bindEvents();

    var initial = parsed && parsed.key
      ? parsed.key
      : (storedGroupFor(activeId()) || '');

    if (initial) {
      applySelection(initial, false);
    } else {
      el.hint.textContent = 'Введіть код спеціальності з шапки розкладу — наприклад ' +
        (activeInstitute ? activeInstitute.example : 'G3, E3 або Н1') + '.';
    }

    el.input.addEventListener('change', function () {
      var found = resolveSelection(el.input.value);
      if (!found) return;
      try {
        localStorage.setItem(storageKey(activeId()), found.key);
      } catch (error) {
        /* приватний режим — просто ігноруємо */
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
