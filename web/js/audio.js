// Ses: kısa efektler (Web Audio, düşük gecikme) + döngüde ortam sesi.
// Efekt ID'leri ve dosyaları: data/catalog/catalog.json > sfx, ortam sesleri > audio.
// Tarayıcılar ilk kullanıcı etkileşiminden önce sesi engeller; ilk tıklamada ses açılır.
import { resPath } from "./chapter_db.js";

const ROOT = new URL("../../", import.meta.url).href;
const url = (res) => (/^(https?:|\/|blob:|data:)/.test(res) ? res : ROOT + resPath(res));
const KEY = "durey.muted";

export class Sound {
  constructor(catalog) {
    this.catalog = catalog;
    this.sfx = catalog.sfx || {};
    this.ambients = catalog.audio || {};
    this.buffers = new Map();
    this.ctx = null;
    this.ambient = null;
    this.pendingAmbient = null;
    try {
      this.muted = localStorage.getItem(KEY) === "1";
    } catch {
      this.muted = false;
    }
    const unlock = () => this._unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
  }

  _unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.master.connect(this.ctx.destination);
      for (const id of Object.keys(this.sfx)) this._load(id);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    if (this.pendingAmbient) this.playAmbient(this.pendingAmbient);
    if (this.pendingSfx) {
      this.play(this.pendingSfx);
      this.pendingSfx = null;
    }
  }

  _load(id) {
    const s = this.sfx[id];
    if (!s || this.buffers.has(id)) return this.buffers.get(id);
    const p = fetch(url(s.path))
      .then((r) => r.arrayBuffer())
      .then((b) => this.ctx.decodeAudioData(b))
      .catch((e) => {
        console.warn(`Ses yüklenemedi: ${id} (${s.path}) ${e.message}`);
        return null;
      });
    this.buffers.set(id, p);
    return p;
  }

  /** Efekt çalar. Ses henüz açılmadıysa (ilk tıklama öncesi) açılışta çalmak üzere bekletir. */
  async play(id) {
    const s = this.sfx[id];
    if (!s) return;
    if (!this.ctx) {
      if (s.queue_until_unlock) this.pendingSfx = id;
      return;
    }
    const buf = await this._load(id);
    if (!buf || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    const vol = s.volume ?? 0.6;
    g.gain.value = vol;
    src.connect(g).connect(this.master);
    const now = this.ctx.currentTime;
    if (s.max_duration) {
      // Uzun kayıtları (örn. zil) kısa tut ve sonunu yumuşat.
      g.gain.setValueAtTime(vol, now + Math.max(0, s.max_duration - 0.6));
      g.gain.linearRampToValueAtTime(0, now + s.max_duration);
      src.start(now, s.offset || 0, s.max_duration);
    } else {
      src.start(now, s.offset || 0);
    }
  }

  /** Döngüde ortam sesi (catalog.audio içindeki ID). */
  playAmbient(id) {
    const a = this.ambients[id];
    if (!a || !a.path) return;
    this.pendingAmbient = id;
    if (!this.ambient) {
      this.ambient = new Audio(url(a.path));
      this.ambient.loop = true;
      this.ambient.volume = this.muted ? 0 : a.volume ?? 0.3;
      this.ambientVolume = a.volume ?? 0.3;
    }
    this.ambient.play().then(() => (this.pendingAmbient = null)).catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    try {
      localStorage.setItem(KEY, m ? "1" : "0");
    } catch {}
    if (this.master) this.master.gain.value = m ? 0 : 1;
    if (this.ambient) this.ambient.volume = m ? 0 : this.ambientVolume;
  }
}
