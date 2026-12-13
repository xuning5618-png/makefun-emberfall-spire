'use strict';
/* Emberfall Spire - bootstrap, keyboard controls, ambient ember particles. */
(function () {
  var EF = window.EF;
  var G = EF.G;

  /* ---------- drifting embers background ---------- */
  var canvas = document.getElementById('embers');
  var ctx = canvas.getContext('2d');
  var particles = [];
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  function spawn(anywhere) {
    return {
      x: Math.random() * canvas.width,
      y: anywhere ? Math.random() * canvas.height : canvas.height + 6,
      r: 0.8 + Math.random() * 2.2,
      vy: -(0.25 + Math.random() * 0.75),
      vx: (Math.random() - 0.5) * 0.35,
      sway: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.6
    };
  }
  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.sway += 0.02;
      p.x += p.vx + Math.sin(p.sway) * 0.3;
      p.y += p.vy;
      if (p.y < -8 || p.x < -8 || p.x > canvas.width + 8) particles[i] = spawn(false);
      var flicker = 0.75 + Math.sin(p.sway * 3) * 0.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,' + Math.round(130 + p.alpha * 80) + ',50,' + (p.alpha * flicker) + ')';
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }
  resize();
  window.addEventListener('resize', resize);
  for (var i = 0; i < 70; i++) particles.push(spawn(true));
  requestAnimationFrame(tick);
  document.title = 'Emberfall Spire - a roguelike deckbuilder';

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown', function (ev) {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var key = ev.key.toLowerCase();
    if (key === 'm') {
      EF.audio.toggleMute();
      EF.render();
      return;
    }
    if (key === 'escape') {
      if (EF.ui.overlay) EF.closeOverlay();
      else if (G.screen !== 'title') EF.openOverlay('pause');
      return;
    }
    if (EF.ui.overlay) return;
    if (G.screen === 'title' && (key === 'enter' || key === ' ')) {
      ev.preventDefault();
      EF.audio.unlock();
      EF.engine.newRun();
      EF.render();
      return;
    }
    if (G.screen !== 'combat' || !G.combat || G.combat.over || EF.ui.busy) return;
    if (key === 'e') {
      EF.ui.selectedUid = null;
      EF.engine.endTurn();
      EF.render();
      if (G.combat && G.combat.over) {
        EF.ui.busy = true;
        setTimeout(function () {
          EF.ui.busy = false;
          EF.engine.finishCombat();
          EF.render();
        }, 800);
      }
      return;
    }
    var n = parseInt(key, 10);
    if (n >= 1 && n <= 9) {
      var card = G.combat.hand[n - 1];
      if (card) EF.tryPlayCard(card.uid);
    }
  });

  /* First pointer interaction unlocks WebAudio (autoplay policy). */
  document.addEventListener('pointerdown', function () { EF.audio.unlock(); }, { once: true });

  EF.render();
})();
