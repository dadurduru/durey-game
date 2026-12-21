// surge.sh için statik paket: ../dist
//   dist/index.html        oyun        -> https://dureygame.surge.sh/
//   dist/admin/            panel       -> https://dureygame.surge.sh/admin/
// İçerik (bölümler, görseller, sesler) Supabase'ten gelir; pakete yalnızca kod girer.
// Test araçları, node_modules, ham asset'ler ve gizli bilgiler pakete GİRMEZ.
// Kullanım: npm run build   ->   yayın: npm run deploy
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(WEB, "..", "dist");
const INCLUDE = ["index.html", "css", "js", "admin"];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const p of INCLUDE) fs.cpSync(path.join(WEB, p), path.join(OUT, p), { recursive: true });

// 404 sayfası (surge.sh kullanır)
fs.writeFileSync(
  path.join(OUT, "404.html"),
  '<!doctype html><meta charset="utf-8"><title>Bulunamadı</title><p style="font:18px sans-serif;padding:40px">Sayfa bulunamadı. <a href="/">Oyuna dön</a></p>\n'
);
// Panel arama motorlarında görünmesin
fs.writeFileSync(path.join(OUT, "robots.txt"), "User-agent: *\nDisallow: /admin/\n");

// Güvenlik kontrolü: gizli anahtar ya da gizli dosya pakete sızmasın
const bad = [];
const walk = (d) =>
  fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) return walk(f);
    if (/^(SUPABASE\.MD|\.env.*)$/i.test(e.name)) bad.push(f + " (gizli dosya)");
    const txt = fs.readFileSync(f, "latin1");
    if (/sb_secret_|service_role/.test(txt)) bad.push(f + " (gizli anahtar)");
  });
walk(OUT);
if (bad.length) {
  fs.rmSync(OUT, { recursive: true, force: true });
  console.error("DURDURULDU: pakette gizli bilgi var:\n  " + bad.join("\n  "));
  process.exit(1);
}

let files = 0, bytes = 0;
const count = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? count(path.join(d, e.name)) : (files++, (bytes += fs.statSync(path.join(d, e.name)).size))));
count(OUT);
console.log(`dist hazır: ${files} dosya, ${Math.round(bytes / 1024)} KB -> ${OUT}`);
console.log("Yayınlamak için: npm run deploy   (ilk seferde surge e-posta/şifre sorar)");
