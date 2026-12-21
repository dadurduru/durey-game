// Yerel test (yayından önce): npm test
//   1. Bölüm dosyaları (tools/check.mjs)
//   2. Oyun: her adım + her seçim, gerçek Supabase verisiyle; tarayıcıda tek hata = başarısız
//   3. Panel: sahte veriyle tüm akış (tools/admin_mock.html) — hiçbir şey kaydedilmez
//   4. Panel + gerçek veritabanı (isteğe bağlı, yalnızca okur):  ADMIN_USER=duru ADMIN_PASS=... npm test
//   5. Yayın paketi (dist) + gizli anahtar taraması
// Ekran görüntüleri: <geçici klasör>/durey-test/
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(os.tmpdir(), "durey-test");
fs.mkdirSync(OUT, { recursive: true });
const results = [];

function run(name, args, env = {}) {
  const t = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: WEB, env: { ...process.env, ...env }, encoding: "utf8", timeout: 180000 });
  const out = (r.stdout || "") + (r.stderr || "");
  const ok = r.status === 0;
  results.push({ name, ok, sec: ((Date.now() - t) / 1000).toFixed(1) });
  const lines = out.split("\n").filter((l) => /HATA|JS HATASI|\[konsol error\]|\[tarayıcı\]|EVAL|SONUÇ|DURDURULDU|dist hazır/.test(l));
  console.log(`${ok ? "✔" : "✘"} ${name}`);
  for (const l of lines) console.log("    " + l.trim().slice(0, 300));
  return { ok, out };
}

const shot = (file, step, pick = 0, size = "1280x720") => ["tools/shot.mjs", path.join(OUT, file), String(step), String(pick), size];

// 1
run("Bölüm dosyaları (check)", ["tools/check.mjs"]);

// 2
const SRC = "(async()=>({kaynak:document.body.dataset.source}))()";
for (const [label, step, pick] of [["ilk diyalog", 1, 0], ["karar ekranı", "choice", 0], ["OPT_A geri bildirim", "feedback", 0], ["OPT_B geri bildirim", "feedback", 1], ["OPT_C bölüm sonu", "end", 2]])
  run(`Oyun: ${label}`, shot(`oyun_${String(step)}_${pick}.png`, step, pick), { EVAL: SRC });
const PLAY = `(async()=>{const w=(ms)=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<40&&!window.durey.reward;i++)await w(100);const g=window.durey.reward;if(!g)throw new Error("ödül oyunu açılmadı");g._go();g.keys.add("Space");for(let i=0;i<25;i++){g.x=g._river(g.py+60).c;await w(100);}if(g.mode!=="play"||g.score<=0)throw new Error("uçuş ilerlemedi: "+g.mode);return {puan:Math.floor(g.score),çevrilen:g.converted,can:g.lives};})()`;
run("Ödül oyunu: kâğıt uçak", shot("odul_ucak.png", "reward", 2), { EVAL: PLAY });
const RUN = `(async()=>{const w=(ms)=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<40&&!window.durey.reward;i++)await w(100);const g=window.durey.reward;if(!g)throw new Error("koşu oyunu açılmadı");g._go();g.shield=g.shieldMax=99;await w(1500);g._act("J");await w(300);g._act("L");await w(600);if(g.mode!=="play"||g.dist<=5)throw new Error("koşu ilerlemedi: "+g.mode);return {mesafe:Math.floor(g.dist),yıldız:g.stars,can:g.lives};})()`;
run("Ödül oyunu: koridor koşusu (telefon)", shot("odul_kosu.png", "reward", 2, "844x390"), { EVAL: RUN, PAGE: "web/?fast=1&step=reward&pick=2&game=runner" });
run("Oyun: telefon (yatay)", shot("oyun_telefon.png", "choice", 0, "844x390"), { EVAL: SRC });

// 3
const MOCK_FLOW = `(async()=>{const w=(ms)=>new Promise(r=>setTimeout(r,ms));const out=[];const ok=(c,m)=>{if(!c)throw new Error(m)};
location.hash="#ch/CH01_GRUP_ODEVI/kunye";await w(500);
const t=[...document.querySelectorAll("#tab-body label")].find(l=>l.textContent.startsWith("Başlık")).querySelector("input");t.focus();t.value+="!";t.dispatchEvent(new Event("input",{bubbles:true}));await w(300);
ok(document.activeElement===t,"yazarken odak kayboldu");
location.hash="#ch/CH01_GRUP_ODEVI/akis";await w(400);const n0=document.querySelectorAll("#tab-body .item").length;
[...document.querySelectorAll("#tab-body button")].find(b=>b.textContent==="+ Satır ekle").click();await w(300);
ok(document.querySelectorAll("#tab-body .item").length===n0+1,"satır eklenmedi");
location.hash="#ch/CH01_GRUP_ODEVI/karar";await w(400);ok(document.querySelectorAll("#tab-body .item").length===3,"seçenekler görünmüyor");
document.querySelector("#editor-head .btn.primary").click();await w(800);ok(/kaydedildi/i.test(document.querySelector("#toast").textContent),"kayıt olmadı");
location.hash="#library";await w(800);ok(document.querySelectorAll(".asset").length>10,"kütüphane boş");
[...document.querySelectorAll("button")].find(b=>b.textContent==="Düzenle / kırp").click();await w(1500);
ok(document.querySelector(".dialog .crop-preview canvas"),"karakter önizlemesi yok");
return "panel akışı tamam";})()`;
run("Panel: sahte veriyle akış", shot("panel_mock.png", 0, 0, "1280x900"), { PAGE: "web/tools/admin_mock.html#ch/CH01_GRUP_ODEVI/kunye", EVAL: MOCK_FLOW });

// 4
if (process.env.ADMIN_USER && process.env.ADMIN_PASS) {
  const REAL = `(async()=>{const w=(ms)=>new Promise(r=>setTimeout(r,ms));
document.querySelector("#login-user").value=${JSON.stringify(process.env.ADMIN_USER)};document.querySelector("#login-pass").value=${JSON.stringify(process.env.ADMIN_PASS)};
document.querySelector("#login-form").requestSubmit(document.querySelector("#login-form button"));
for(let i=0;i<40&&document.body.dataset.state!=="app";i++)await w(250);
if(document.body.dataset.state!=="app")throw new Error("giriş olmadı: "+document.querySelector("#login-error").textContent);
for(let i=0;i<40&&!document.querySelector("#chapter-list a");i++)await w(250);const first=document.querySelector("#chapter-list a");if(!first)throw new Error("bölüm listesi boş");first.click();await w(2500);
return {kullanıcı:document.querySelector("#who").textContent,bölüm:document.querySelector("#editor-head h1").textContent,doğrulama:document.querySelector("#validation strong").textContent};})()`;
  run("Panel: gerçek veritabanı (yalnızca okuma)", shot("panel_gercek.png", 0, 0, "1280x900"), { PAGE: "web/admin/", EVAL: REAL });
} else console.log("– Panel: gerçek veritabanı atlandı (ADMIN_USER / ADMIN_PASS verilmedi)");

// 5
run("Yayın paketi (build)", ["tools/build.mjs"]);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} geçti. Ekran görüntüleri: ${OUT}`);
process.exit(failed.length ? 1 : 0);
