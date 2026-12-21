// Bölüm kontrolü (Node). Hata varsa çıkış kodu 1.
// Ayrıca data/chapters/index.json dosyasını klasördeki bölümlere göre günceller
// (tarayıcı klasör listeleyemediği için oyun bu listeyi kullanır).
// Kullanım: npm run check [-- CH01_GRUP_ODEVI]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validate, simulate, resPath, POSITIONS } from "../js/chapter_db.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const exists = (p) => fs.existsSync(path.join(ROOT, p));

let fail = false;
const err = (m) => {
  fail = true;
  console.error("  HATA: " + m);
};

const catalog = read("data/catalog/catalog.json");
const stats = read("data/stats.json");
const chapterDir = path.join(ROOT, "data/chapters");
const allIds = fs
  .readdirSync(chapterDir)
  .filter((f) => f.endsWith(".json") && f !== "index.json")
  .map((f) => f.replace(/\.json$/, ""))
  .sort();
fs.writeFileSync(path.join(chapterDir, "index.json"), JSON.stringify({ chapters: allIds }, null, 2) + "\n");

// Katalogdaki her dosya gerçekten var mı, kesim alanları görselin içinde mi?
function imageSize(file) {
  // PNG ve JPEG başlığından genişlik/yükseklik (ek paket gerekmeden)
  const b = fs.readFileSync(path.join(ROOT, file));
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return null;
}
function checkImage(where, res, crop) {
  if (!res) return err(`${where}: görsel yolu yok.`);
  if (!exists(resPath(res))) return err(`${where}: görsel dosyası yok: ${res}`);
  if (!crop) return;
  const sz = imageSize(resPath(res));
  if (!sz) return;
  const [x, y, w, h] = crop;
  if (x < 0 || y < 0 || x + w > sz[0] || y + h > sz[1]) err(`${where}: kesim [${crop}] görselin (${sz[0]}x${sz[1]}) dışına taşıyor.`);
}
for (const [id, c] of Object.entries(catalog.characters || {})) {
  if (!c.sprite) err(`katalog > karakter '${id}': 2D çizim (sprite) yok.`);
  else checkImage(`katalog > karakter '${id}'`, c.sprite.image, c.sprite.crop);
}
for (const [id, b] of Object.entries(catalog.backgrounds || {})) {
  checkImage(`katalog > mekân '${id}'`, b.image);
  for (const pos of POSITIONS) if (!b.positions?.[pos]) err(`katalog > mekân '${id}': '${pos}' konumu tanımlı değil.`);
}
for (const [id, a] of Object.entries(catalog.audio || {})) if (a.path && !exists(resPath(a.path))) err(`katalog > ses '${id}': dosya yok: ${a.path}`);
for (const [id, a] of Object.entries(catalog.sfx || {})) if (!exists(resPath(a.path || ""))) err(`katalog > efekt '${id}': dosya yok: ${a.path}`);

const ids = process.argv.slice(2).length ? process.argv.slice(2) : allIds;
if (!ids.length) err("data/chapters/ altında bölüm yok.");
for (const id of ids) {
  console.log(`\n== ${id} ==`);
  let ch = null;
  try {
    ch = read(`data/chapters/${id}.json`);
  } catch (e) {
    err(`${id}: JSON okunamadı: ${e.message}`);
    continue;
  }
  const v = validate(ch, { catalog, stats, chapterIds: new Set(allIds), fileId: id });
  v.warnings.forEach((w) => console.log("  UYARI: " + w));
  v.errors.forEach(err);
  if (v.errors.length) continue;
  for (const [opt, s] of Object.entries(simulate(ch, stats))) console.log(`  ${opt} -> ${JSON.stringify(s)}`);
}
console.log(`\nSONUÇ: ${fail ? "HATALI" : "GEÇTİ"}`);
process.exit(fail ? 1 : 0);
