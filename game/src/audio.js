'use strict';
/* Emberfall Spire - tiny WebAudio synth for sound effects.
   No audio files: every sound is a few oscillators / filtered noise. */
(function () {
  var EF = window.EF = window.EF || {};
  var ctx = null;
  var muted = false;
  try { muted = window.localStorage.getItem('emberfall-muted') === '1'; } catch (e) { muted = false; }

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    var ac = ensure();
    if (!ac || muted) return;
    var t = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, delay) {
    var ac = ensure();
    if (!ac || muted) return;
    var t = ac.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ac.sampleRate * dur));
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var ch = buf.getChannelData(0);
    for (var i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ac.createBufferSource();
    src.buffer = buf;
    var filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    var gain = ac.createGain();
    gain.gain.setValueAtTime(vol || 0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start(t);
  }

  var sounds = {
    click: function () { tone(660, 0.06, 'triangle', 0.06); },
    draw: function () { noise(0.09, 0.05, 2400); },
    play: function () { tone(420, 0.1, 'triangle', 0.09, 640); noise(0.06, 0.04, 3000); },
    hit: function () { noise(0.14, 0.2, 900); tone(150, 0.14, 'square', 0.07, 70); },
    heavyHit: function () { noise(0.24, 0.26, 600); tone(95, 0.26, 'square', 0.1, 45); },
    block: function () { tone(240, 0.12, 'sine', 0.1, 180); noise(0.08, 0.06, 1600); },
    burn: function () { noise(0.3, 0.1, 700); tone(300, 0.28, 'sawtooth', 0.03, 520); },
    hurt: function () { tone(210, 0.18, 'sawtooth', 0.09, 110); },
    heal: function () { tone(523, 0.16, 'sine', 0.08); tone(784, 0.22, 'sine', 0.08, null, 0.09); },
    coin: function () { tone(988, 0.08, 'square', 0.05); tone(1319, 0.16, 'square', 0.05, null, 0.07); },
    power: function () { tone(392, 0.2, 'triangle', 0.09); tone(587, 0.26, 'triangle', 0.09, null, 0.1); },
    death: function () { tone(320, 0.4, 'sawtooth', 0.08, 60); noise(0.35, 0.12, 500); },
    victory: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.1, null, i * 0.13); });
    },
    defeat: function () {
      [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.34, 'triangle', 0.1, null, i * 0.16); });
    },
    turn: function () { tone(520, 0.07, 'sine', 0.05, 700); },
    step: function () { noise(0.05, 0.03, 900); tone(340, 0.05, 'sine', 0.03, 420); }
  };

  EF.audio = {
    play: function (name) {
      if (muted) return;
      try { if (sounds[name]) sounds[name](); } catch (e) { /* audio is optional */ }
    },
    toggleMute: function () {
      muted = !muted;
      try { window.localStorage.setItem('emberfall-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
      return muted;
    },
    isMuted: function () { return muted; },
    unlock: function () { try { ensure(); } catch (e) { /* ignore */ } }
  };
})();
