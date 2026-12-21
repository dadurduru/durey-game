// Oyunun belirli bir adımının ekran görüntüsünü alır ve tarayıcı konsol hatalarını yazdırır.
// Headless Chrome/Edge'i DevTools protokolü (CDP) ile yönetir; ek paket gerekmez.
// Kullanım: npm run shot -- <çıktı.png> [adım] [seçim] [GxY]
//   adım: 0..N | choice | feedback | end      örn: npm run shot -- C:/tmp/a.png choice 0 1280x720
// Hata (konsol hatası ya da state=error) varsa çıkış kodu 1.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [out = path.join(os.tmpdir(), "durey.png"), step = "1", pick = "0", size = "1280x720"] = process.argv.slice(2);
// PAGE ortam değişkeni başka bir sayfa açar (örn. PAGE=web/tools/lineup.html)
const PAGE = process.env.PAGE || `web/?fast=1&step=${step}&pick=${pick}`;
const [W, H] = size.split("x").map(Number);
const PORT = 8099;
const CDP_PORT = 9223;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((b) => b && fs.existsSync(b));
if (!browser) {
  console.error("Chrome ya da Edge bulunamadı (CHROME ortam değişkeniyle yol verilebilir).");
  process.exit(1);
}

async function until(fn, ms, what) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    if (Date.now() > end) throw new Error("Zaman aşımı: " + what);
    await sleep(200);
  }
}

// Sunucu (zaten açıksa onu kullan)
let server = null;
const up = () => fetch(`http://127.0.0.1:${PORT}/web/`).then((r) => r.ok);
if (!(await up().catch(() => false))) {
  server = spawn(process.execPath, [path.join(HERE, "serve.mjs")], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
  await until(up, 5000, "sunucu");
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "durey-chrome-"));
spawn(browser, ["--headless=new", "--no-first-run", "--hide-scrollbars", `--user-data-dir=${profile}`, `--remote-debugging-port=${CDP_PORT}`, "about:blank"], {
  stdio: "ignore",
});

let ws;
let failed = false;
try {
  await until(() => fetch(`http://127.0.0.1:${CDP_PORT}/json/version`).then((r) => r.ok), 15000, "tarayıcı");
  const target = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: "PUT" })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    } else if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) {
      const text = m.params.args.map((a) => a.value ?? a.description ?? "").join(" ");
      if (m.params.type === "error") failed = true;
      console.log(`  [konsol ${m.params.type}] ${text}`);
    } else if (m.method === "Runtime.exceptionThrown") {
      failed = true;
      const d = m.params.exceptionDetails;
      console.log(`  [JS HATASI] ${d.exception?.description || d.text} (${d.url || ""}:${d.lineNumber})`);
    } else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
      failed = true;
      console.log(`  [tarayıcı] ${m.params.entry.text} ${m.params.entry.url || ""}`);
    }
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      pending.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/${PAGE}` });
  const state = await until(
    async () => {
      const r = await send("Runtime.evaluate", { expression: "document.body && document.body.dataset.state", returnByValue: true });
      const s = r.result?.result?.value;
      return s && s !== "loading" ? s : null;
    },
    60000,
    "oyunun yüklenmesi"
  );
  if (state === "error") failed = true;
  if (process.env.EVAL) {
    // EVAL ortam değişkeni: sayfada çalıştırılacak JS (Promise dönebilir), sonucu yazdırılır.
    const r = await send("Runtime.evaluate", { expression: process.env.EVAL, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) {
      failed = true;
      console.log("EVAL HATA:", r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    } else console.log("EVAL:", JSON.stringify(r.result?.result?.value));
  }
  await sleep(1500); // animasyonların oturması için
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log(`saved ${path.resolve(out)} (durum: ${state})`);
  await send("Browser.close").catch(() => {});
} catch (e) {
  failed = true;
  console.error("HATA:", e.message);
} finally {
  try {
    ws?.close();
  } catch {}
  server?.kill();
  await sleep(500);
  try {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch {
    /* tarayıcı dosyayı hâlâ tutuyorsa geçici profil kalır; zararsız */
  }
}
process.exit(failed ? 1 : 0);
