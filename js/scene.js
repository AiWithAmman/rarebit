(function () {
  const INK = '#2B1F33';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const LAYERS = [
    { to: 35, fill: '#8B7480', line: '#988290' },
    { to: 660, fill: '#73606E', line: '#7F6C7A' },
    { to: 2890, fill: '#5A495A', line: '#665566' },
    { to: 5150, fill: '#423446', line: '#4D3E51' },
    { to: 6371, fill: '#2C2133', line: '#382B40' }
  ];
  const BOTTOM = 6371;
  // Roughly half a pixel per km, with the thin crust stretched so you can see it.
  const toY = km => km * 0.5 + 60 * (1 - Math.exp(-km / 40));
  const END = toY(BOTTOM);

  class Scene {
    constructor(canvas) {
      this.c = canvas; this.g = canvas.getContext('2d');
      this.y = 0; this.cam = null; this.peek = null; this.signs = []; this.dirt = [];
      this.digging = 0; this.mood = 'idle'; this.moodAt = 0; this.t = 0;
      const r = window.RB.rng(42);
      this.pebbles = Array.from({ length: 420 }, () => ({ x: r(), y: 30 + r() * (END + 300), s: 2 + r() * 7, a: r() * 3, k: r() }));
      this.props = [];
      const kinds = Object.keys(PROPS);
      let recent = [];
      for (let y = 120, i = 0; y < END - 120; y += 250 + r() * 130, i++) {
        let k = Math.floor(r() * kinds.length);
        while (recent.includes(k)) k = (k + 1) % kinds.length;
        recent = [k, ...recent].slice(0, 6);
        const side = i % 2 ? 1 : -1;
        if (side < 0 && LAYERS.some(l => Math.abs(toY(l.to) + 20 - y) < 42)) continue; // keep layer names readable
        this.props.push({ kind: kinds[k], y, side, off: r(), rot: (r() - 0.5) * 0.9 });
      }
      new ResizeObserver(() => this.resize()).observe(canvas);
      this.resize();
      const scroll = d => { if (this.canPeek) { this.peek = Math.max(-this.h * 0.5, Math.min(this.y + 40, (this.peek ?? this.cam + 0) + d)); this.draw(); } };
      canvas.addEventListener('wheel', e => { if (this.canPeek) { e.preventDefault(); scroll(e.deltaY); } }, { passive: false });
      let drag = null;
      canvas.addEventListener('pointerdown', e => { drag = e.clientY; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', e => { if (drag !== null) { scroll(drag - e.clientY); drag = e.clientY; } });
      canvas.addEventListener('pointerup', () => { drag = null; });
      let prev = 0;
      const loop = now => {
        requestAnimationFrame(loop);
        const busy = this.digging || this.dirt.length || this.mood !== 'idle';
        if (now - prev < (busy ? 15 : 45)) return;
        const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
        if (still.matches && !busy) return;
        this.t += dt; this.step(dt); this.draw();
      };
      requestAnimationFrame(loop);
    }
    resize() {
      const d = Math.min(3, devicePixelRatio || 1), r = this.c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      this.w = r.width; this.h = r.height;
      this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
      this.wide = this.w >= 860; this.mid = this.wide ? (this.w - 500) / 2 : this.w / 2;
      this.d = d; this.cam = null; this.draw();
    }
    reset() { this.y = 0; this.cam = null; this.peek = null; this.canPeek = false; this.signs = []; this.dirt = []; this.mood = 'idle'; this.draw(); }
    place(km) { this.y = toY(km); this.cam = null; this.draw(); }
    sign(km, text, color) { this.signs.push({ y: toY(km), text, color, at: this.t }); }
    react(mood) { this.mood = mood; this.moodAt = this.t; }
    camGoal() { return this.y - this.h * (this.y < 40 ? 0.8 : 0.64); }

    digTo(km) {
      const from = this.y, to = toY(km);
      const ms = still.matches ? 0 : Math.min(1900, 450 + (to - from) * 3);
      this.mood = 'idle';
      if (!ms) { this.place(km); return Promise.resolve(); }
      return new Promise(done => { this.digging = { from, to, t: 0, len: ms / 1000, done }; window.RBSound.dig(ms); });
    }
    step(dt) {
      const j = this.digging;
      if (j) {
        j.t += dt;
        const p = Math.min(1, j.t / j.len);
        this.y = j.from + (j.to - j.from) * (1 - Math.pow(1 - p, 2.2));
        const fill = LAYERS[this.layer(this.y)].line;
        for (let i = 0; i < 2; i++) this.dirt.push({ x: this.path(this.y) + (Math.random() - 0.5) * 40, y: this.y + 6, vx: (Math.random() - 0.5) * 190, vy: -130 - Math.random() * 170, r: 2 + Math.random() * 4, life: 0.8, fill });
        if (p === 1) { this.digging = 0; j.done(); }
      }
      for (const b of this.dirt) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 620 * dt; b.life -= dt; }
      this.dirt = this.dirt.filter(b => b.life > 0);
      if (this.mood !== 'idle' && this.t - this.moodAt > 1.5) this.mood = 'idle';
      const goal = this.camGoal();
      this.cam = this.cam === null ? goal : this.cam + (goal - this.cam) * Math.min(1, dt * 9);
    }
    layer(y) { const i = LAYERS.findIndex(l => y <= toY(l.to)); return i < 0 ? 4 : i; }
    path(y) { const s = Math.min(1, Math.max(0, y) / 80); return this.mid + s * (Math.sin(y / 92) * Math.min(34, this.w * 0.07) + Math.sin(y / 41) * 6); }

    draw() {
      const { g, w, h, d } = this; if (!w) return;
      if (this.cam === null) this.cam = this.camGoal();
      const cam = this.peek ?? this.cam;
      g.setTransform(d, 0, 0, d, 0, 0);
      g.lineJoin = g.lineCap = 'round';
      g.translate(0, -cam);
      const top = cam - 20, bot = cam + h + 20;
      if (top < 0) this.sky(top);
      let y0 = 0;
      LAYERS.forEach((l, i) => {
        const y1 = i === 4 ? Math.max(bot, END + 600) : toY(l.to);
        if (y1 + 20 > top && y0 - 20 < bot) {
          g.fillStyle = l.fill;
          this.wave(y0, i ? 6 : 0, i); g.lineTo(w + 9, y1 + 20); g.lineTo(-9, y1 + 20); g.fill();
          g.strokeStyle = l.line; g.lineWidth = 2.5;
          for (let s = Math.max(y0 + 34, y0 + 34 + Math.floor((top - y0) / 68) * 68); s < Math.min(y1 - 14, bot); s += 68) { g.setLineDash([26, 14, 60, 22, 10, 30]); this.wave(s, 5, s); g.stroke(); }
          g.setLineDash([]);
        }
        y0 = y1;
      });
      for (const p of this.pebbles) if (p.y > top && p.y < bot) {
        const L = LAYERS[this.layer(p.y)];
        g.fillStyle = p.k > 0.5 ? L.line : 'rgba(28,18,34,.13)';
        g.beginPath(); g.ellipse(p.x * w, p.y, p.s * 1.3, p.s, p.a, 0, 7); g.fill();
      }
      if (bot > END - 80) this.core();
      this.depthMarks(top, bot);
      const gap = 52;
      for (const p of this.props) if (p.y > top - 40 && p.y < bot + 40) {
        const room = this.mid - gap - 34;
        const x = this.mid + p.side * (gap + 24 + p.off * Math.max(0, room - 24));
        if (this.signs.some(s => Math.abs(s.y - p.y) < 50 && s.side === p.side)) continue;
        g.save(); g.globalAlpha = 0.5; g.translate(x, p.y); g.rotate(p.rot); g.lineWidth = 2; g.strokeStyle = INK; PROPS[p.kind](g); g.restore();
      }
      this.grass(top);
      this.lamp();
      this.tunnel(top, bot);
      this.signs.forEach((s, i) => this.drawSign(s, i));
      for (const b of this.dirt) { g.fillStyle = b.fill; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); g.stroke(); }
      this.rabbit();
    }
    wave(y, a, k) {
      const { g, w } = this; g.beginPath(); g.moveTo(-9, y);
      for (let x = -9; x <= w + 12; x += 12) g.lineTo(x, y + Math.sin(x / 37 + k) * a + Math.sin(x / 13 + k * 2) * a * 0.3);
    }
    // The headlamp is the only light down here, so the eye always knows where to go.
    lamp() {
      if (this.y < 3) return;
      const { g } = this, x = this.path(this.y), y = this.y - 24, r = 250;
      const a = g.createRadialGradient(x, y, 20, x, y, r);
      a.addColorStop(0, 'rgba(255,214,160,.34)'); a.addColorStop(0.45, 'rgba(255,200,150,.12)'); a.addColorStop(1, 'rgba(255,200,150,0)');
      g.fillStyle = a; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    sky(top) {
      const { g, w } = this;
      g.fillStyle = '#E3ECEE'; g.fillRect(0, top, w, -top + 2);
      g.fillStyle = '#F6E6CF'; g.beginPath(); g.arc(this.wide ? this.mid + 210 : w - 58, -this.h * 0.8 + 92, 26, 0, 7); g.fill();
      const drift = still.matches ? 0 : this.t * 4;
      g.fillStyle = '#F2F7F7';
      [[0.12, 0.34, 1], [0.7, 0.47, 0.75]].forEach(([x, y, s]) => {
        const cx = (x * w + drift) % (w + 140) - 60, cy = -this.h * 0.8 * (1 - y);
        g.beginPath(); g.ellipse(cx, cy, 30 * s, 12 * s, 0, 0, 7); g.ellipse(cx + 18 * s, cy - 9 * s, 17 * s, 14 * s, 0, 0, 7); g.ellipse(cx + 38 * s, cy, 24 * s, 11 * s, 0, 0, 7); g.fill();
      });
      g.fillStyle = '#C3D3C8'; g.beginPath(); g.moveTo(-9, 2);
      for (let x = -9; x <= w + 20; x += 10) g.lineTo(x, -34 - Math.sin(x / 70 + 1) * 16 - Math.sin(x / 31) * 4);
      g.lineTo(w + 9, 2); g.fill();
    }
    grass(top) {
      if (top > 30) return;
      const { g, w } = this;
      g.fillStyle = '#86A892';
      g.beginPath(); g.moveTo(-9, 12); g.lineTo(-9, -8);
      for (let x = -9; x < w + 14; x += 9) { g.lineTo(x + 4, -13 - ((x * 7) % 5)); g.lineTo(x + 9, -6); }
      g.lineTo(w + 14, 12);
      for (let x = w + 14; x > -20; x -= 18) g.quadraticCurveTo(x - 9, 22, x - 18, 10);
      g.closePath(); g.fill();
      const spots = this.wide ? [0.1, 0.5] : [0.14, 0.86];
      spots.forEach((s, i) => {
        const x = s * w; g.strokeStyle = INK; g.lineWidth = 2; g.fillStyle = '#E8792B';
        g.beginPath(); g.moveTo(x - 8, -8); g.quadraticCurveTo(x - 8, -17, x, -17); g.quadraticCurveTo(x + 8, -17, x + 8, -8); g.fill(); g.stroke();
        g.fillStyle = '#7FA98C';
        [-0.5, 0, 0.5].forEach(a => { g.save(); g.translate(x, -16); g.rotate(a + Math.sin(this.t * 1.4 + i) * 0.05); g.beginPath(); g.ellipse(0, -10, 4, 10, 0, 0, 7); g.fill(); g.stroke(); g.restore(); });
      });
    }
    depthMarks(top, bot) {
      const { g, w } = this;
      g.font = '600 11px Onest, sans-serif'; g.textAlign = 'right'; const edge = this.wide ? 0 : w, dir = this.wide ? 1 : -1;
      g.textAlign = this.wide ? 'left' : 'right'; g.fillStyle = 'rgba(255,255,255,.6)'; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5;
      for (let km = 250; km <= 6250; km += 250) {
        const y = toY(km); if (y < top || y > bot) continue;
        const big = km % 1000 === 0;
        g.beginPath(); g.moveTo(edge, y); g.lineTo(edge + dir * (big ? 16 : 7), y); g.stroke();
        if (big) g.fillText(km.toLocaleString('en') + ' km', edge + dir * 22, y + 4);
      }
      g.textAlign = 'left';
      [['Upper mantle', 35], ['Lower mantle', 660], ['Outer core', 2890], ['Inner core', 5150]].forEach(([n, km]) => {
        const y = toY(km) + 24; if (y > top && y < bot) { g.font = '500 12px Onest, sans-serif'; g.fillText(n, this.wide ? 22 : 14, y); }
      });
    }
    core() {
      const { g, w } = this, x = this.path(END), y = END + 40;
      [[190, 'rgba(232,121,43,.16)'], [140, 'rgba(232,121,43,.28)'], [92, 'rgba(255,190,110,.55)'], [56, '#FFE3B8']].forEach(([r, c], i) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r + (still.matches ? 0 : Math.sin(this.t * 2 + i) * 3), 0, 7); g.fill(); });
    }
    tunnel(top, bot) {
      const { g } = this, R = 38, end = this.y;
      const a = Math.max(-2, top - 40), b = Math.min(end, bot + 40);
      if (end < 2) {
        g.fillStyle = INK; g.beginPath(); g.ellipse(this.mid, -3, 40, 7, 0, 0, 7); g.fill();
        return;
      }
      if (b <= a) return;
      const L = [], Rr = [];
      for (let y = a; y < b; y += 8) { const j = Math.sin(y / 11) * 2; L.push([this.path(y) - R + j, y]); Rr.push([this.path(y) + R + j, y]); }
      g.beginPath(); L.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p));
      const x = this.path(b);
      if (b === end) { g.lineTo(x - R, b); g.bezierCurveTo(x - R, b + 34, x + R, b + 34, x + R, b); } else g.lineTo(x + R, b);
      Rr.reverse().forEach(p => g.lineTo(...p));
      g.fillStyle = 'rgba(24,15,30,.5)'; g.fill();
    }
    drawSign(s, i) {
      const { g, w } = this;
      s.side = i % 2 ? 1 : -1;
      const x = this.path(s.y) + s.side * 34;
      const pop = still.matches ? 1 : Math.min(1, (this.t - s.at) / 0.25);
      g.save(); g.translate(x, s.y - 10); g.scale(pop, pop);
      g.font = '600 13px Onest, sans-serif';
      const max = this.mid - 66;
      let t = s.text; while (t.length > 3 && g.measureText(t).width > max) t = t.slice(0, -2).trimEnd() + '…';
      const tw = g.measureText(t).width + 20, X = s.side > 0 ? 0 : -tw;
      g.rotate(s.side * 0.03);
      g.fillStyle = s.color; g.beginPath(); g.roundRect(X, -13, tw, 27, 7); g.fill();
      g.fillStyle = INK; g.textAlign = 'left'; g.fillText(t, X + 10, 5);
      g.restore();
    }
    rabbit() {
      const { g, t } = this, dig = !!this.digging, under = this.y > 2;
      const x = this.path(this.y) + (dig ? Math.sin(t * 46) * 2 : 0);
      const hop = this.mood === 'happy' ? Math.abs(Math.sin((this.t - this.moodAt) * 8)) * 15 : 0;
      const breathe = still.matches ? 0 : Math.sin(t * 2.4) * 0.8;
      const y = this.y + (under ? 20 : -4) - hop;
      g.save(); g.translate(x, y); g.strokeStyle = INK; g.lineWidth = 2.2;
      const fur = '#FFFDFB', pink = '#F3C9C4', sad = this.mood === 'sad';
      const twitch = !dig && Math.sin(t * 0.9) > 0.96 ? Math.sin(t * 40) * 0.1 : 0;
      [-1, 1].forEach(s => {
        g.save(); g.translate(s * 8, -50 + breathe);
        g.rotate(s * (dig ? 0.12 + Math.sin(t * 30) * 0.06 : sad ? 1.75 : 0.2) + (s > 0 ? twitch : 0));
        g.fillStyle = fur; g.beginPath(); g.ellipse(0, -18, 7, 20, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = pink; g.beginPath(); g.ellipse(0, -18, 3, 13, 0, 0, 7); g.fill();
        g.restore();
      });
      g.fillStyle = fur;
      g.beginPath(); g.ellipse(0, -13 + breathe * 0.4, 19, 15, 0, 0, 7); g.fill(); g.stroke();
      [-1, 1].forEach(s => { g.beginPath(); g.ellipse(s * 11, 0, 9, 5, 0, 0, 7); g.fill(); g.stroke(); });
      g.beginPath(); g.ellipse(0, -35 + breathe, 20, 17, 0, 0, 7); g.fill(); g.stroke();
      // helmet
      g.fillStyle = '#E8792B'; g.beginPath(); g.moveTo(-17, -43 + breathe); g.quadraticCurveTo(-15, -59 + breathe, 0, -59 + breathe); g.quadraticCurveTo(15, -59 + breathe, 17, -43 + breathe); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = under ? '#FFF6CF' : '#FFFFFF'; g.beginPath(); g.arc(0, -50 + breathe, 4.6, 0, 7); g.fill(); g.stroke();
      // face
      const blink = !dig && Math.sin(t * 1.7) > 0.985;
      g.fillStyle = INK;
      [-1, 1].forEach(s => {
        if (blink || dig) { g.beginPath(); g.moveTo(s * 8 - 3, -34 + breathe); g.lineTo(s * 8 + 3, -34 + breathe); g.lineWidth = 2.4; g.stroke(); }
        else { g.beginPath(); g.ellipse(s * 8, -34 + breathe, 2.6, 3.4, 0, 0, 7); g.fill(); }
      });
      g.fillStyle = '#D98C86'; g.beginPath(); g.ellipse(0, -28.5 + breathe, 2.8, 2, 0, 0, 7); g.fill();
      g.lineWidth = 2; g.beginPath();
      if (sad) g.arc(0, -21 + breathe, 3.5, Math.PI * 1.15, Math.PI * 1.85); else { g.arc(-3, -26 + breathe, 3, 0.1, Math.PI * 0.95); g.moveTo(6, -26 + breathe); g.arc(3, -26 + breathe, 3, 0.1, Math.PI * 0.95); }
      g.stroke();
      // paws
      g.fillStyle = fur; g.lineWidth = 2.6;
      [-1, 1].forEach(s => {
        const p = dig ? Math.sin(t * 34 + (s > 0 ? Math.PI : 0)) * 7 : this.mood === 'happy' ? -16 : 0;
        g.beginPath(); g.ellipse(s * (this.mood === 'happy' ? 21 : dig ? 13 : 10), -12 + p, 5, 6.5, 0, 0, 7); g.fill(); g.stroke();
      });
      g.restore();
    }
  }

  const box = (g, x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.stroke(); };
  const dot = (g, x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); };
  // Things the old web left in the ground.
  const PROPS = {
    floppy(g) { box(g, -16, -16, 32, 32, 3, '#4C6FE0'); box(g, -8, -16, 15, 11, 1, '#DDE3F5'); box(g, -10, 1, 20, 15, 1, '#FFFFFF'); },
    cursor(g) { g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(-9, -17); g.lineTo(-9, 11); g.lineTo(-2, 5); g.lineTo(3, 16); g.lineTo(8, 14); g.lineTo(3, 3); g.lineTo(12, 2); g.closePath(); g.fill(); g.stroke(); },
    cassette(g) { box(g, -20, -13, 40, 26, 3, '#F4E9FF'); box(g, -14, -8, 28, 12, 3, '#8A63B8'); dot(g, -7, -2, 3.5, '#FFFFFF'); dot(g, 7, -2, 3.5, '#FFFFFF'); },
    mouse(g) { g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(2, -30, 16, -22, 12, -34); g.stroke(); g.fillStyle = '#EDE6D6'; g.beginPath(); g.ellipse(0, 0, 13, 18, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-12, -5); g.lineTo(12, -5); g.moveTo(0, -5); g.lineTo(0, -18); g.stroke(); },
    crt(g) { box(g, -19, -17, 38, 29, 4, '#E6DCC8'); box(g, -13, -12, 26, 18, 3, '#2F6E6A'); box(g, -9, 12, 18, 6, 1, '#CFC3AB'); g.strokeStyle = '#9FF0D8'; g.beginPath(); g.moveTo(-8, -6); g.lineTo(-4, -3); g.lineTo(-8, 0); g.moveTo(-1, 0); g.lineTo(5, 0); g.stroke(); },
    cd(g) { dot(g, 0, 0, 17, '#D6F0FF'); g.fillStyle = '#FFC2E4'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 15.5, -0.5, 0.4); g.fill(); g.fillStyle = '#C9FFD9'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 15.5, 2.6, 3.5); g.fill(); dot(g, 0, 0, 4.5, '#FFFFFF'); },
    hourglass(g) { g.fillStyle = '#E8FBFF'; g.beginPath(); g.moveTo(-10, -14); g.lineTo(10, -14); g.lineTo(2, 0); g.lineTo(10, 14); g.lineTo(-10, 14); g.lineTo(-2, 0); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#FFC93C'; g.beginPath(); g.moveTo(-6, 13); g.lineTo(6, 13); g.lineTo(0, 5); g.fill(); box(g, -13, -18, 26, 5, 2, '#A5673F'); box(g, -13, 13, 26, 5, 2, '#A5673F'); },
    bone(g) { g.fillStyle = '#FFF6E5'; g.beginPath(); g.moveTo(-12, -4); g.lineTo(12, -4); g.arc(16, -6, 5, 2.6, 0.9); g.arc(16, 6, 5, -0.9, -2.6); g.lineTo(-12, 4); g.arc(-16, 6, 5, -0.5, 4.0); g.arc(-16, -6, 5, 2.2, 0.4); g.closePath(); g.fill(); g.stroke(); },
    ammonite(g) { dot(g, 0, 0, 17, '#E9C9A0'); g.beginPath(); for (let a = 0; a < 14; a += 0.3) { const r = 14 - a; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); },
    folder(g) { g.fillStyle = '#FFD65C'; g.beginPath(); g.moveTo(-19, 13); g.lineTo(-19, -12); g.lineTo(-6, -12); g.lineTo(-2, -7); g.lineTo(19, -7); g.lineTo(19, 13); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(-19, -1); g.lineTo(19, -1); g.stroke(); },
    phone(g) { box(g, -10, -19, 20, 38, 5, '#7C88A8'); box(g, -6, -13, 12, 11, 1, '#B9E39A'); g.lineWidth = 1.5; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { g.fillStyle = '#FFFFFF'; g.fillRect(-6 + c * 4.6, 3 + r * 4.6, 2.8, 2.8); } },
    pad(g) { box(g, -20, -10, 40, 21, 9, '#D9D4E8'); g.fillStyle = INK; g.fillRect(-14, -2, 10, 4); g.fillRect(-11, -5, 4, 10); dot(g, 7, 2, 3, '#FF6B6B'); dot(g, 13, -3, 3, '#FF6B6B'); }
  };
  window.RBScene = Scene;
})();
