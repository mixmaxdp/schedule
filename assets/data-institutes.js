/* Розклад занять аспірантів І курсу для трьох ННІ УДУНТ.
   УДХТУ лишається в assets/data.js — тут ми його не дублюємо, а лише посилаємось.
   ДМетІ і ДІІТ — з PDF «1 курс, 1 семестр ДІІТ+ДМетІ.pdf» (затверджено
   проректором з наукової роботи УДУНТ; дата на документі не вказана).

   Кольори в PDF (перевірено піксельно):
   - світло-синій  #8CB2E1 — заняття лише для ДМетІ;
   - світло-зелений #D5E2BB — заняття лише для ДІІТ;
   - білий — спільне заняття для обох ННІ.
   «Чисельник ДМетІ / Знаменник ДІІТ» у вівторок 16:00 означає, що цю пару
   кожен інститут має через тиждень: ДМетІ — чисельник, ДІІТ — знаменник.
   Перший тиждень семестру — знаменник (як і в УДХТУ). */
(function (global) {
  'use strict';

  var SEMESTER = {
    start: '2026-10-05',
    end: '2026-12-27',
    firstWeek: 'denominator'
  };

  var SLOTS = [
    { start: '08:00', end: '09:20' },
    { start: '09:30', end: '10:50' },
    { start: '11:00', end: '12:20' },
    { start: '13:00', end: '14:20' },
    { start: '14:30', end: '15:50' },
    { start: '16:00', end: '17:20' }
  ];

  var ZOOM = {
    lukianenko: 'https://udhtu-ukr-education.zoom.us/j/8605785741',
    velichenko: 'https://udhtu-ukr-education.zoom.us/j/85280203453?pwd=G0H1BX8n96ZPoRTRd8jQxu9hauyqkq.1',
    gnatush: 'https://ust-edu-ua.zoom.us/j/82194047481?pwd=WkNXNzAxTEFMazg4V1NyazdOMDhhQT09',
    classroom: 'https://classroom.google.com/c/MTc5NTI4Njk1OTM1?cjc=k3np5m7',
    khmil: 'https://ust-edu-ua.zoom.us/j/5409077331?pwd=Y0s1ZmpXY2lhendqbjdaK280TmQwdz09',
    /* У PDF понеділкова пара Бескаравайного без посилання; беремо той самий
       Zoom, що вже використовує його семінар в УДХТУ. */
    beskaravainyi: 'https://udhtu-ukr-education.zoom.us/j/2062842474?pwd=U3RnaTVVN1ZYdzVmc0xFQnFYRWZnZz09&omn=81378838726',
    pronina: 'https://us04web.zoom.us/j/72364433180?pwd=9QOBAiaQAcYohj1MPeWbkWD42RYMeO.1',
    kuptsova: 'https://us05web.zoom.us/j/81534507206?pwd=JKumzDHyNzaqrvFYtgUg04c1kFp1Re.1'
  };

  var WEEK_ALL = 'all';
  var WEEK_NUM = 'numerator';
  var WEEK_DEN = 'denominator';

  /* Коди — з шапки PDF. Назви й галузі — за переліком КМУ № 1021 від 30.08.2024.
     Кількості аспірантів у PDF немає, тому students: null. */
  var DMETI_GROUPS = [
    { code: 'C1', label: 'C1', specialty: 'Економіка', field: 'Соціальні науки, журналістика та інформація', students: null },
    { code: 'F3', label: 'F3', specialty: 'Комп’ютерні науки', field: 'Інформаційні технології', students: null },
    { code: 'G1', label: 'G1', specialty: 'Хімічні технології та інженерія', field: 'Інженерія, виробництво та будівництво', students: null },
    { code: 'G4', label: 'G4', specialty: 'Енерговиробництво (за спеціалізацією)', field: 'Інженерія, виробництво та будівництво', students: null },
    { code: 'G8', label: 'G8', specialty: 'Матеріалознавство', field: 'Інженерія, виробництво та будівництво', students: null },
    { code: 'G9', label: 'G9', specialty: 'Прикладна механіка', field: 'Інженерія, виробництво та будівництво', students: null },
    { code: 'G10', label: 'G10', specialty: 'Металургія', field: 'Інженерія, виробництво та будівництво', students: null },
    { code: 'G11', label: 'G11', specialty: 'Машинобудування (за спеціалізаціями)', field: 'Інженерія, виробництво та будівництво', students: null }
  ];

  var DIIT_GROUPS = [
    { code: 'B10', label: 'B10', specialty: 'Філософія', field: 'Культура, мистецтво та гуманітарні науки', students: null },
    { code: 'C1', label: 'C1', specialty: 'Економіка', field: 'Соціальні науки, журналістика та інформація', students: null },
    { code: 'D3', label: 'D3', specialty: 'Менеджмент', field: 'Бізнес, адміністрування та право', students: null },
    { code: 'F3', label: 'F3', specialty: 'Комп’ютерні науки', field: 'Інформаційні технології', students: null },
    { code: 'G4', label: 'G4', specialty: 'Енерговиробництво (за спеціалізацією)', field: 'Інженерія, виробництво та будівництво', students: null },
    { code: 'G19', label: 'G19', specialty: 'Будівництво та цивільна інженерія', field: 'Інженерія, виробництво та будівництво', students: null },
    { code: 'J7', label: 'J7', specialty: 'Залізничний транспорт', field: 'Транспорт та послуги', students: null }
  ];

  var DMETI_CODES = DMETI_GROUPS.map(function (group) { return group.code; });
  var DIIT_CODES = DIIT_GROUPS.map(function (group) { return group.code; });

  /* Пари, які в PDF не мають кольору (білий фон) — спільні для обох ННІ.
     Фабрика створює окремі об'єкти для кожного набору, щоб `groups` містив
     саме коди цього ННІ, а id лишалися унікальними. */
  function sharedLessons(prefix, codes) {
    return [
      {
        id: prefix + '-method-mon',
        day: 1,
        slot: 2,
        span: 1,
        start: '11:00',
        end: '12:20',
        subject: 'Методологія наукових досліджень',
        subtitle: 'Лекції · 2 години',
        type: 'lecture',
        hours: 2,
        teacher: 'Лук’яненко Т.В.',
        teacherInfo: 'професор',
        groups: codes.slice(),
        from: '2026-11-16',
        to: '2026-12-27',
        parity: WEEK_ALL,
        format: 'Онлайн · Zoom',
        links: [{ label: 'Zoom', url: ZOOM.lukianenko }]
      },
      {
        id: prefix + '-method-tue-velichenko',
        day: 2,
        slot: 2,
        span: 2,
        start: '11:00',
        end: '14:20',
        subject: 'Методологія наукових досліджень',
        subtitle: 'Лекції · 4 години (2 пари)',
        type: 'lecture',
        hours: 4,
        teacher: 'Веліченко Олександр Борисович',
        teacherInfo: 'д. х. н., професор, завідувач кафедри фізичної хімії ННІ УДХТУ',
        groups: codes.slice(),
        from: '2026-10-05',
        to: '2026-11-15',
        parity: WEEK_ALL,
        format: 'Онлайн · Zoom',
        note: 'Дві пари поспіль: 11:00–12:20 і 13:00–14:20.',
        links: [{ label: 'Zoom', url: ZOOM.velichenko }]
      },
      {
        id: prefix + '-it-tue',
        day: 2,
        slot: 4,
        span: 1,
        start: '14:30',
        end: '15:50',
        subject: 'Інформаційні технології в наукових дослідженнях',
        subtitle: 'Лекції · 2 години',
        type: 'lecture',
        hours: 2,
        teacher: 'Гнатушенко Вікторія Володимирівна',
        teacherInfo: 'д. т. н., професор, завідувач кафедри інформаційних технологій і систем ННІ ДМетІ',
        groups: codes.slice(),
        from: '2026-10-05',
        to: '2026-12-27',
        parity: WEEK_ALL,
        format: 'Онлайн · Zoom + Google Classroom',
        note: 'Zoom: ідентифікатор 821 9404 7481, код доступу 047866. Classroom: код курсу k3np5m7.',
        links: [
          { label: 'Zoom', url: ZOOM.gnatush },
          { label: 'Classroom', url: ZOOM.classroom }
        ]
      },
      {
        id: prefix + '-phil-wed',
        day: 3,
        slot: 3,
        span: 1,
        start: '13:00',
        end: '14:20',
        subject: 'Філософія науки',
        subtitle: 'Лекції · 2 години',
        type: 'lecture',
        hours: 2,
        teacher: 'Хміль Володимир Васильович',
        teacherInfo: 'д. філос. н., професор, завідувач кафедри філософії і соціології ННІ ДІІТ',
        groups: codes.slice(),
        from: '2026-10-05',
        to: '2026-12-27',
        parity: WEEK_ALL,
        format: 'Онлайн · Zoom',
        note: 'Спільна лекція для ДМетІ та ДІІТ.',
        links: [{ label: 'Zoom', url: ZOOM.khmil }]
      }
    ];
  }

  var DMETI_LESSONS = sharedLessons('dmety', DMETI_CODES).concat([
    {
      id: 'dmety-phil-mon',
      day: 1,
      slot: 3,
      span: 1,
      start: '13:00',
      end: '14:20',
      subject: 'Філософія науки',
      subtitle: 'Лекції · 2 години',
      type: 'lecture',
      hours: 2,
      teacher: 'Бескаравайний Станіслав Сергійович',
      teacherInfo: 'к. філос. н., доцент, завідувач кафедри філософії та українознавства ННІ УДХТУ',
      groups: DMETI_CODES.slice(),
      from: '2026-10-05',
      to: '2026-12-27',
      parity: WEEK_ALL,
      format: 'Онлайн · Zoom',
      note: 'У PDF посилання для цієї пари не вказано. Додано Zoom, який викладач використовує в УДХТУ, — уточніть перед заняттям.',
      links: [{ label: 'Zoom', url: ZOOM.beskaravainyi }]
    },
    {
      id: 'dmety-method-tue',
      day: 2,
      slot: 2,
      span: 1,
      start: '11:00',
      end: '12:20',
      subject: 'Методологія наукових досліджень',
      subtitle: 'Лекції · 2 години',
      type: 'lecture',
      hours: 2,
      teacher: 'Лук’яненко Т.В.',
      teacherInfo: 'професор',
      groups: DMETI_CODES.slice(),
      from: '2026-11-16',
      to: '2026-12-27',
      parity: WEEK_ALL,
      format: 'Онлайн · Zoom',
      note: 'Для аспірантів ДМетІ.',
      links: [{ label: 'Zoom', url: ZOOM.lukianenko }]
    },
    {
      id: 'dmety-it-tue-num',
      day: 2,
      slot: 5,
      span: 1,
      start: '16:00',
      end: '17:20',
      subject: 'Інформаційні технології в наукових дослідженнях',
      subtitle: 'Практичні · чисельник',
      type: 'practical',
      hours: 2,
      teacher: 'Гнатушенко Вікторія Володимирівна',
      teacherInfo: 'д. т. н., професор, завідувач кафедри інформаційних технологій і систем ННІ ДМетІ',
      groups: DMETI_CODES.slice(),
      from: '2026-10-05',
      to: '2026-12-27',
      parity: WEEK_NUM,
      format: 'Онлайн · Zoom',
      note: 'Чисельник: лише для аспірантів ДМетІ. Перший тиждень семестру — знаменник.',
      links: [{ label: 'Zoom', url: ZOOM.gnatush }]
    },
    {
      id: 'dmety-eng-thu',
      day: 4,
      slot: 4,
      span: 1,
      start: '14:30',
      end: '15:50',
      subject: 'Іноземна мова в науковій діяльності',
      subtitle: 'Практичні · 2 години',
      type: 'practical',
      hours: 2,
      teacher: 'Проніна Г.М.',
      teacherInfo: 'доцент',
      groups: DMETI_CODES.slice(),
      from: '2026-10-05',
      to: '2026-12-27',
      parity: WEEK_ALL,
      format: 'Онлайн · Zoom',
      note: 'Для аспірантів ДМетІ.',
      links: [{ label: 'Zoom', url: ZOOM.pronina }]
    }
  ]);

  var DIIT_LESSONS = sharedLessons('diit', DIIT_CODES).concat([
    {
      id: 'diit-method-tue',
      day: 2,
      slot: 3,
      span: 1,
      start: '13:00',
      end: '14:20',
      subject: 'Методологія наукових досліджень',
      subtitle: 'Лекції · 2 години',
      type: 'lecture',
      hours: 2,
      teacher: 'Лук’яненко Т.В.',
      teacherInfo: 'професор',
      groups: DIIT_CODES.slice(),
      from: '2026-11-16',
      to: '2026-12-27',
      parity: WEEK_ALL,
      format: 'Онлайн · Zoom',
      note: 'Для аспірантів ДІІТ.',
      links: [{ label: 'Zoom', url: ZOOM.lukianenko }]
    },
    {
      id: 'diit-it-tue-den',
      day: 2,
      slot: 5,
      span: 1,
      start: '16:00',
      end: '17:20',
      subject: 'Інформаційні технології в наукових дослідженнях',
      subtitle: 'Практичні · знаменник',
      type: 'practical',
      hours: 2,
      teacher: 'Гнатушенко Вікторія Володимирівна',
      teacherInfo: 'д. т. н., професор, завідувач кафедри інформаційних технологій і систем ННІ ДМетІ',
      groups: DIIT_CODES.slice(),
      from: '2026-10-05',
      to: '2026-12-27',
      parity: WEEK_DEN,
      format: 'Онлайн · Zoom',
      note: 'Знаменник: лише для аспірантів ДІІТ. Перший тиждень семестру — знаменник.',
      links: [{ label: 'Zoom', url: ZOOM.gnatush }]
    },
    {
      id: 'diit-eng-thu',
      day: 4,
      slot: 4,
      span: 1,
      start: '14:30',
      end: '15:50',
      subject: 'Іноземна мова в науковій діяльності',
      subtitle: 'Практичні · 2 години',
      type: 'practical',
      hours: 2,
      teacher: 'Купцова Т.А.',
      teacherInfo: 'доцент',
      groups: DIIT_CODES.slice(),
      from: '2026-10-05',
      to: '2026-12-27',
      parity: WEEK_ALL,
      format: 'Онлайн · Zoom',
      note: 'Для аспірантів ДІІТ.',
      links: [{ label: 'Zoom', url: ZOOM.kuptsova }]
    },
    {
      id: 'diit-phil-fri',
      day: 5,
      slot: 1,
      span: 1,
      start: '09:30',
      end: '10:50',
      subject: 'Філософія науки',
      subtitle: 'Лекції · 2 години',
      type: 'lecture',
      hours: 2,
      teacher: 'Хміль Володимир Васильович',
      teacherInfo: 'д. філос. н., професор, завідувач кафедри філософії і соціології ННІ ДІІТ',
      groups: DIIT_CODES.slice(),
      from: '2026-10-05',
      to: '2026-12-27',
      parity: WEEK_ALL,
      format: 'Онлайн · Zoom',
      note: 'Окрема пара для аспірантів ДІІТ.',
      links: [{ label: 'Zoom', url: ZOOM.khmil }]
    }
  ]);

  var DMETI = {
    SEMESTER: SEMESTER,
    SLOTS: SLOTS,
    GROUPS: DMETI_GROUPS,
    LESSONS: DMETI_LESSONS,
    WEEK_ALL: WEEK_ALL,
    WEEK_NUM: WEEK_NUM,
    WEEK_DEN: WEEK_DEN
  };

  var DIIT = {
    SEMESTER: SEMESTER,
    SLOTS: SLOTS,
    GROUPS: DIIT_GROUPS,
    LESSONS: DIIT_LESSONS,
    WEEK_ALL: WEEK_ALL,
    WEEK_NUM: WEEK_NUM,
    WEEK_DEN: WEEK_DEN
  };

  var SOURCE = {
    url: 'source/Розклад_занять_1_семестр_2026_2027_ДМетІ_ДІІТ.pdf',
    title: 'Розклад занять аспірантів першого курсу денної форми навчання на І семестр 2026-2027 навчального року (з 05.10.2026 по 27.12.2026)',
    approved: 'затверджено проректором з наукової роботи УДУНТ, проф. Ю.С. Пройдак'
  };

  global.SCHEDULE_INSTITUTES = [
    {
      id: 'udhtu',
      label: 'УДХТУ',
      full: 'ННІ УДХТУ',
      site: 'https://udhtu.edu.ua/',
      example: 'G3, E3 або Н1',
      source: {
        url: 'source/Розклад_занять_1_семестр_2026_2027_УДХТУ.pdf',
        title: 'Розклад занять аспірантів першого курсу денної форми навчання на І семестр 2026-2027 навчального року',
        approved: 'затверджено 29.09.2026, ННІ УДХТУ'
      },
      data: global.SCHEDULE
    },
    {
      id: 'dmety',
      label: 'ДМетІ',
      full: 'ННІ ДМетІ',
      site: 'https://dmeti.ust.edu.ua/',
      logo: {
        src: 'assets/logo-dmety.png',
        alt: 'ДМетІ',
        title: 'Навчально-науковий інститут «Дніпровський металургійний інститут»'
      },
      example: 'F3 або G10',
      source: SOURCE,
      data: DMETI
    },
    {
      id: 'diit',
      label: 'ДІІТ',
      full: 'ННІ ДІІТ',
      site: 'https://diit.ust.edu.ua/',
      logo: {
        src: 'assets/logo-diit.png',
        alt: 'ДІІТ',
        title: 'Навчально-науковий інститут «Дніпровський інститут інфраструктури та транспорту»'
      },
      example: 'J7 або B10',
      source: SOURCE,
      data: DIIT
    }
  ];
})(window);
