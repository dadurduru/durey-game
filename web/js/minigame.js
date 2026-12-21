// Ödül mini oyunu: "Kâğıt Uçak — Cesaret Deresi".
// Okul bahçesindeki derenin üstünde yukarı doğru uçan bir kâğıt uçak:
//   • Uçak ekranda ileri/geri gider: ileride hızlanır, geride yavaşlar.
//   • Yakıt zamanla azalır: hızlıyken daha çok yakar, ama yavaşken yol almadan yakıt bitebilir.
//     🔋 pil yakıtı doldurur (+35), ⭐ yıldız biraz doldurur (+8) ve puan verir. Yakıt biterse oyun biter.
//   • Kötü söz balonları (kırmızı) kalp atışıyla olumlu söze (yeşil) dönüşür; çarpmak can götürür.
//   • Kıyılar ve taşlar can götürür. 3 can.
// Kontroller: ←/→ (A/D) yön, ↑/↓ (W/S) ileri/geri, Boşluk kalp atar, Esc kapatır.
// Dokunmatik: parmağı sürükle = uçak parmağı izler; dokunduğun sürece kalp atar.
// Bağımlılık yok; tek <canvas>. Bölüm sonu ekranından açılır (player.js).

const PHRASES = [
  ["Sen yapamazsın", "Deneyebilirim"],
  ["Grupta yerin yok", "Bana da yer var"],
  ["Hep sen hata yaparsın", "Hata yapmak normal"],
  ["Sus, sen bilmezsin", "Fikrim önemli"],
  ["Herkes sana gülüyor", "Kendime güveniyorum"],
  ["Yine mi sen?", "Ben de buradayım"],
  ["Çok yavaşsın", "Kendi hızımdayım"],
  ["Kimse seni seçmez", "Arkadaşlarım var"],
];
const BEST_KEY = "durey.reward.best";
const SEG = 260; // dere kıvrımları arasındaki dünya mesafesi

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);

export class PaperPlaneGame {
  /** opts: { sound, selfEsteem (0-100), onClose } */
  constructor(opts = {}) {
    this.opts = opts;
    this.sound = opts.sound;
    this.root = document.createElement("div");
    this.root.id = "reward";
    this.root.innerHTML = `
      <canvas></canvas>
      <button class="btn reward-close" aria-label="Kapat">✕</button>
      <div class="reward-card panel" hidden>
        <div class="panel-title"></div>
        <div class="reward-body"></div>
        <div class="row"><button class="btn reward-again">Tekrar ✈</button><button class="btn reward-exit">Kapat</button></div>
      </div>`;
    this.canvas = this.root.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.card = this.root.querySelector(".reward-card");
    this.keys = new Set();
    this.pointer = null;
    this._raf = 0;
    this._bound = [];
  }

  open() {
    document.body.appendChild(this.root);
    document.body.dataset.reward = "1";
    this._on(window, "resize", () => this._resize());
    this._on(window, "keydown", (e) => this._key(e, true));
    this._on(window, "keyup", (e) => this._key(e, false));
    const c = this.canvas;
    this._on(c, "pointerdown", (e) => {
      c.setPointerCapture?.(e.pointerId);
      this.pointer = { x: e.offsetX, y: e.offsetY };
      if (this.mode === "ready") this._go();
    });
    this._on(c, "pointermove", (e) => this.pointer && Object.assign(this.pointer, { x: e.offsetX, y: e.offsetY }));
    this._on(c, "pointerup", () => (this.pointer = null));
    this._on(c, "pointercancel", () => (this.pointer = null));
    this.root.querySelector(".reward-close").addEventListener("click", () => this.close());
    this.root.querySelector(".reward-exit").addEventListener("click", () => this.close());
    this.root.querySelector(".reward-again").addEventListener("click", () => this.reset());
    this._resize();
    this.reset();
    this._last = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.05, (t - this._last) / 1000);
      this._last = t;
      if (this.mode === "play") this._update(dt);
      this._draw();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  close() {
    cancelAnimationFrame(this._raf);
    for (const [t, ev, fn] of this._bound) t.removeEventListener(ev, fn);
    this._bound = [];
    this.root.remove();
    delete document.body.dataset.reward;
    this.opts.onClose?.(this.score);
  }

  _on(target, ev, fn) {
    target.addEventListener(ev, fn);
    this._bound.push([target, ev, fn]);
  }

