/* Slingshot Salvage - hint line: shows the current level name and its best score. */
(function () {
  'use strict';

  var el = document.getElementById('hud-hint');
  if (!el) return;
  var lastText = null;

  function update() {
    window.requestAnimationFrame(update);
    var g = window.__SS;
    if (!g || g.screen !== 'play' || !g.level) return;
    var name, best = 0;
    if (g.mode === 'daily') {
      name = 'Daily · ' + g.dailyKey;
      var d = g.save.daily[g.dailyKey];
      if (d) best = d.bestScore || 0;
    } else {
      name = ('0' + (g.levelIdx + 1)).slice(-2) + ' · ' + g.level.name;
      var rec = g.save.levels[g.levelIdx];
      if (rec) best = rec.bestScore || 0;
    }
    var text = name + '  ·  ' + (best ? 'Best ' + best + ' pts' : 'No best yet');
    if (text !== lastText) {
      lastText = text;
      el.textContent = text;
    }
  }

  window.requestAnimationFrame(update);
})();
