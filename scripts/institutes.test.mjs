/* Цілісність розкладу трьох ННІ: коди, заняття, паритет, відсутність накладок.
   Дані — статичні файли, тому тест завантажує їх у VM без браузера. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadSite() {
  const context = { console };
  context.window = context;
  vm.createContext(context);

  for (const file of ['assets/data.js', 'assets/data-institutes.js', 'assets/dates.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  }

  return context;
}

const site = loadSite();
const D = site.ScheduleDates;
const institutes = site.SCHEDULE_INSTITUTES;

function dataOf(id) {
  const institute = institutes.find((item) => item.id === id);
  assert.ok(institute, `ННІ ${id} відсутній`);
  return institute.data;
}

function minutes(time) {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

test('є три ННІ з повними даними', () => {
  assert.equal(institutes.map((item) => item.id).join(','), 'udhtu,dmety,diit');

  for (const institute of institutes) {
    assert.ok(institute.label, `${institute.id}: немає label`);
    assert.ok(institute.full, `${institute.id}: немає full`);
    assert.ok(institute.source && institute.source.url, `${institute.id}: немає джерела`);

    const data = institute.data;
    assert.ok(data, `${institute.id}: немає даних`);
    assert.ok(data.SEMESTER && data.SEMESTER.start && data.SEMESTER.end,
      `${institute.id}: немає семестру`);
    assert.ok(Array.isArray(data.SLOTS) && data.SLOTS.length > 0,
      `${institute.id}: немає слотів`);
    assert.ok(Array.isArray(data.GROUPS) && data.GROUPS.length > 0,
      `${institute.id}: немає спеціальностей`);
    assert.ok(Array.isArray(data.LESSONS) && data.LESSONS.length > 0,
      `${institute.id}: немає занять`);
  }
});

for (const institute of institutes) {
  const data = institute.data;
  const codes = new Set(data.GROUPS.map((group) => group.code));

  test(`${institute.id}: коди спеціальностей унікальні й заповнені`, () => {
    assert.equal(codes.size, data.GROUPS.length, 'коди повторюються');
    for (const group of data.GROUPS) {
      assert.match(group.code, /^[A-Z]\d+$/, `некоректний код ${group.code}`);
      assert.ok(group.specialty, `${group.code}: немає назви спеціальності`);
      assert.ok(group.field, `${group.code}: немає галузі`);
    }
  });

  test(`${institute.id}: заняття коректні й посилаються на наявні коди`, () => {
    const ids = new Set();
    const parities = new Set(['all', 'numerator', 'denominator']);

    for (const lesson of data.LESSONS) {
      assert.ok(lesson.id, 'заняття без id');
      assert.ok(!ids.has(lesson.id), `повторний id ${lesson.id}`);
      ids.add(lesson.id);

      assert.ok(lesson.day >= 1 && lesson.day <= 7, `${lesson.id}: день ${lesson.day}`);
      assert.ok(Number.isInteger(lesson.slot) && lesson.slot >= 0, `${lesson.id}: слот`);
      assert.ok(lesson.span >= 1, `${lesson.id}: span`);
      assert.ok(minutes(lesson.end) > minutes(lesson.start), `${lesson.id}: час`);
      assert.ok(lesson.subject, `${lesson.id}: немає предмета`);
      assert.ok(lesson.teacher, `${lesson.id}: немає викладача`);
      assert.ok(parities.has(lesson.parity), `${lesson.id}: паритет ${lesson.parity}`);
      assert.ok(lesson.from <= lesson.to, `${lesson.id}: період`);

      assert.ok(Array.isArray(lesson.groups) && lesson.groups.length > 0,
        `${lesson.id}: немає груп`);
      for (const code of lesson.groups) {
        assert.ok(codes.has(code), `${lesson.id}: невідомий код ${code}`);
      }
    }
  });

  test(`${institute.id}: кожне заняття реально відбувається в семестрі`, () => {
    for (const lesson of data.LESSONS) {
      const dates = D.occurrences(lesson, data.SEMESTER);
      assert.ok(dates.length > 0, `${lesson.id}: жодної дати`);
      for (const date of dates) {
        assert.ok(date >= lesson.from && date <= lesson.to,
          `${lesson.id}: ${date} поза періодом`);
        assert.ok(D.matchesParity(D.parseISO(date), data.SEMESTER, lesson.parity),
          `${lesson.id}: ${date} не відповідає паритету`);
      }
    }
  });
}

/* ДМетІ та ДІІТ не мають варіантів курсів, тому накладки перевіряємо строго. */
for (const id of ['dmety', 'diit']) {
  const data = dataOf(id);

  test(`${id}: немає накладок у розкладі`, () => {
    const lessons = data.LESSONS;
    for (let i = 0; i < lessons.length; i += 1) {
      for (let j = i + 1; j < lessons.length; j += 1) {
        const a = lessons[i];
        const b = lessons[j];

        if (a.day !== b.day) continue;
        if (a.from > b.to || b.from > a.to) continue;
        if (a.parity !== 'all' && b.parity !== 'all' && a.parity !== b.parity) continue;
        if (!a.groups.some((code) => b.groups.includes(code))) continue;

        const overlap = Math.min(minutes(a.end), minutes(b.end)) -
          Math.max(minutes(a.start), minutes(b.start));
        assert.ok(overlap <= 0, `накладка ${a.id} і ${b.id}`);
      }
    }
  });
}