  _key(e, down) {
    const k = e.code;
    if (down && k === "Escape") return this.close();
    if (!/^(Arrow\w+|Key[WASD]|Space|Enter)$/.test(k)) return;
    e.preventDefault();
    e.stopPropagation();
    if (down) {
      this.keys.add(k);
      if (this.mode === "ready" && (k === "Space" || k === "Enter")) this._go();
    } else this.keys.delete(k);
  }

  _resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = this.W * dpr;
    this.canvas.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.baseSY = this.H * 0.8; // kameranın referans çizgisi (dünya bu çizgiye göre kayar)
    this.minSY = this.H * 0.42; // en ileri
    this.maxSY = this.H * 0.9; // en geri
    this.planeSY = clamp(this.planeSY ?? this.H * 0.72, this.minSY, this.maxSY);
    this.unit = clamp(Math.min(this.W, this.H) / 600, 0.6, 1.4); // boyut ölçeği
  }

  // ------------------------------------------------------------ durum

  reset() {
    this.card.hidden = true;
    this.mode = "ready";
    this.camY = 0; // uçağın dünya konumu (yukarı doğru artar)
    this.speed = 0;
    this.lives = 3;
    const bonus = Math.round(clamp(this.opts.selfEsteem ?? 0, 0, 100) * 0.4);
    this.bonus = bonus;
    this.energy = Math.min(100, 60 + bonus);
    this.planeSY = this.H * 0.72;
    this.score = 0;
    this.converted = 0;
    this.invuln = 0;
    this.cool = 0;
    this.objs = [];
    this.shots = [];
    this.fx = [];
    this.knots = [];
    this.nextSpawn = 400;
    this.x = this._river(0).c;
  }

  _go() {
    this.mode = "play";
    this.sound?.play("choice_select");
  }

  _end() {
    this.mode = "over";
    this.sound?.play("chapter_end");
    let best = 0;
    try {
      best = Number(localStorage.getItem(BEST_KEY) || 0);
      if (Math.floor(this.score) > best) localStorage.setItem(BEST_KEY, String(Math.floor(this.score)));
    } catch {}
    this.score = Math.floor(this.score);
    const rec = this.score > best;
    this.card.querySelector(".panel-title").textContent = rec ? "Yeni rekor! ✨" : "Uçuş bitti";
    this.card.querySelector(".reward-body").textContent =
      `Puan: ${Math.floor(this.score)}\nOlumluya çevrilen söz: ${this.converted}\nEn iyi: ${Math.max(best, this.score)}`;
    this.card.hidden = false;
  }

  // ------------------------------------------------------------ dere

  /** Dünya y'sinde derenin merkezi (c) ve yarı genişliği (hw), ekran pikseli cinsinden. */
  _river(wy) {
    const i = Math.floor(wy / SEG);
    const a = this._knot(i), b = this._knot(i + 1);
    const t = smooth((wy - i * SEG) / SEG);
    return { c: a.c + (b.c - a.c) * t, hw: a.hw + (b.hw - a.hw) * t };
  }

  _knot(i) {
    if (i < 0) i = 0;
    while (this.knots.length <= i) {
      const n = this.knots.length;
      const W = this.W;
      const narrow = clamp(n / 60, 0, 1); // uzaklaştıkça dere daralır
      const hw = n < 3 ? W * 0.3 : clamp(W * rand(0.2, 0.32) * (1 - narrow * 0.45), 70 * this.unit, W * 0.42);
      const prev = this.knots[n - 1];
      const room = W / 2 - hw - 12;
      const c = n < 3 ? W / 2 : clamp((prev?.c ?? W / 2) + rand(-W * 0.22, W * 0.22), W / 2 - room, W / 2 + room);
      this.knots.push({ c, hw });
    }
    return this.knots[i];
  }

  _sy(wy) {
    return this.baseSY - (wy - this.camY);
  }

  /** Uçağın dünya konumu (ekranda ileri/geri gidebildiği için kameradan farklı). */
  get py() {
    return this.camY + (this.baseSY - this.planeSY);
  }

  // ------------------------------------------------------------ güncelleme

  _update(dt) {
    const u = this.unit;
    const k = this.keys;
    // ileri / geri: uçağın ekrandaki yeri hızı belirler (0 = en geri, 1 = en ileri)
    const fwdSpeed = 260 * u;
    if (k.has("ArrowUp") || k.has("KeyW")) this.planeSY -= fwdSpeed * dt;
    if (k.has("ArrowDown") || k.has("KeyS")) this.planeSY += fwdSpeed * dt;
    if (this.pointer) this.planeSY += clamp(this.pointer.y - 40 * u - this.planeSY, -fwdSpeed * dt, fwdSpeed * dt);
    this.planeSY = clamp(this.planeSY, this.minSY, this.maxSY);
    const pos = 1 - (this.planeSY - this.minSY) / (this.maxSY - this.minSY);
    const lvl = 1 + this.camY / 6000;
    const target = (70 + pos * 190) * u * Math.min(lvl, 1.8);
    this.speed += (target - this.speed) * Math.min(1, dt * 3);
    this.camY += this.speed * dt;
    this.score += this.speed * dt * 0.05;

    // yön
    const steer = 330 * u;
    if (k.has("ArrowLeft") || k.has("KeyA")) this.x -= steer * dt;
    if (k.has("ArrowRight") || k.has("KeyD")) this.x += steer * dt;
    if (this.pointer) this.x += clamp(this.pointer.x - this.x, -steer * 1.4 * dt, steer * 1.4 * dt);
    this.x = clamp(this.x, 0, this.W);

    // cesaret
    // yakıt: saniyede 3.2 (geride) … 6.5 (ileride). Geride yol başına yakıt daha pahalı.
    this.energy -= dt * (3.2 + pos * 3.3);
    if (this.energy <= 0) {
      this.energy = 0;
      return this._end();
    }

    // atış
    this.cool -= dt;
    if ((k.has("Space") || this.pointer) && this.cool <= 0) {
      this.cool = 0.24;
      this.shots.push({ x: this.x, wy: this.py + 18 * u });
      this.sound?.play("click");
    }
    for (const s of this.shots) s.wy += 520 * u * dt;
    this.shots = this.shots.filter((s) => this._sy(s.wy) > -20 && !s.dead);

    // nesne üretimi
    while (this.nextSpawn < this.camY + this.H) {
      this._spawn(this.nextSpawn);
      this.nextSpawn += rand(110, 190) * u / Math.min(lvl, 1.6);
    }

    // nesneler
    for (const o of this.objs) {
      if (o.type === "bubble" && !o.good) {
        o.x += o.vx * dt;
        const r = this._river(o.wy);
        if (o.x - o.w / 2 < r.c - r.hw || o.x + o.w / 2 > r.c + r.hw) o.vx *= -1;
      }
      if (o.good) o.wy += 60 * dt; // olumlu söz yukarı süzülür
      for (const s of this.shots) {
        if (s.dead || o.type === "star" || o.type === "fuel" || o.good) continue;
        if (this._hit(o, s.x, s.wy, 6 * u)) {
          s.dead = true;
          if (o.type === "bubble") {
            o.good = true;
            o.text = o.pair[1];
            o.w = this._textW(o.text) + 26 * u;
            this.score += 50;
            this.converted++;
            this._burst(o.x, o.wy, "#6bc785");
            this.sound?.play("stat_up");
          }
        }
      }
      if (!o.dead && !o.good && this._hit(o, this.x, this.py, 12 * u)) {
        if (o.type === "star") {
          o.dead = true;
          this.energy = Math.min(100, this.energy + 8);
          this.score += 10;
          this._burst(o.x, o.wy, "#fbcc73");
          this.sound?.play("choice_hover");
        } else if (o.type === "fuel") {
          o.dead = true;
          this.energy = Math.min(100, this.energy + 35);
          this.score += 5;
          this._burst(o.x, o.wy, "#6bc785");
          this.sound?.play("stat_up");
        } else this._crash();
      }
    }
    this.objs = this.objs.filter((o) => !o.dead && this._sy(o.wy) < this.H + 80);

    // kıyı
    const r = this._river(this.py);
    if (Math.abs(this.x - r.c) > r.hw - 8 * u) this._crash();

    this.invuln = Math.max(0, this.invuln - dt);
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < 0.6);
  }

  _spawn(wy) {
    const u = this.unit;
    const r = this._river(wy);
    const x = r.c + rand(-r.hw * 0.7, r.hw * 0.7);
    const roll = Math.random();
    if (roll < 0.42) {
      const pair = PHRASES[Math.floor(Math.random() * PHRASES.length)];
      this.objs.push({ type: "bubble", x, wy, pair, text: pair[0], w: this._textW(pair[0]) + 26 * u, h: 34 * u, vx: rand(-40, 40) * u, good: false });
    } else if (roll < 0.6) {
      this.objs.push({ type: "star", x, wy, rad: 14 * u, spin: rand(0, 6) });
    } else if (roll < 0.76) {
      this.objs.push({ type: "fuel", x, wy, rad: 16 * u });
    } else {
      this.objs.push({ type: "rock", x, wy, rad: rand(13, 22) * u });
    }
  }

  _hit(o, x, wy, pad) {
    if (o.type === "bubble") return Math.abs(x - o.x) < o.w / 2 + pad && Math.abs(wy - o.wy) < o.h / 2 + pad;
    return Math.hypot(x - o.x, wy - o.wy) < o.rad + pad;
  }

  _crash() {
    if (this.invuln > 0) return;
    this.lives--;
    this.sound?.play("stat_down");
    this._burst(this.x, this.py, "#eb7361");
    if (this.lives <= 0) return this._end();
    this.invuln = 1.8;
    this.x = this._river(this.py).c;
    // uçağın hemen önündeki engelleri temizle ki üst üste can gitmesin
    this.objs = this.objs.filter((o) => o.type === "star" || o.type === "fuel" || o.good || o.wy - this.py > 140 * this.unit || o.wy < this.py - 40);
  }

  _burst(x, wy, color) {
    this.fx.push({ x, wy, color, t: 0 });
  }

  _textW(t) {
    this.ctx.font = this._font();
    return this.ctx.measureText(t).width;
  }

  _font(w = 600) {
    return `${w} ${Math.round(15 * this.unit)}px "Segoe UI", system-ui, sans-serif`;
  }

  // ------------------------------------------------------------ çizim

  _draw() {
    const { ctx, W, H, unit: u } = this;
    // çimen
    ctx.fillStyle = "#7cbf63";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#6aad55";
    for (let wy = Math.floor((this.camY - this.H) / 46) * 46; wy < this.camY + this.H; wy += 46) {
      const sy = this._sy(wy);
      for (let i = 0; i < 6; i++) {
        const seed = (Math.round(wy / 46) * 7 + i) >>> 0;
        const px = (((seed * 9301 + 49297) % 233280) / 233280) * W;
        ctx.fillRect(px, sy, 3 * u, 8 * u);
      }
    }
    // dere
    const step = 10;
    const L = [], R = [];
    for (let sy = -step; sy <= H + step; sy += step) {
      const r = this._river(this.camY + (this.baseSY - sy));
      L.push([r.c - r.hw, sy]);
      R.push([r.c + r.hw, sy]);
    }
    const poly = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const bank = 9 * u;
    poly([...L.map(([x, y]) => [x - bank, y]), ...R.slice().reverse().map(([x, y]) => [x + bank, y])], "#c9a874");
    poly([...L, ...R.slice().reverse()], "#4fa3d9");
    // dalgacıklar
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2 * u;
    for (let wy = Math.floor((this.camY - 100) / 70) * 70; wy < this.camY + H; wy += 70) {
      const r = this._river(wy);
      const sy = this._sy(wy);
      const off = ((wy * 37) % 100) / 100 - 0.5;
      ctx.beginPath();
      ctx.moveTo(r.c + off * r.hw - 12 * u, sy);
      ctx.quadraticCurveTo(r.c + off * r.hw, sy - 5 * u, r.c + off * r.hw + 12 * u, sy);
      ctx.stroke();
    }

    for (const o of this.objs) this._drawObj(o);

    // kalpler
    ctx.fillStyle = "#ff7aa8";
    ctx.font = `${Math.round(18 * u)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const s of this.shots) ctx.fillText("♥", s.x, this._sy(s.wy));

    for (const f of this.fx) {
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = 1 - f.t / 0.6;
      ctx.lineWidth = 3 * u;
      ctx.beginPath();
      ctx.arc(f.x, this._sy(f.wy), (10 + f.t * 80) * u, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (!(this.invuln > 0 && Math.floor(this.invuln * 10) % 2)) this._drawPlane();
    this._drawHud();
  }

  _drawObj(o) {
    const { ctx, unit: u } = this;
    const sy = this._sy(o.wy);
    if (o.type === "rock") {
      ctx.fillStyle = "#7d8691";
      ctx.beginPath();
      ctx.ellipse(o.x, sy, o.rad * 1.15, o.rad, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9aa3ad";
      ctx.beginPath();
      ctx.ellipse(o.x - o.rad * 0.3, sy - o.rad * 0.3, o.rad * 0.45, o.rad * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.type === "fuel") {
      this._battery(o.x, sy, o.rad);
    } else if (o.type === "star") {
      o.spin += 0.03;
      this._star(o.x, sy, o.rad, o.spin);
    } else {
      const x = o.x - o.w / 2, y = sy - o.h / 2;
      ctx.fillStyle = o.good ? "#e9f8ec" : "#fff";
      ctx.strokeStyle = o.good ? "#3e9e5a" : "#d8513f";
      ctx.lineWidth = 2.5 * u;
      ctx.beginPath();
      ctx.roundRect(x, y, o.w, o.h, o.h / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = o.good ? "#2f7d46" : "#b23a2b";
      ctx.font = this._font();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(o.text, o.x, sy + 1);
    }
  }

  /** 🔋 yakıt pili */
  _battery(x, y, r) {
    const ctx = this.ctx;
    const w = r * 1.1, h = r * 1.9;
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.beginPath();
    ctx.ellipse(x + 4, y + h / 2 + 3, w * 0.7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2f3a4f";
    ctx.fillRect(x - w * 0.25, y - h / 2 - r * 0.25, w * 0.5, r * 0.3);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#2f3a4f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5bc06f";
    ctx.fillRect(x - w / 2 + 3, y - h / 2 + h * 0.35, w - 6, h * 0.65 - 3);
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${Math.round(r * 0.9)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⚡", x, y + h * 0.15);
  }

  _star(x, y, r, a) {
    const ctx = this.ctx;
    ctx.fillStyle = "#ffd24d";
    ctx.strokeStyle = "#c99a1c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const an = a + (i * Math.PI) / 5 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  _drawPlane() {
    const { ctx, unit: u } = this;
    const x = this.x, y = this.planeSY;
    const s = 22 * u;
    // gölge
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(x + 8 * u, y + s * 0.9, s * 0.8, s * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    // kanatlar
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#8a93a6";
    ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.95, y + s * 0.7);
    ctx.lineTo(x, y + s * 0.35);
    ctx.lineTo(x - s * 0.95, y + s * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // orta kat izi
    ctx.fillStyle = "#dfe5f0";
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.18, y + s * 0.55);
    ctx.lineTo(x, y + s * 0.35);
    ctx.lineTo(x - s * 0.18, y + s * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  _drawHud() {
    const { ctx, W, H, unit: u } = this;
    const pad = 16;
    ctx.textBaseline = "top";
    // cesaret çubuğu
    const bw = Math.min(260, W * 0.42), bh = 12;
    ctx.fillStyle = "rgba(20,25,41,0.75)";
    ctx.beginPath();
    ctx.roundRect(pad, pad, bw + 24, 58, 12);
    ctx.fill();
    ctx.fillStyle = "#f4f5fb";
    ctx.font = `600 14px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(this.energy < 25 && this.mode === "play" ? "Yakıt azaldı! 🔋" : "Yakıt", pad + 12, pad + 8);
    ctx.textAlign = "right";
    ctx.fillText("♥".repeat(this.lives) + "♡".repeat(Math.max(0, 3 - this.lives)), pad + 12 + bw, pad + 8);
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.fillRect(pad + 12, pad + 34, bw, bh);
    ctx.fillStyle = this.energy < 25 ? "#eb7361" : "#fbcc73";
    ctx.fillRect(pad + 12, pad + 34, (bw * this.energy) / 100, bh);
    // puan
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(22 * u)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "rgba(20,25,41,0.6)";
    ctx.lineWidth = 4;
    const sc = String(Math.floor(this.score));
    ctx.strokeText(sc, W / 2, pad + 6);
    ctx.fillText(sc, W / 2, pad + 6);

    if (this.mode === "ready") {
      ctx.fillStyle = "rgba(20,25,41,0.82)";
      const cw = Math.min(460, W - 32), ch = 210;
      const cx = (W - cw) / 2, cy = H * 0.3;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, 16);
      ctx.fill();
      ctx.fillStyle = "#fbcc73";
      ctx.font = `700 22px "Segoe UI", system-ui, sans-serif`;
      ctx.fillText("✈ Kâğıt Uçak: Cesaret Deresi", W / 2, cy + 18);
      ctx.fillStyle = "#f4f5fb";
      ctx.font = `15px "Segoe UI", system-ui, sans-serif`;
      const lines = [
        "Kötü sözlere ♥ at, olumlu söze dönüşsün.",
        "🔋 pil yakıt doldurur. İleri git hızlan, geri çekil yavaşla.",
        "←/→ yön · ↑/↓ ileri/geri · Boşluk kalp  (dokunmatik: sürükle)",
        this.bonus ? `Özsaygın uçağına +${this.bonus} yakıt verdi.` : "",
        "Başlamak için dokun ya da Boşluk'a bas",
      ];
      lines.forEach((l, i) => {
        if (i === 4) ctx.fillStyle = "#fbcc73";
        ctx.fillText(l, W / 2, cy + 60 + i * 28);
      });
    }
  }
}
