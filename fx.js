/* Visual and sound effects: particle bursts, confetti, fireworks and little synth blips. */
(function (root) {
  'use strict';
  var cv = document.getElementById('fx'), g = cv.getContext('2d');
  var parts = [], rockets = [], running = false, dpr = 1;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var GOLD = ['#ffcf4a', '#ffe58a', '#fff6cf', '#ffb020'];
  var RAINBOW = ['#ff4d6d', '#ff9b3d', '#ffcf4a', '#4fd18b', '#4ea8ff', '#b76bff'];

  function size() { dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
  size(); addEventListener('resize', size);
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function scale(n) { return reduced ? Math.ceil(n / 4) : n; }

  function add(p) { parts.push(p); if (!running) { running = true; requestAnimationFrame(loop); } }

  function loop() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (var i = rockets.length - 1; i >= 0; i--) {
      var r = rockets[i];
      r.x += r.vx; r.y += r.vy; r.vy += 0.12;
      g.fillStyle = '#fff6cf'; g.beginPath(); g.arc(r.x, r.y, 2.2, 0, 7); g.fill();
      if (Math.random() < 0.8) add({ x: r.x, y: r.y, vx: rnd(-.4, .4), vy: rnd(.5, 1.5), life: 20, max: 20, c: '#ffcf4a', s: 1.6, g: 0, shape: 'dot' });
      if (r.vy >= -0.5) { rockets.splice(i, 1); explode(r.x, r.y, r.colors, r.n); }
    }
    for (var j = parts.length - 1; j >= 0; j--) {
      var p = parts[j];
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= p.drag || 0.99; p.vy *= p.drag || 0.99; p.life--;
      if (p.rot != null) p.rot += p.vr;
      var a = Math.max(0, Math.min(1, p.life / p.max * 1.5));
      if (p.life <= 0 || p.y > innerHeight + 40) { parts.splice(j, 1); continue; }
      g.globalAlpha = a; g.fillStyle = p.c;
      if (p.shape === 'rect') {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.rot * 1.7)); g.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); g.restore();
      } else if (p.shape === 'star') {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.beginPath();
        for (var k = 0; k < 5; k++) { g.lineTo(Math.cos(k * 1.2566) * p.s, Math.sin(k * 1.2566) * p.s); g.lineTo(Math.cos(k * 1.2566 + .628) * p.s * .45, Math.sin(k * 1.2566 + .628) * p.s * .45); }
        g.fill(); g.restore();
      } else { g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
    if (parts.length || rockets.length) requestAnimationFrame(loop);
    else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
  }

  function burst(x, y, colors, n, power) {
    n = scale(n || 24); power = power || 5;
    for (var i = 0; i < n; i++) {
      var ang = rnd(0, Math.PI * 2), sp = rnd(power * .3, power);
      add({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1, life: rnd(30, 55), max: 55, c: pick(colors || GOLD),
        s: rnd(1.8, 3.6), g: 0.12, drag: 0.96, shape: Math.random() < .35 ? 'star' : 'dot', rot: rnd(0, 6), vr: rnd(-.2, .2) });
    }
  }
  function explode(x, y, colors, n) {
    n = scale(n || 90);
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * Math.PI * 2 + rnd(-.05, .05), sp = rnd(2.5, 6.5);
      add({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: rnd(50, 80), max: 80, c: pick(colors), s: rnd(1.6, 2.8), g: 0.06, drag: 0.975, shape: 'dot' });
    }
    S.boom();
  }
  /* Particles sucked into a point (charging up) */
  function implode(x, y, colors, n) {
    n = scale(n || 40);
    for (var i = 0; i < n; i++) {
      var ang = rnd(0, Math.PI * 2), r = rnd(120, Math.max(innerWidth, innerHeight) * .6), life = rnd(28, 46);
      var sx = x + Math.cos(ang) * r, sy = y + Math.sin(ang) * r;
      add({ x: sx, y: sy, vx: (x - sx) / life, vy: (y - sy) / life, life: life, max: life * .7, c: pick(colors || GOLD), s: rnd(1.5, 3), g: 0, drag: 1, shape: 'dot' });
    }
  }
  function confetti(n, colors) {
    n = scale(n || 120);
    for (var i = 0; i < n; i++) {
      add({ x: rnd(0, innerWidth), y: rnd(-innerHeight * .5, -10), vx: rnd(-1.5, 1.5), vy: rnd(1.5, 4), life: 400, max: 400,
        c: pick(colors || RAINBOW), s: rnd(4, 7), g: 0.04, drag: 0.995, shape: 'rect', rot: rnd(0, 6), vr: rnd(-.15, .15) });
    }
  }
  function cannon(n, colors) {
    n = scale(n || 80);
    [[0, innerHeight, 1], [innerWidth, innerHeight, -1]].forEach(function (c) {
      for (var i = 0; i < n / 2; i++) {
        var sp = rnd(9, 17), ang = rnd(-1.35, -0.9);
        add({ x: c[0], y: c[1], vx: Math.cos(ang) * sp * c[2], vy: Math.sin(ang) * sp, life: 260, max: 260, c: pick(colors || RAINBOW),
          s: rnd(4, 7), g: 0.18, drag: 0.985, shape: 'rect', rot: rnd(0, 6), vr: rnd(-.2, .2) });
      }
    });
  }
  function fireworks(count, colors) {
    count = reduced ? 1 : count;
    for (var i = 0; i < count; i++) (function (i) {
      setTimeout(function () {
        rockets.push({ x: rnd(innerWidth * .15, innerWidth * .85), y: innerHeight, vx: rnd(-1, 1), vy: -rnd(10, 14),
          colors: colors ? [pick(colors), pick(colors), '#ffffff'] : [pick(RAINBOW), pick(RAINBOW), '#ffffff'], n: 90 });
        S.whoosh();
        if (!running) { running = true; requestAnimationFrame(loop); }
      }, i * 380 + rnd(0, 150));
    })(i);
  }

  /* ---------- Sound ---------- */
  var ac = null, muted = false;
  function ctx() {
    if (muted) return null;
    if (!ac) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, dur, type, vol, slide, delay) {
    var a = ctx(); if (!a) return;
    var t = a.currentTime + (delay || 0), o = a.createOscillator(), v = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v); v.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, hp) {
    var a = ctx(); if (!a) return;
    var b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    var s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain();
    f.type = 'highpass'; f.frequency.value = hp || 800; v.gain.value = vol || 0.2;
    s.buffer = b; s.connect(f); f.connect(v); v.connect(a.destination); s.start();
  }
  var NOTES = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093];
  var S = {
    unlock: function () { ctx(); },
    tick: function () { tone(rnd(900, 1300), 0.03, 'square', 0.025); },
    lock: function (i) { tone(NOTES[Math.min(i, NOTES.length - 1)] / 2, 0.12, 'triangle', 0.18); noise(0.05, 0.08, 2000); },
    badge: function (tier) { var f = NOTES[Math.min(10, 2 + tier * 1.5 | 0)]; tone(f, 0.25, 'sine', 0.12); tone(f * 1.5, 0.3, 'sine', 0.06, null, 0.06); },
    rank: function (tier) {
      var seq = tier >= 4 ? [0, 2, 4, 7, 9, 10] : tier >= 2 ? [0, 2, 4, 5] : [0, 2];
      seq.forEach(function (n, i) { tone(NOTES[n], 0.35, 'triangle', 0.14, null, i * 0.09); });
    },
    end: function () { tone(220, 0.25, 'square', 0.06, 90); noise(0.15, 0.1, 600); },
    charge: function (dur) { tone(110, dur, 'sawtooth', 0.04, 880); tone(220, dur, 'sine', 0.06, 1320); },
    upgrade: function (k) { var b = [0, 523, 659, 784, 1047][k] || 1047; tone(b, 0.5, 'triangle', 0.16); tone(b * 1.25, 0.5, 'triangle', 0.1, null, 0.05); tone(b * 1.5, 0.6, 'sine', 0.1, null, 0.1); noise(0.25, 0.12, 1500); },
    slam: function () { tone(70, 0.5, 'sine', 0.3, 35); noise(0.4, 0.25, 200); },
    star: function (i) { tone(NOTES[Math.min(10, 3 + i)], 0.3, 'sine', 0.13); tone(NOTES[Math.min(10, 3 + i)] * 2, 0.2, 'sine', 0.04, null, 0.03); },
    whoosh: function () { tone(300, 0.5, 'sawtooth', 0.03, 1400); },
    boom: function () { noise(0.6, 0.25, 300); tone(90, 0.4, 'sine', 0.2, 40); },
    setMuted: function (m) { muted = m; }
  };

  root.FX = { implode: implode, burst: burst, confetti: confetti, cannon: cannon, fireworks: fireworks, sound: S, GOLD: GOLD, RAINBOW: RAINBOW, reduced: reduced };
})(this);
