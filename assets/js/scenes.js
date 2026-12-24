/* Animated physics scenes from the "Cosmic Backdrops" page: <canvas data-scene="strings|hydrogen">. */
(function () {
  var TAU = Math.PI * 2;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ACCENT = [143, 193, 185], INK = [232, 230, 223], MUTED = [163, 166, 181], WARM = [242, 149, 58];
  var FONT = '13px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';

  function rgba(rgb, a) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + Math.max(0, Math.min(1, a)) + ')';
  }

  function makeSprite(rgb) {
    var s = document.createElement('canvas'), r = 32;
    s.width = s.height = 2 * r;
    var c = s.getContext('2d'), g = c.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, rgba(rgb, 0.95));
    g.addColorStop(0.45, rgba(rgb, 0.5));
    g.addColorStop(1, rgba(rgb, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 2 * r, 2 * r);
    return s;
  }
  var sprites = { accent: makeSprite(ACCENT), warm: makeSprite(WARM) };

  function mount(canvas) {
    var ctx = canvas.getContext('2d'), W = 0, H = 0;
    var pointer = { x: -9999, y: -9999, down: false };

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function stamp(sprite, x, y, size, alpha) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      ctx.globalAlpha = 1;
    }

    // Fade what is drawn behind the page's text. The erasing shape is a shadow
    // cast from off-canvas, which gives it a soft edge.
    function clearBehindText() {
      var rect = canvas.getBoundingClientRect(), dpr = canvas.width / W;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.shadowColor = 'rgba(0,0,0,0.88)';
      ctx.shadowBlur = 44 * dpr;
      ctx.shadowOffsetX = 1e4 * dpr;
      window.textBoxes().forEach(function (r) {
        if (r.top < rect.bottom) ctx.fillRect(r.left - rect.left - 12 - 1e4, r.top - rect.top - 8, r.width + 24, r.height + 16);
      });
      ctx.restore();
    }

    /* ---- closed and open strings, joining and splitting ---- */
    // Closed strings are vibrating loops (left- and right-moving modes) that
    // drag their worldsheet behind them as a fading tube. Loops that meet
    // join (pants diagram), larger loops split; open strings sweep out strips.

    function strings() {
      var RATIO = 0.38, HIST = 30;
      var count = Math.max(5, Math.min(12, Math.round(W * H / 110000)));
      var maxLoops = count + 3, minLoops = Math.max(3, count - 3);
      var loops = [], opens = [], ghosts = [], flashes = [], splitCheck = 0, clickCool = 0;

      function newLoop(x, y, r, vx, vy) {
        var modes = [];
        for (var n = 2; n <= 5; n++) {
          modes.push({
            n: n,
            a: r * (0.04 + Math.random() * 0.06) / Math.sqrt(n),
            b: r * (0.04 + Math.random() * 0.06) / Math.sqrt(n),
            p: Math.random() * TAU, q: Math.random() * TAU
          });
        }
        if (vx === undefined) {
          var ang = Math.random() * TAU, sp = 14 + Math.random() * 16;
          vx = Math.cos(ang) * sp; vy = Math.sin(ang) * sp;
        }
        return { x: x, y: y, r: r, vx: vx, vy: vy, modes: modes, hist: [], histAcc: 0, age: 0, excite: 0, phase: Math.random() * 6 };
      }

      for (var i = 0; i < count; i++) loops.push(newLoop(Math.random() * W, Math.random() * H, 20 + Math.random() * 22));
      for (var k = 0; k < 3; k++) {
        opens.push({
          x: Math.random() * W, y: Math.random() * H, len: 90 + Math.random() * 80,
          ang: Math.random() * TAU, spin: (Math.random() - 0.5) * 0.3,
          vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
          modes: [1, 2, 3].map(function (n) { return { n: n, a: (10 + Math.random() * 10) / n, p: Math.random() * TAU }; }),
          hist: [], histAcc: 0, phase: 0, excite: 0
        });
      }

      function loopAngle(L) { return Math.atan2(L.vy, L.vx) + Math.PI / 2; }

      function loopPath(L) {
        var sp = Math.hypot(L.vx, L.vy) || 1, dx = L.vx / sp, dy = L.vy / sp;
        var px = -dy, py = dx, boost = 1 + L.excite * 2.5;
        ctx.beginPath();
        for (var i = 0; i <= 72; i++) {
          var s = i / 72 * TAU, rr = L.r;
          for (var k = 0; k < L.modes.length; k++) {
            var m = L.modes[k];
            rr += boost * (m.a * Math.cos(m.n * s - m.n * L.phase + m.p) + m.b * Math.cos(m.n * s + m.n * L.phase + m.q));
          }
          var u = Math.cos(s) * rr, v = Math.sin(s) * rr * RATIO;
          ctx.lineTo(L.x + px * u + dx * v, L.y + py * u + dy * v);
        }
        ctx.closePath();
      }

      function drawTube(hist, fade) {
        var n = hist.length;
        if (n < 2) return;
        ctx.lineWidth = 1;
        for (var i = 0; i < n; i += 2) {
          var h = hist[i];
          ctx.strokeStyle = rgba(ACCENT, 0.24 * (i + 1) / n * fade);
          ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * RATIO, h.a, 0, TAU); ctx.stroke();
        }
        for (var j = 1; j < n; j++) {
          var p = hist[j - 1], q = hist[j];
          ctx.strokeStyle = rgba(ACCENT, 0.34 * j / n * fade);
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(p.a) * p.r, p.y + Math.sin(p.a) * p.r);
          ctx.lineTo(q.x + Math.cos(q.a) * q.r, q.y + Math.sin(q.a) * q.r);
          ctx.moveTo(p.x - Math.cos(p.a) * p.r, p.y - Math.sin(p.a) * p.r);
          ctx.lineTo(q.x - Math.cos(q.a) * q.r, q.y - Math.sin(q.a) * q.r);
          ctx.stroke();
        }
      }

      function retire(L) {
        var h = L.hist.concat([{ x: L.x, y: L.y, r: L.r, a: loopAngle(L) }]);
        if (h.length > 1) ghosts.push({ hist: h, life: 1 });
      }

      function split(idx) {
        var L = loops[idx];
        retire(L);
        var a = loopAngle(L), px = Math.cos(a), py = Math.sin(a), r = Math.max(14, L.r / Math.SQRT2);
        loops.splice(idx, 1,
          newLoop(L.x + px * L.r * 0.5, L.y + py * L.r * 0.5, r, L.vx + px * 18, L.vy + py * 18),
          newLoop(L.x - px * L.r * 0.5, L.y - py * L.r * 0.5, r, L.vx - px * 18, L.vy - py * 18));
        flashes.push({ x: L.x, y: L.y, life: 1 });
      }

      function openPoints(O) {
        var cs = Math.cos(O.ang), sn = Math.sin(O.ang), boost = 1 + O.excite * 2.5, pts = [];
        for (var i = 0; i <= 40; i++) {
          var s = i / 40, d = 0;
          for (var k = 0; k < O.modes.length; k++) {
            var m = O.modes[k];
            d += boost * m.a * Math.cos(m.n * Math.PI * s) * Math.cos(m.n * O.phase + m.p);
          }
          var u = (s - 0.5) * O.len;
          pts.push([O.x + cs * u - sn * d, O.y + sn * u + cs * d]);
        }
        return pts;
      }

      function move(B, sec, margin) {
        B.x += B.vx * sec; B.y += B.vy * sec;
        if ((B.x < margin && B.vx < 0) || (B.x > W - margin && B.vx > 0)) B.vx = -B.vx;
        if ((B.y < margin && B.vy < 0) || (B.y > H - margin && B.vy > 0)) B.vy = -B.vy;
        var pd = Math.hypot(B.x - pointer.x, B.y - pointer.y);
        if (pd < 160) {
          var k = 1 - pd / 160, pn = pd || 1;
          B.excite = Math.min(1, B.excite + sec * 4 * k);
          B.vx += (B.x - pointer.x) / pn * k * sec * 60;
          B.vy += (B.y - pointer.y) / pn * k * sec * 60;
        }
        var sp = Math.hypot(B.vx, B.vy);
        if (sp > 60) { B.vx *= 60 / sp; B.vy *= 60 / sp; }
        B.excite *= Math.pow(0.97, sec * 60);
      }

      function record(B, dt, entry) {
        B.histAcc += dt;
        if (B.histAcc <= 160) return;
        B.histAcc = 0;
        B.hist.push(entry());
        if (B.hist.length > HIST) B.hist.shift();
      }

      // Two closed strings meet and become one.
      function join() {
        for (var i = 0; i < loops.length && loops.length > minLoops; i++) {
          for (var j = i + 1; j < loops.length; j++) {
            var A = loops[i], B = loops[j];
            if (A.age < 3000 || B.age < 3000 || Math.hypot(A.x - B.x, A.y - B.y) >= (A.r + B.r) * 0.55) continue;
            var wa = A.r * A.r, wb = B.r * B.r, ws = wa + wb;
            retire(A); retire(B);
            var M = newLoop((A.x * wa + B.x * wb) / ws, (A.y * wa + B.y * wb) / ws, Math.min(60, Math.sqrt(ws)),
              (A.vx * wa + B.vx * wb) / ws, (A.vy * wa + B.vy * wb) / ws);
            flashes.push({ x: M.x, y: M.y, life: 1 });
            loops.splice(j, 1); loops.splice(i, 1, M);
            return;
          }
        }
      }

      function step(dt) {
        var sec = dt / 1000;
        loops.forEach(function (L) {
          L.age += dt; L.phase += sec * 1.1;
          move(L, sec, L.r);
          record(L, dt, function () { return { x: L.x, y: L.y, r: L.r, a: loopAngle(L) }; });
        });
        opens.forEach(function (O) {
          O.phase += sec * 1.4; O.ang += O.spin * sec;
          move(O, sec, O.len / 2);
          record(O, dt, function () { var e = openPoints(O); return { x1: e[0][0], y1: e[0][1], x2: e[40][0], y2: e[40][1] }; });
        });
        join();
        // Larger loops occasionally pinch into two.
        splitCheck += dt;
        if (splitCheck > 1000) {
          splitCheck = 0;
          for (var s = 0; s < loops.length && loops.length < maxLoops; s++) {
            var L = loops[s];
            if (L.age > 5000 && L.r > 30 && Math.random() < (L.r > 48 ? 0.4 : 0.08)) { split(s); break; }
          }
        }
        clickCool -= dt;
        if (pointer.down && clickCool <= 0 && loops.length < maxLoops + 2) {
          for (var c = 0; c < loops.length; c++) {
            if (loops[c].age > 800 && Math.hypot(loops[c].x - pointer.x, loops[c].y - pointer.y) < loops[c].r) {
              split(c); clickCool = 600; break;
            }
          }
        }
        ghosts.forEach(function (g) { g.life -= dt / 2500; });
        ghosts = ghosts.filter(function (g) { return g.life > 0; });
        flashes.forEach(function (f) { f.life -= dt / 900; });
        flashes = flashes.filter(function (f) { return f.life > 0; });
      }

      // Start mid-flight, so the worldsheets are there on the first frame.
      for (var w = 0; w < 100; w++) step(50);

      return function (dt) {
        if (dt) step(dt);
        ctx.clearRect(0, 0, W, H);
        ghosts.forEach(function (g) { drawTube(g.hist, g.life); });
        loops.forEach(function (L) { drawTube(L.hist, 1); });
        opens.forEach(function (O) {
          var h = O.hist, n = h.length;
          ctx.lineWidth = 1;
          for (var i = 1; i < n; i++) {
            var p = h[i - 1], q = h[i];
            ctx.strokeStyle = rgba(ACCENT, 0.32 * i / n);
            ctx.beginPath();
            ctx.moveTo(p.x1, p.y1); ctx.lineTo(q.x1, q.y1);
            ctx.moveTo(p.x2, p.y2); ctx.lineTo(q.x2, q.y2);
            if (i % 3 === 0) { ctx.moveTo(q.x1, q.y1); ctx.lineTo(q.x2, q.y2); }
            ctx.stroke();
          }
        });

        ctx.save();
        ctx.lineWidth = 1.5;
        ctx.shadowBlur = 10;
        ctx.shadowColor = rgba(ACCENT, 0.7);
        loops.forEach(function (L) {
          ctx.strokeStyle = rgba(INK, 0.5 + 0.35 * L.excite);
          loopPath(L); ctx.stroke();
        });
        var ends = [];
        opens.forEach(function (O) {
          var pts = openPoints(O);
          ends.push(pts[0], pts[40]);
          ctx.strokeStyle = rgba(INK, 0.5 + 0.35 * O.excite);
          ctx.beginPath();
          pts.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
          ctx.stroke();
        });
        ctx.restore();
        ends.forEach(function (p) { stamp(sprites.warm, p[0], p[1], 13, 0.8); });
        flashes.forEach(function (f) { stamp(sprites.warm, f.x, f.y, 30 + 50 * (1 - f.life), f.life * 0.7); });
        clearBehindText();
      };
    }

    /* ---- hydrogen: stationary states and radiative transitions ---- */
    // An eigenstate has a time-independent |psi|^2. A superposition of two
    // levels carries a cross term oscillating at (E_b - E_a)/hbar, so the
    // charge cloud sloshes like a dipole and couples to light. The atom climbs
    // 1s -> 2p -> 3d by absorbing photons and cascades back (dl = +-1); photons
    // travel perpendicular to the dipole axis, polarised along it.

    function hydrogen() {
      var LEVELS = [{ name: '1s', E: -13.6 }, { name: '2p', E: -3.4 }, { name: '3d', E: -13.6 / 9 }];
      var LINES = {
        1: { label: 'Lyman-α  121.6 nm', short: 'Lyman-α', rgb: [176, 140, 255], lam: 11 },
        3: { label: 'Balmer Hα  656.3 nm', short: 'Hα', rgb: [255, 104, 92], lam: 36 }
      };
      function line(a, b) { return LINES[a + b]; } // 1s-2p: 0+1, 2p-3d: 1+2

      var N = 170, L = 22, NN = N * N;
      var basis = [new Float32Array(NN), new Float32Array(NN), new Float32Array(NN)];
      var win = new Float32Array(NN), rho = new Float32Array(NN);
      var c1 = 1 / Math.sqrt(Math.PI), c2 = 1 / (4 * Math.sqrt(TAU)), c3 = 1 / (81 * Math.sqrt(6 * Math.PI));
      for (var j = 0; j < N; j++) {
        for (var i = 0; i < N; i++) {
          // x-z slice (y = 0), lengths in Bohr radii, z up on screen
          var x = ((i + 0.5) / N * 2 - 1) * L, z = (1 - (j + 0.5) / N * 2) * L, r = Math.hypot(x, z), o = j * N + i;
          basis[0][o] = c1 * Math.exp(-r);
          basis[1][o] = c2 * z * Math.exp(-r / 2);
          basis[2][o] = c3 * (3 * z * z - r * r) * Math.exp(-r / 3);
          var e = Math.max(0, Math.min(1, (L - r) / (0.25 * L)));
          win[o] = e * e * (3 - 2 * e);
        }
      }
      var off = document.createElement('canvas');
      off.width = off.height = N;
      var offCtx = off.getContext('2d'), img = offCtx.createImageData(N, N);

      var seq = [1, 2, 1, 0], seqPos = 0, cur = reduceMotion ? 1 : 0, target = cur;
      var phase = 'hold', timer = 1500, mix = 0, phi = 0, photon = null, emitted = false, side = 1, axis = 0;

      function step(dt, R) {
        if (pointer.down) { axis += pointer.dx * 0.006; pointer.dx = 0; }
        if (phase === 'hold') {
          timer -= dt;
          if (timer <= 0) {
            target = seq[seqPos];
            seqPos = (seqPos + 1) % seq.length;
            mix = 0; emitted = false;
            side = Math.random() < 0.5 ? -1 : 1;
            if (target > cur) {
              phase = 'in';
              photon = { d: Math.hypot(W, H) * 0.55, v: -1, line: line(cur, target) };
            } else phase = 'mix';
          }
        } else if (phase === 'in') {
          photon.d -= dt * 0.3;
          if (photon.d <= R * 0.12) { photon = null; phase = 'mix'; }
        } else {
          mix += dt / 4200;
          if (!emitted && target < cur && mix > 0.45) {
            emitted = true;
            photon = { d: R * 0.12, v: 1, line: line(cur, target) };
          }
          if (mix >= 1) { cur = target; phase = 'hold'; timer = 3000; mix = 0; }
        }
        if (photon && photon.v > 0) {
          photon.d += dt * 0.3;
          if (photon.d > Math.hypot(W, H)) photon = null;
        }
        phi += dt * 0.001 * TAU * 0.26 * Math.abs(LEVELS[target].E - LEVELS[cur].E);
      }

      return function (dt) {
        var ladder = W >= 520 ? 190 : 0; // room for the energy levels beside the cloud
        var R = Math.min((H - 40) / 2, (W - ladder) / 2), cx = (W - ladder) / 2, cy = R + 4;
        step(dt, R);
        ctx.clearRect(0, 0, W, H);
        var dir = [Math.cos(axis), Math.sin(axis)], up = [Math.sin(axis), -Math.cos(axis)];

        var a = 1, b = 0;
        if (phase === 'mix') {
          var sm = mix * mix * (3 - 2 * mix);
          a = Math.cos(sm * Math.PI / 2); b = Math.sin(sm * Math.PI / 2);
        }
        var A = basis[cur], B = basis[target], cross = 2 * a * b * Math.cos(phi), max = 1e-12, k;
        for (k = 0; k < NN; k++) {
          var v = Math.max(0, a * a * A[k] * A[k] + b * b * B[k] * B[k] + cross * A[k] * B[k]);
          rho[k] = v; if (v > max) max = v;
        }
        for (k = 0; k < NN; k++) {
          var s = Math.pow(rho[k] / max, 0.45) * win[k], hot = s * s, p = k * 4;
          img.data[p] = 143 + 97 * hot; img.data[p + 1] = 193 + 53 * hot; img.data[p + 2] = 185 + 55 * hot; img.data[p + 3] = 235 * s;
        }
        offCtx.putImageData(img, 0, 0);
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(axis);
        ctx.drawImage(off, -R, -R, 2 * R, 2 * R);
        ctx.restore();
        stamp(sprites.warm, cx, cy, 9, 0.85);

        // Photon wave packet, E-field along the dipole axis.
        ctx.font = FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (photon) {
          ctx.save();
          ctx.shadowBlur = 10;
          ctx.shadowColor = rgba(photon.line.rgb, 0.8);
          ctx.strokeStyle = rgba(photon.line.rgb, 1);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (var u = -80; u <= 80; u += 2) {
            var dist = photon.d + u;
            if (dist < R * 0.1) continue;
            var amp = 10 * Math.exp(-(u * u) / 1600) * Math.sin(TAU * u / photon.line.lam);
            ctx.lineTo(cx + dir[0] * side * dist + up[0] * amp, cy + dir[1] * side * dist + up[1] * amp);
          }
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = rgba(photon.line.rgb, 1);
          ctx.fillText(photon.line.label, cx + dir[0] * side * photon.d + up[0] * 26, cy + dir[1] * side * photon.d + up[1] * 26);
        }

        var from = LEVELS[cur], to = LEVELS[target], txt;
        if (phase === 'hold') txt = from.name + '  ·  n = ' + (cur + 1) + ', l = ' + cur + '  ·  stationary: |ψ|² does not change';
        else if (phase === 'in') txt = from.name + '  ·  absorbing a ' + photon.line.short + ' photon';
        else txt = from.name + ' + ' + to.name + '  ·  the cloud oscillates at ΔE/ħ and ' + (target > cur ? 'absorbs' : 'radiates');
        ctx.fillStyle = rgba(MUTED, 1);
        ctx.fillText(txt, W / 2, H - 14);

        if (!ladder) return;
        var lx = W - ladder + 10, top = cy - R * 0.6, bot = cy + R * 0.6;
        var levelY = function (E) { return bot - (E + 13.6) / 13.6 * (bot - top); };
        ctx.textAlign = 'left';
        if (phase !== 'hold') {
          ctx.strokeStyle = rgba(line(cur, target).rgb, 0.8);
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(lx + 30, levelY(from.E)); ctx.lineTo(lx + 30, levelY(to.E)); ctx.stroke();
        }
        LEVELS.forEach(function (Lv, i) {
          var y = levelY(Lv.E), pop = i === cur ? a * a : (i === target ? b * b : 0);
          ctx.strokeStyle = rgba(MUTED, 0.35 + 0.5 * pop);
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(lx, y); ctx.lineTo(lx + 60, y); ctx.stroke();
          ctx.fillStyle = rgba(MUTED, 0.6 + 0.4 * pop);
          ctx.fillText(Lv.name + '  ' + Lv.E.toFixed(2).replace('-', '−') + ' eV', lx + 72, y);
          if (pop > 0.02) stamp(sprites.accent, lx + 30, y, 16, pop);
        });
      };
    }

    /* ---- pointer, visibility and the frame loop ---- */

    var draw, last = 0, raf = 0;

    function frame(now) {
      var dt = Math.min(50, now - last);
      last = now;
      draw(dt);
      raf = requestAnimationFrame(frame);
    }

    // Listen on the window: the strings canvas lies behind the page content.
    window.addEventListener('pointermove', function (e) {
      var rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left;
      if (pointer.down) pointer.dx += x - pointer.x;
      pointer.x = x; pointer.y = e.clientY - rect.top;
      if (pointer.down && reduceMotion) draw(0);
    });
    window.addEventListener('pointerdown', function (e) {
      if (canvas.dataset.scene === 'hydrogen' ? e.target !== canvas : e.target.closest('a, button')) return;
      var rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left; pointer.y = e.clientY - rect.top;
      pointer.dx = 0; pointer.down = true;
    });
    ['pointerup', 'pointercancel'].forEach(function (type) {
      window.addEventListener(type, function (e) {
        pointer.down = false;
        if (e.pointerType === 'touch') pointer.x = pointer.y = -9999;
      });
    });

    resize();
    draw = { strings: strings, hydrogen: hydrogen }[canvas.dataset.scene]();
    draw(0);
    window.addEventListener('resize', function () { resize(); draw(0); });
    if (reduceMotion) return;
    new IntersectionObserver(function (entries) {
      cancelAnimationFrame(raf);
      if (entries[entries.length - 1].isIntersecting) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }).observe(canvas);
  }

  document.querySelectorAll('canvas[data-scene]').forEach(mount);
})();
