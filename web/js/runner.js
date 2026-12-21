// Ödül mini oyunu: "Koridor Koşusu".
// Arkadan görünümlü, 3 şeritli sonsuz koşu; okul koridorunda zil çalmadan sınıfa yetiş.
//   • Yerdeki çanta     → zıpla (↑ / Boşluk / yukarı kaydır)
//   • Kötü söz pankartı → eğil, altından kay (↓ / aşağı kaydır)
//   • Dolap yığını      → şerit değiştir (← → / yana kaydır)
//   • ⭐ yıldız puan verir, ♥ can verir. 3 can.
//   • Özsaygı puanı başta "cesaret kalkanı" süresi verir (kalkan açıkken çarpmak can götürmez).
// Tek <canvas>, bağımlılık yok. API PaperPlaneGame ile aynı: new RunnerGame({sound, selfEsteem, onClose}).open()

const BAD_WORDS = ["Yapamazsın", "Ezik", "Sus!", "Kimse seni seçmez", "Yine mi sen?", "Çok yavaşsın", "Herkes gülüyor"];
const BEST_KEY = "durey.runner.best";
const LANE = 1.3; // şerit genişliği (dünya birimi)
const WALL = 2.3; // koridor yarı genişliği
const CEIL = 2.8; // tavan yüksekliği
const CAM_H = 1.8; // kamera yüksekliği
const CAM_Z = 3; // kamera oyuncunun ne kadar arkasında
const FAR = 42; // görüş mesafesi

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class RunnerGame {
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
        <div class="row"><button class="btn reward-again">Tekrar 🏃</button><button class="btn reward-exit">Kapat</button></div>
      </div>`;
    this.canvas = this.root.querySelector("canvas");
    this.ctx = this.canvas.getContext("2d");
    this.card = this.root.querySelector(".reward-card");
    this._bound = [];
    this._raf = 0;
  }

  open() {
    document.body.appendChild(this.root);
    document.body.dataset.reward = "1";
    this._on(window, "resize", () => this._resize());
    this._on(window, "keydown", (e) => this._key(e));
    const c = this.canvas;
    this._on(c, "pointerdown", (e) => {
      this.touch = { x: e.clientX, y: e.clientY, used: false };
      if (this.mode === "ready") this._go();
    });
    this._on(c, "pointermove", (e) => this._swipe(e, false));
    this._on(c, "pointerup", (e) => this._swipe(e, true));
    this._on(c, "pointercancel", () => (this.touch = null));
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

  // ------------------------------------------------------------ giriş

  _key(e) {
    const k = e.code;
    if (k === "Escape") return this.close();
    const map = { ArrowLeft: "L", KeyA: "L", ArrowRight: "R", KeyD: "R", ArrowUp: "J", KeyW: "J", Space: "J", ArrowDown: "S", KeyS: "S", Enter: "J" };
    const a = map[k];
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (this.mode === "ready") return this._go();
    this._act(a);
  }

  _swipe(e, end) {
    const t = this.touch;
    if (!t || t.used) return end && (this.touch = null);
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    const min = 28;
    let a = null;
    if (Math.abs(dx) > min && Math.abs(dx) > Math.abs(dy)) a = dx < 0 ? "L" : "R";
    else if (Math.abs(dy) > min) a = dy < 0 ? "J" : "S";
    else if (end && this.mode === "play") a = "J"; // kısa dokunuş = zıpla
    if (a) {
      t.used = true;
      if (this.mode === "play") this._act(a);
    }
    if (end) this.touch = null;
  }

  _act(a) {
    if (this.mode !== "play") return;
    if (a === "L") this.lane = Math.max(-1, this.lane - 1);
    if (a === "R") this.lane = Math.min(1, this.lane + 1);
    if (a === "J" && this.jumpY <= 0.001) {
      this.vy = 6.2;
      this.slide = 0;
      this.sound?.play("choice_hover");
    }
    if (a === "S") {
      this.slide = 0.7;
      if (this.jumpY > 0) this.vy = -10; // havadaysa hızla in
    }
  }

  _resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = this.W * dpr;
    this.canvas.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.f = Math.min(this.H * 0.75, this.W * 0.75);
    const feet = this.H > this.W ? 0.86 : 0.8; // dik ekranda koridor daha aşağıda
    this.hy = this.H * feet - (CAM_H * this.f) / CAM_Z; // ufuk çizgisi: oyuncunun ayakları ekranın %80'inde
  }

  // ------------------------------------------------------------ durum

  reset() {
    this.card.hidden = true;
    this.mode = "ready";
    this.dist = 0;
    this.speed = 9;
    this.lane = 0;
    this.px = 0;
    this.jumpY = 0;
    this.vy = 0;
    this.slide = 0;
    this.lives = 3;
    this.stars = 0;
    this.score = 0;
    this.invuln = 0;
    this.shieldMax = Math.round(clamp(this.opts.selfEsteem ?? 0, 0, 100) / 10);
    this.shield = this.shieldMax;
    this.objs = [];
    this.fx = [];
    this.nextRow = 18;
    this.t = 0;
  }

  _go() {
    this.mode = "play";
    this.sound?.play("bell");
  }

  _end() {
    this.mode = "over";
    this.sound?.play("chapter_end");
    this.score = Math.floor(this.score);
    let best = 0;
    try {
      best = Number(localStorage.getItem(BEST_KEY) || 0);
      if (this.score > best) localStorage.setItem(BEST_KEY, String(this.score));
    } catch {}
    this.card.querySelector(".panel-title").textContent = this.score > best ? "Yeni rekor! ✨" : "Koşu bitti";
    this.card.querySelector(".reward-body").textContent =
      `Puan: ${this.score}\nMesafe: ${Math.floor(this.dist)} m\nYıldız: ${this.stars}\nEn iyi: ${Math.max(best, this.score)}`;
    this.card.hidden = false;
  }

  // ------------------------------------------------------------ güncelleme

  _update(dt) {
    this.t += dt;
    this.speed = Math.min(21, this.speed + dt * 0.18);
    const step = this.speed * dt;
    this.dist += step;
    this.score += step;

    // şerit geçişi + zıplama + kayma
    this.px += (this.lane * LANE - this.px) * Math.min(1, dt * 14);
    if (this.jumpY > 0 || this.vy > 0) {
      this.vy -= 18 * dt;
      this.jumpY = Math.max(0, this.jumpY + this.vy * dt);
      if (this.jumpY === 0) this.vy = 0;
    }
    this.slide = Math.max(0, this.slide - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.shield = Math.max(0, this.shield - dt);

    // yeni sıra
    while (this.nextRow < this.dist + FAR) {
      this._spawnRow(this.nextRow);
      this.nextRow += rand(9, 14) * (0.8 + this.speed / 40);
    }

    const myLane = Math.round(this.px / LANE);
    for (const o of this.objs) {
      const z = o.z - this.dist;
      if (o.done || z > 0.45 || z < -0.45 || o.lane !== myLane) continue;
      o.done = true;
      if (o.type === "star") {
        this.stars++;
        this.score += 10;
        this._burst(o, "#ffd24d");
        this.sound?.play("click");
      } else if (o.type === "heart") {
        this.lives = Math.min(3, this.lives + 1);
        this._burst(o, "#ff7aa8");
        this.sound?.play("stat_up");
      } else {
        const ok = (o.type === "bag" && this.jumpY > 0.55) || (o.type === "banner" && this.slide > 0 && this.jumpY < 0.3);
        if (!ok) this._crash(o);
      }
    }
    this.objs = this.objs.filter((o) => o.z - this.dist > -CAM_Z + 0.6 && !(o.done && (o.type === "star" || o.type === "heart")));
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < 0.5);
  }

  _spawnRow(z) {
    const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
    const n = Math.random() < 0.35 + Math.min(0.35, this.dist / 1500) ? 2 : 1; // en az bir şerit hep açık
    for (let i = 0; i < 3; i++) {
      const lane = lanes[i];
      if (i < n) {
        const r = Math.random();
        const type = r < 0.38 ? "bag" : r < 0.72 ? "banner" : "lockers";
        this.objs.push({ type, lane, z, text: type === "banner" ? pick(BAD_WORDS) : "" });
      } else if (Math.random() < 0.5) {
        // açık şeritte yıldız dizisi
        const type = Math.random() < 0.04 && this.lives < 3 ? "heart" : "star";
        const count = type === "heart" ? 1 : 3;
        for (let k = 0; k < count; k++) this.objs.push({ type, lane, z: z + k * 1.6 - 1.6 });
      }
    }
  }

  _crash(o) {
    if (this.invuln > 0) return;
    if (this.shield > 0) {
      this._burst(o, "#8fd3ff");
      this.sound?.play("choice_select");
      return;
    }
    this.lives--;
    this.invuln = 1.2;
    this.speed = Math.max(9, this.speed * 0.85);
    this._burst(o, "#eb7361");
    this.sound?.play("stat_down");
    if (this.lives <= 0) this._end();
  }

  _burst(o, color) {
    this.fx.push({ x: o.lane * LANE, y: 0.8, z: o.z, color, t: 0 });
  }

  // ------------------------------------------------------------ çizim

  /** Dünya noktası (x, y yükseklik, z mutlak mesafe) → ekran. */
  _p(x, y, z) {
    const d = Math.max(0.3, z - this.dist + CAM_Z);
    const s = this.f / d;
    return { x: this.W / 2 + (x - this.px * 0.35) * s, y: this.hy + (CAM_H - y) * s, s };
  }

  _quad(a, b, c, d, fill) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  _draw() {
    const { ctx, W, H } = this;
    const near = this.dist - CAM_Z + 0.35, far = this.dist + FAR;
    // uzak duvar (koridorun sonu, ışıklı kapı)
    ctx.fillStyle = "#2a3150";
    ctx.fillRect(0, 0, W, H);
    const P = (x, y, z) => this._p(x, y, z);
    // tavan, zemin, duvarlar
    this._quad(P(-WALL, CEIL, near), P(WALL, CEIL, near), P(WALL, CEIL, far), P(-WALL, CEIL, far), "#e8e2d4");
    this._quad(P(-WALL, 0, near), P(WALL, 0, near), P(WALL, 0, far), P(-WALL, 0, far), "#c7b99b");
    this._quad(P(-WALL, 0, near), P(-WALL, CEIL, near), P(-WALL, CEIL, far), P(-WALL, 0, far), "#9fc3d6");
    this._quad(P(WALL, 0, near), P(WALL, CEIL, near), P(WALL, CEIL, far), P(WALL, 0, far), "#9fc3d6");
    // koridor sonu
    const e1 = P(-WALL, CEIL, far), e2 = P(WALL, 0, far);
    ctx.fillStyle = "#fff6d8";
    ctx.fillRect(e1.x, e1.y, e2.x - e1.x, e2.y - e1.y);

    // zemin karoları, dolaplar, tavan lambaları (uzaktan yakına)
    const z0 = Math.floor(near / 2) * 2;
    for (let z = Math.ceil(far / 2) * 2; z >= z0; z -= 2) {
      const za = Math.max(z, near), zb = Math.min(z + 2, far);
      if (zb <= za) continue;
      const dark = (z / 2) % 2 === 0;
      if (dark) this._quad(P(-WALL, 0, za), P(WALL, 0, za), P(WALL, 0, zb), P(-WALL, 0, zb), "rgba(120,100,70,0.12)");
      // dolaplar: iki duvarda 1.8 m yüksekliğinde, z boyunca 1 m genişlikte kapılar
      for (const side of [-1, 1]) {
        const x = side * WALL;
        for (let k = 0; k < 2; k++) {
          const a = Math.max(z + k, near), b = Math.min(z + k + 0.94, far);
          if (b <= a) continue;
          const col = (Math.round(z + k) % 3 === 0) ? "#d4685a" : "#4f86c6";
          this._quad(P(x, 0.1, a), P(x, 1.9, a), P(x, 1.9, b), P(x, 0.1, b), col);
          const h1 = P(x, 1.0, (a + b) / 2);
          ctx.fillStyle = "rgba(255,255,255,0.7)";
          ctx.fillRect(h1.x - h1.s * 0.03, h1.y - h1.s * 0.08, Math.max(1, h1.s * 0.06), h1.s * 0.16);
        }
      }
      if (z % 4 === 0 && z + 1 > near) {
        const a = P(-0.5, CEIL - 0.01, z + 0.6), b = P(0.5, CEIL - 0.01, z + 1.4);
        ctx.fillStyle = "#fffbe8";
        ctx.fillRect(a.x, a.y, b.x - a.x, Math.max(1, b.y - a.y) || 2);
      }
    }
    // şerit çizgileri
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    for (const x of [-LANE / 2, LANE / 2]) {
      const a = P(x, 0.001, near), b = P(x, 0.001, far);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // nesneler + oyuncu (derinlik sırasıyla)
    const items = this.objs.filter((o) => !o.done || (o.type !== "star" && o.type !== "heart")).map((o) => ({ z: o.z, o }));
    items.push({ z: this.dist, player: true });
    items.sort((a, b) => b.z - a.z);
    for (const it of items) (it.player ? this._drawPlayer() : this._drawObj(it.o));

    for (const f of this.fx) {
      const p = P(f.x, f.y, f.z);
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = 1 - f.t / 0.5;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.s * (0.2 + f.t * 1.4), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (this.shield > 0 && this.mode === "play") {
      ctx.fillStyle = "rgba(143,211,255,0.12)";
      ctx.fillRect(0, 0, W, H);
    }
    this._drawHud();
  }

  _box(x, z, w, h, d, y0, front, top, side) {
    const P = (a, b, c) => this._p(a, b, c);
    const l = x - w / 2, r = x + w / 2, zf = z - d / 2, zb = z + d / 2;
    // görünen yan yüz
    const sx = x < this.px * 0.35 ? r : l;
    this._quad(P(sx, y0, zf), P(sx, y0 + h, zf), P(sx, y0 + h, zb), P(sx, y0, zb), side);
    this._quad(P(l, y0 + h, zf), P(r, y0 + h, zf), P(r, y0 + h, zb), P(l, y0 + h, zb), top);
    this._quad(P(l, y0, zf), P(r, y0, zf), P(r, y0 + h, zf), P(l, y0 + h, zf), front);
  }

  _drawObj(o) {
    const ctx = this.ctx;
    const x = o.lane * LANE;
    if (o.z - this.dist > FAR || o.z - this.dist < -CAM_Z + 0.4) return;
    if (o.type === "bag") {
      this._box(x, o.z, 0.8, 0.5, 0.45, 0, "#7a4fb3", "#9a72cf", "#5e3a8f");
      const p = this._p(x, 0.32, o.z - 0.23);
      ctx.fillStyle = "#ffd24d";
      ctx.fillRect(p.x - p.s * 0.18, p.y - p.s * 0.06, p.s * 0.36, p.s * 0.12);
    } else if (o.type === "lockers") {
      this._box(x, o.z, 1.05, 2.0, 0.6, 0, "#6d7b8a", "#8d9aa8", "#55606c");
      const p = this._p(x, 1.6, o.z - 0.3);
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      for (const dx of [-0.25, 0.25]) ctx.fillRect(p.x + dx * p.s - p.s * 0.08, p.y, p.s * 0.16, p.s * 0.04);
    } else if (o.type === "banner") {
      // iki direk + kumaş: altından kaymak gerek
      const a = this._p(x - 0.62, 1.95, o.z), b = this._p(x + 0.62, 1.05, o.z), g = this._p(x, 0, o.z);
      ctx.fillStyle = "#555";
      ctx.fillRect(a.x - a.s * 0.03, a.y, a.s * 0.05, g.y - a.y);
      ctx.fillRect(b.x - a.s * 0.02, a.y, a.s * 0.05, g.y - a.y);
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#d8513f";
      ctx.lineWidth = Math.max(1, a.s * 0.04);
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      const fs = Math.max(6, Math.min(a.s * 0.26, ((b.x - a.x) * 1.6) / Math.max(4, o.text.length)));
      ctx.fillStyle = "#b23a2b";
      ctx.font = `700 ${fs}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(o.text, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else {
      const bob = Math.sin(this.t * 5 + o.z) * 0.08;
      const p = this._p(x, 0.8 + bob, o.z);
      if (o.type === "heart") {
        ctx.fillStyle = "#ff5c8a";
        ctx.font = `${p.s * 0.6}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("♥", p.x, p.y);
      } else this._star(p.x, p.y, p.s * 0.2, this.t * 2 + o.z);
    }
  }

  _star(x, y, r, a) {
    const ctx = this.ctx;
    ctx.fillStyle = "#ffd24d";
    ctx.strokeStyle = "#c99a1c";
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const an = (i * Math.PI) / 5 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(an) * rr * (0.6 + 0.4 * Math.abs(Math.cos(a))), y + Math.sin(an) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  _drawPlayer() {
    if (this.invuln > 0 && Math.floor(this.invuln * 12) % 2) return;
    const ctx = this.ctx;
    const g = this._p(this.px, 0, this.dist);
    const s = g.s; // 1 m = s piksel
    const y = g.y - this.jumpY * s;
    const sliding = this.slide > 0 && this.jumpY < 0.3;
    // gölge
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, s * 0.32 / (1 + this.jumpY), s * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    const H = sliding ? 0.75 : 1.5;
    const legH = sliding ? 0.15 : 0.6;
    const ph = this.mode === "play" ? Math.sin(this.t * this.speed * 1.3) : 0;
    // bacaklar
    ctx.fillStyle = "#2d3550";
    if (!sliding) {
      for (const k of [-1, 1]) {
        const lift = this.jumpY > 0 ? 0.15 : Math.max(0, ph * k) * 0.22;
        ctx.fillRect(g.x + k * s * 0.09 - s * 0.07, y - legH * s, s * 0.14, (legH - lift) * s);
        ctx.fillStyle = "#f2f2f2";
        ctx.fillRect(g.x + k * s * 0.09 - s * 0.08, y - lift * s - s * 0.07, s * 0.16, s * 0.07);
        ctx.fillStyle = "#2d3550";
      }
    } else {
      ctx.fillRect(g.x - s * 0.3, y - s * 0.15, s * 0.6, s * 0.15);
    }
    // gövde (kapüşonlu)
    const top = y - H * s;
    const bodyH = (H - legH - 0.28) * s;
    ctx.fillStyle = "#3d7fd9";
    ctx.beginPath();
    ctx.roundRect(g.x - s * 0.22, top + s * 0.26, s * 0.44, bodyH + s * 0.04, s * 0.08);
    ctx.fill();
    // kollar
    ctx.strokeStyle = "#3d7fd9";
    ctx.lineWidth = s * 0.1;
    ctx.lineCap = "round";
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(g.x + k * s * 0.22, top + s * 0.34);
      ctx.lineTo(g.x + k * s * 0.3, top + s * 0.34 + bodyH * 0.7 - (this.jumpY > 0 ? bodyH : ph * k * s * 0.12));
      ctx.stroke();
    }
    // sırt çantası
    ctx.fillStyle = "#f0a640";
    ctx.beginPath();
    ctx.roundRect(g.x - s * 0.15, top + s * 0.33, s * 0.3, bodyH * 0.7, s * 0.06);
    ctx.fill();
    // baş (arkadan: saç)
    ctx.fillStyle = "#3a2a20";
    ctx.beginPath();
    ctx.arc(g.x, top + s * 0.14, s * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawHud() {
    const { ctx, W, H } = this;
    const pad = 16;
    const bw = Math.min(240, W * 0.42);
    ctx.fillStyle = "rgba(20,25,41,0.78)";
    ctx.beginPath();
    ctx.roundRect(pad, pad, bw + 24, this.shieldMax ? 64 : 40, 12);
    ctx.fill();
    ctx.font = `600 14px "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = "#f4f5fb";
    ctx.fillText(`⭐ ${this.stars}   ${Math.floor(this.dist)} m`, pad + 12, pad + 12);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ff7aa8";
    ctx.fillText("♥".repeat(this.lives) + "♡".repeat(Math.max(0, 3 - this.lives)), pad + 12 + bw, pad + 12);
    if (this.shieldMax) {
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fillRect(pad + 12, pad + 40, bw, 10);
      ctx.fillStyle = "#8fd3ff";
      ctx.fillRect(pad + 12, pad + 40, (bw * this.shield) / this.shieldMax, 10);
    }
    ctx.textAlign = "center";
    ctx.font = `700 24px "Segoe UI", system-ui, sans-serif`;
    ctx.strokeStyle = "rgba(20,25,41,0.6)";
    ctx.lineWidth = 4;
    ctx.fillStyle = "#fff";
    const sc = String(Math.floor(this.score));
    const sy = W < 640 ? pad + (this.shieldMax ? 76 : 52) : pad + 6; // dar ekranda paneli ezmesin
    ctx.strokeText(sc, W / 2, sy);
    ctx.fillText(sc, W / 2, sy);

    if (this.mode === "ready") {
      const cw = Math.min(480, W - 32), ch = 214;
      const cx = (W - cw) / 2, cy = Math.max(W < 640 ? 110 : 70, H * 0.22);
      ctx.fillStyle = "rgba(20,25,41,0.86)";
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, 16);
      ctx.fill();
      ctx.fillStyle = "#fbcc73";
      ctx.font = `700 22px "Segoe UI", system-ui, sans-serif`;
      ctx.fillText("🏃 Koridor Koşusu", W / 2, cy + 18);
      ctx.font = `15px "Segoe UI", system-ui, sans-serif`;
      const lines = [
        "Zil çalmadan sınıfa yetiş! ⭐ topla.",
        "Çanta → zıpla (↑)  ·  Pankart → eğil (↓)  ·  Dolap → kaç (← →)",
        "Dokunmatik: yukarı/aşağı/yana kaydır",
        this.shieldMax ? `Özsaygın sana ${this.shieldMax} sn cesaret kalkanı verdi.` : "",
        "Başlamak için dokun ya da Boşluk'a bas",
      ];
      lines.forEach((l, i) => {
        ctx.fillStyle = i === 4 ? "#fbcc73" : "#f4f5fb";
        ctx.fillText(l, W / 2, cy + 60 + i * 28, cw - 24);
      });
    }
  }
}