test('ДМетІ: пара вівторка 16:00 — чисельник', () => {
  const lesson = dataOf('dmety').LESSONS.find((item) => item.id === 'dmety-it-tue-num');
  assert.ok(lesson, 'немає практичної пари');
  assert.equal(lesson.parity, 'numerator');
  assert.equal(lesson.start, '16:00');
  assert.equal(lesson.end, '17:20');
});

test('ДІІТ: пара вівторка 16:00 — знаменник', () => {
  const lesson = dataOf('diit').LESSONS.find((item) => item.id === 'diit-it-tue-den');
  assert.ok(lesson, 'немає практичної пари');
  assert.equal(lesson.parity, 'denominator');
  assert.equal(lesson.start, '16:00');
  assert.equal(lesson.end, '17:20');
});

test('спільні пари однакові в обох ННІ', () => {
  const shared = [
    ['Методологія наукових досліджень', 'Лук’яненко Т.В.', '11:00', 1],
    ['Інформаційні технології в наукових дослідженнях', 'Гнатушенко Вікторія Володимирівна', '14:30', 2],
    ['Філософія науки', 'Хміль Володимир Васильович', '13:00', 3]
  ];

  for (const [subject, teacher, start, day] of shared) {
    for (const id of ['dmety', 'diit']) {
      const found = dataOf(id).LESSONS.find((lesson) =>
        lesson.subject === subject &&
        lesson.teacher === teacher &&
        lesson.start === start &&
        lesson.day === day);
      assert.ok(found, `${id}: немає спільної пари ${subject}`);
    }
  }
});

test('УДХТУ: практичні Веліченка — щовівторка з 24.11, 2 години', () => {
  const data = dataOf('udhtu');
  const practicals = data.LESSONS.filter((lesson) =>
    lesson.subject === 'Методологія і планування наукових досліджень' &&
    lesson.teacher === 'Веліченко Олександр Борисович' &&
    lesson.type === 'practical');

  assert.equal(practicals.length, 1, 'має бути одне повторюване практичне');
  const [lesson] = practicals;
  assert.equal(lesson.day, 2, 'вівторок');
  assert.equal(lesson.start, '11:00');
  assert.equal(lesson.end, '12:20');
  assert.equal(lesson.hours, 2);
  assert.equal(lesson.from, '2026-11-24');
  assert.equal(lesson.to, '2026-12-27');
  assert.match(lesson.links[0].url, /85280203453/);

  assert.equal(
    D.occurrences(lesson, data.SEMESTER).join(','),
    '2026-11-24,2026-12-01,2026-12-08,2026-12-15,2026-12-22'
  );

  const monday = data.LESSONS.filter((item) =>
    item.day === 1 && item.subject === 'Методологія і планування наукових досліджень');
  assert.equal(monday.length, 0, 'понеділкових занять з методології не лишилося');

  const consultations = data.LESSONS.filter((item) =>
    item.subject === 'Методологія і планування наукових досліджень' &&
    item.type === 'consultation');
  assert.equal(consultations.length, 0, 'консультації замінені практичними');
});

test('ДІІТ і ДМетІ мають власні логотипи, УДХТУ — типове', () => {
  const logos = {
    diit: 'assets/logo-diit.png',
    dmety: 'assets/logo-dmety.png'
  };

  for (const [id, src] of Object.entries(logos)) {
    const institute = institutes.find((item) => item.id === id);
    assert.ok(institute.logo, `${id}: немає логотипа`);
    assert.equal(institute.logo.src, src);
    assert.ok(fs.existsSync(src), `${id}: файл логотипа відсутній`);
    assert.ok(institute.logo.alt, `${id}: немає alt`);
  }

  assert.equal(institutes.find((item) => item.id === 'udhtu').logo, undefined,
    'УДХТУ: має використовувати типове лого');
});

test('УДХТУ: англійська Савченка завершується 30.11', () => {
  const data = dataOf('udhtu');
  const lesson = data.LESSONS.find((item) => item.id === 'eng-a');
  assert.ok(lesson, 'немає заняття Савченка');
  assert.equal(lesson.to, '2026-11-30');

  const dates = D.occurrences(lesson, data.SEMESTER);
  assert.equal(dates.at(-1), '2026-11-30');
  assert.ok(dates.every((date) => date <= '2026-11-30'),
    'після 30.11 занять Савченка бути не має');
});
