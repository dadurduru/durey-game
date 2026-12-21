// 2D sahne (görsel roman tarzı): arka plan resmi + önünde karakter çizimleri.
// Mantık yok; player.js yönetir.
//  - Arka plan: catalog.backgrounds[id].image (sahneyi kaplar)
//  - Karakter: catalog.characters[id].sprite = { image, crop: [x, y, w, h] }
//    Görselden kesilir; kenarlara değen açık zemin (beyaz/çok açık gri) saydam yapılır.
//  - Konum: catalog.backgrounds[id].positions[pos] = { x: 0-1 (yatay merkez), bottom: 0-1, height: 0-1 (ekran yüksekliğine oran) }
import { resPath } from "./chapter_db.js";

// Repo kökü (bu dosya web/js/ altında); sayfa nerede olursa olsun doğru çözülür.
const ROOT = new URL("../../", import.meta.url).href;
const imageCache = new Map();

/** res://... (repo dosyası), /yol ya da https://... (Supabase deposu) */
export function assetUrl(res) {
  return /^(https?:|\/|blob:|data:)/.test(res) ? res : ROOT + resPath(res);
}

export function loadImage(res) {
  const url = assetUrl(res);
  if (!imageCache.has(url))
    imageCache.set(
      url,
      new Promise((ok, fail) => {
        const img = new Image();
        img.crossOrigin = "anonymous"; // Supabase görselleri canvas'ta işlenebilsin (kesim/saydamlık)
        img.onload = () => ok(img);
        img.onerror = () => fail(new Error(`Görsel yüklenemedi: ${res}`));
        img.src = url;
      })
    );
  return imageCache.get(url);
}

/**
 * Görselden bir parçayı keser ve kenardan başlayarak açık renkli zemini saydam yapar
 * (flood fill). İç kısımdaki beyazlar (göz, çorap) karakterle çevrili olduğu için korunur.
 * @returns HTMLCanvasElement
 */
export function cutSprite(img, crop, opts = {}) {
  const [cx, cy, cw, ch] = crop || [0, 0, img.naturalWidth, img.naturalHeight];
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch);
  const data = g.getImageData(0, 0, cw, ch);
  const px = data.data;
  const T = opts.threshold ?? 228; // bu değerden açık + düşük doygunluk = zemin
  const isBg = (i) => {
    const r = px[i], gg = px[i + 1], b = px[i + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    return mn >= T && mx - mn < 28;
  };
  const seen = new Uint8Array(cw * ch);
  const stack = [];
  for (let x = 0; x < cw; x++) stack.push(x, (ch - 1) * cw + x);
  for (let y = 0; y < ch; y++) stack.push(y * cw, y * cw + cw - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (!isBg(p * 4)) continue;
    px[p * 4 + 3] = 0;
    const x = p % cw, y = (p / cw) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < cw - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - cw);
    if (y < ch - 1) stack.push(p + cw);
  }
  // Kenar yumuşatma: saydam piksele komşu açık pikselleri yarı saydam yap.
  for (let y = 1; y < ch - 1; y++)
    for (let x = 1; x < cw - 1; x++) {
      const p = y * cw + x;
      if (px[p * 4 + 3] === 0) continue;
      const n = px[(p - 1) * 4 + 3] === 0 || px[(p + 1) * 4 + 3] === 0 || px[(p - cw) * 4 + 3] === 0 || px[(p + cw) * 4 + 3] === 0;
      if (n) {
        const l = (px[p * 4] + px[p * 4 + 1] + px[p * 4 + 2]) / 3;
        if (l > 190) px[p * 4 + 3] = 120;
      }
    }
  g.putImageData(data, 0, 0);
  return c;
}

export class Stage2D {
  constructor(root) {
    this.root = root;
    this.actors = {}; // id -> { el }
    this.onFrame = null;
    const loop = () => {
      if (this.onFrame) this.onFrame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  async setBackground(bg) {
    const img = await loadImage(bg.image);
    this.root.style.backgroundImage = `url("${img.src}")`;
    if (bg.focus) this.root.style.backgroundPosition = bg.focus; // örn. "40% 50%" (dar ekranda neresi görünsün)
    this.positions = bg.positions || {};
  }

  async spawnActor(id, info, position) {
    const pos = this.positions[position];
    if (!pos) throw new Error(`Mekânda '${position}' konumu tanımlı değil.`);
    const sp = info.sprite;
    if (!sp) throw new Error(`'${id}' karakterinin 2D çizimi (sprite) katalogda yok.`);
    const img = await loadImage(sp.image);
    const canvas = cutSprite(img, sp.crop, sp);
    const el = document.createElement("div");
    el.className = "actor";
    el.dataset.id = id;
    el.style.left = `${pos.x * 100}%`;
    el.style.bottom = `${(pos.bottom ?? 0) * 100}%`;
    el.style.height = `${(pos.height ?? 0.7) * 100}%`;
    el.style.zIndex = String(pos.z ?? 1);
    const inner = document.createElement("div");
    inner.className = "actor-body";
    canvas.className = "actor-img";
    if (sp.flip || pos.flip) canvas.style.transform = "scaleX(-1)";
    inner.appendChild(canvas);
    el.appendChild(inner);
    this.root.appendChild(el);
    this.actors[id] = { el, inner };
  }

  /** Konuşanı öne çıkarır, diğerlerini soluklaştırır. id=null: anlatıcı (kimse öne çıkmaz). */
  setSpeaker(id) {
    for (const [k, a] of Object.entries(this.actors)) {
      a.el.classList.toggle("speaking", k === id);
      a.el.classList.toggle("dim", id !== null && k !== id);
    }
  }

  /** Duygu hareketi (CSS): laughing/happy zıplama, tense/scared titreme, smug eğilme, sad çökme, angry sarsılma. */
  playEmotion(id, emotion) {
    const a = this.actors[id];
    if (!a) return;
    a.inner.className = "actor-body";
    void a.inner.offsetWidth; // animasyonu yeniden başlat
    if (emotion && emotion !== "neutral") a.inner.classList.add("emo-" + emotion);
    else a.inner.classList.add("emo-talk");
  }

  headScreenPos(id) {
    const a = this.actors[id];
    if (!a) return null;
    const r = a.el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 4 };
  }
}
