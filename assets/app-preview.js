/* Застарілий файл: інтерфейс трьох ННІ тепер у assets/app.js.
   Залишений, щоб уже закешовані копії /test/index.html продовжували працювати. */
(function () {
  'use strict';

  var base = window.SCHEDULE_BASE || '';
  var script = document.createElement('script');
  script.src = base + 'assets/app.js';
  document.body.appendChild(script);
})();
