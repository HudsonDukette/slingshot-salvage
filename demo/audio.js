/* Slingshot Salvage - tiny WebAudio sound kit (all sounds made in code). */
(function (root) {
  'use strict';
  var ctx = null, master = null, muted = false;

  function ensure() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  }

  function tone(opt) {
    if (!ensure() || muted) return;
    resume();
    var t0 = ctx.currentTime + (opt.delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(opt.f0, t0);
    if (opt.f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.f1), t0 + opt.dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opt.vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opt.dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + opt.dur + 0.03);
  }

  function noise(opt) {
    if (!ensure() || muted) return;
    resume();
    var t0 = ctx.currentTime + (opt.delay || 0);
    var len = Math.max(0.05, opt.dur);
    var buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = opt.filter || 'lowpass';
    f.frequency.setValueAtTime(opt.f0 || 800, t0);
    if (opt.f1) f.frequency.exponentialRampToValueAtTime(opt.f1, t0 + len);
    var g = ctx.createGain();
    g.gain.setValueAtTime(opt.vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  var Sound = {
    init: function () { ensure(); },
    setMuted: function (m) {
      muted = !!m;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
    },
    isMuted: function () { return muted; },
    launch: function (power) {
      var p = 0.75 + (power || 0.5) * 0.5;
      tone({ type: 'triangle', f0: 170 * p, f1: 560 * p, dur: 0.24, vol: 0.22 });
      noise({ dur: 0.22, vol: 0.12, filter: 'bandpass', f0: 500, f1: 2400 });
    },
    scrap: function (n) {
      var k = (n || 0) * 70;
      tone({ type: 'triangle', f0: 880 + k, f1: 1320 + k, dur: 0.11, vol: 0.2 });
      tone({ type: 'sine', f0: (880 + k) * 2, dur: 0.16, vol: 0.1, delay: 0.05 });
    },
    dock: function () {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) tone({ type: 'sine', f0: notes[i], dur: 0.5, vol: 0.16, delay: i * 0.075 });
      tone({ type: 'triangle', f0: 261.6, dur: 0.8, vol: 0.1 });
    },
    crash: function () {
      noise({ dur: 0.42, vol: 0.34, filter: 'lowpass', f0: 1400, f1: 120 });
      tone({ type: 'sawtooth', f0: 190, f1: 45, dur: 0.38, vol: 0.24 });
    },
    bounce: function () {
      tone({ type: 'sine', f0: 240, f1: 140, dur: 0.09, vol: 0.09 });
    },
    ui: function () {
      tone({ type: 'triangle', f0: 700, f1: 900, dur: 0.07, vol: 0.12 });
    },
    star: function (i) {
      tone({ type: 'sine', f0: 1100 + (i || 0) * 180, dur: 0.22, vol: 0.14, delay: (i || 0) * 0.12 });
    },
    deny: function () {
      tone({ type: 'square', f0: 150, dur: 0.09, vol: 0.07 });
      tone({ type: 'square', f0: 120, dur: 0.12, vol: 0.07, delay: 0.1 });
    }
  };
  root.SSSound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
