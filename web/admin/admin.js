// Durey yönetim paneli (Duru ve Eylül için).
// Bölüm şablonunun (scenes/chapters/chapter_1_ablonu_poc.md) tüm alanlarını düzenler; ses, resim,
// mekân ve karakter yükler. Veriler Supabase'te: tablolar supabase/migrations/001_init.sql.
// Yazma yetkisi veritabanında RLS ile korunur (yalnızca admins tablosundakiler).
import { supabase, errText, mediaUrl, buildCatalog, buildStatsDef } from "../js/data.js";
import { validate, NARRATOR, POSITIONS } from "../js/chapter_db.js";
import { loadImage, cutSprite } from "../js/stage2d.js";
import { LOGIN_EMAIL_DOMAIN, MEDIA_BUCKET } from "../js/config.js";

// ================================================================== yardımcılar
const $ = (s, r = document) => r.querySelector(s);

/** Güvenli DOM oluşturma (metin her zaman textContent ile; HTML enjeksiyonu yok). */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (["value", "checked", "disabled", "hidden", "selected", "multiple"].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

function toast(msg, isErr = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast" + (isErr ? " err" : "");
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), isErr ? 7000 : 3000);
}

const TR = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u" };
function slug(s) {
  return String(s || "")
    .replace(/\.[a-z0-9]{2,4}$/i, "")
    .replace(/[çğıİöşüÇĞÖŞÜ]/g, (c) => TR[c])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 34);
}
function uniqueId(base, prefix = "") {
  let s = prefix + slug(base);
  if (s.length < 2) s = prefix + "icerik";
  const taken = new Set(S.assets.map((a) => a.id));
  let id = s;
  for (let n = 2; taken.has(id); n++) id = `${s}_${n}`;
  return id;
}

/** Dosyanın ilk baytlarından türü bulur (uzantıya güvenilmez). */
async function sniff(blob) {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const a = (s, e) => String.fromCharCode(...b.slice(s, e));
  if (b[0] === 0x89 && a(1, 4) === "PNG") return { type: "image", mime: "image/png", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: "image", mime: "image/jpeg", ext: "jpg" };
  if (a(0, 4) === "RIFF" && a(8, 12) === "WEBP") return { type: "image", mime: "image/webp", ext: "webp" };
  if (a(0, 4) === "OggS") return { type: "sound", mime: "audio/ogg", ext: "ogg" };
  if (a(0, 4) === "RIFF" && a(8, 12) === "WAVE") return { type: "sound", mime: "audio/wav", ext: "wav" };
  if (a(0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { type: "sound", mime: "audio/mpeg", ext: "mp3" };
  return null;
}

const MAX_UPLOAD = 15 * 1024 * 1024;
const STATUS = { draft: "Taslak", in_review: "İncelemede", published: "Yayında" };
const POSITION_LABELS = { far_left: "En sol", center_left: "Orta sol", center: "Orta", center_right: "Orta sağ", far_right: "En sağ" };
const DEFAULT_POSITIONS = {
  far_left: { x: 0.15, bottom: 0, height: 0.72, z: 2 },
  center_left: { x: 0.37, bottom: 0.04, height: 0.66, z: 1 },
  center: { x: 0.5, bottom: 0.04, height: 0.66, z: 1 },
  center_right: { x: 0.63, bottom: 0.04, height: 0.66, z: 1 },
  far_right: { x: 0.85, bottom: 0, height: 0.72, z: 2 },
};
const AUDIENCES = ["middle_school_5_8", "5. sınıf", "6. sınıf", "7. sınıf", "8. sınıf"];

// ================================================================== durum
const S = {
  sb: null,
  user: null,
  assets: [], // assets tablosu satırları (silinmemiş)
  emotions: [],
  statsDef: { stats: {}, choice_types: {} },
  chapters: [],
  ed: null, // { id, data, rev, dirty, tab }
};

const assetById = (id) => S.assets.find((a) => a.id === id);
const assetsIn = (scope, type) => S.assets.filter((a) => (!type || a.type === type) && (scope === "all" || (scope ? a.chapter_id === scope || a.chapter_id === null : a.chapter_id === null)));
const urlOf = (a) => (a?.storage_path ? mediaUrl(S.sb, a.storage_path) : "");
const catalogFor = (chapterId) => buildCatalog(S.sb, assetsIn(chapterId, null), S.emotions);

// ================================================================== açılış ve giriş
boot();

async function boot() {
  try {
    S.sb = await supabase();
  } catch (e) {
    showLogin("Supabase istemcisi yüklenemedi: " + errText(e));
    return;
  }
  const { data } = await S.sb.auth.getSession();
  if (data.session && (await isAdmin())) return enterApp(data.session.user);
  showLogin();
}

async function isAdmin() {
  const { data, error } = await S.sb.rpc("is_admin");
  if (error) {
    showLogin(errText(error));
    return false;
  }
  return data === true;
}

function showLogin(msg = "") {
  document.body.dataset.state = "login";
  $("#app-view").hidden = true;
  $("#login-view").hidden = false;
  $("#login-error").textContent = msg;
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.submitter;
  btn.disabled = true;
  $("#login-error").textContent = "";
  const user = $("#login-user").value.trim();
  const email = user.includes("@") ? user : `${user}@${LOGIN_EMAIL_DOMAIN}`;
  try {
    const { data, error } = await S.sb.auth.signInWithPassword({ email, password: $("#login-pass").value });
    if (error) throw error;
    if (!(await isAdmin())) {
      await S.sb.auth.signOut();
      return showLogin("Bu hesabın yönetim yetkisi yok (supabase/migrations/002_admin.sql).");
    }
    $("#login-pass").value = "";
    enterApp(data.user);
  } catch (err) {
    showLogin(/invalid login/i.test(err.message) ? "Kullanıcı adı ya da şifre yanlış." : errText(err));
  } finally {
    btn.disabled = false;
  }
});

$("#logout").addEventListener("click", async () => {
  if (S.ed?.dirty && !confirm("Kaydedilmemiş değişiklikler var. Yine de çıkılsın mı?")) return;
  await S.sb.auth.signOut();
  location.hash = "";
  location.reload();
});

async function enterApp(user) {
  S.user = user;
  $("#who").textContent = user.email.replace("@" + LOGIN_EMAIL_DOMAIN, "");
  $("#login-view").hidden = true;
  $("#app-view").hidden = false;
  document.body.dataset.state = "app";
  await reloadData();
  window.addEventListener("hashchange", route);
  route();
}

async function reloadData() {
  const sb = S.sb;
  const [assets, stats, emotions, types, chapters] = await Promise.all([
    sb.from("assets").select("id,type,chapter_id,label,storage_path,mime,size_bytes,meta,created_at,updated_at").is("deleted_at", null).order("type").order("id"),
    sb.from("stat_definitions").select("*").order("sort"),
    sb.from("emotions").select("*").order("sort"),
    sb.from("choice_types").select("*").order("sort"),
    sb.from("chapters").select("id,title,status,sort_order,rev,updated_at").order("sort_order").order("id"),
  ]);
  const err = [assets, stats, emotions, types, chapters].find((r) => r.error);
  if (err) {
    toast(errText(err.error), true);
    $("#main").replaceChildren(h("div", { class: "card" }, h("h2", { text: "Veritabanına ulaşılamadı" }), h("p", { text: errText(err.error) }), h("p", { class: "muted", text: "Kurulum adımları: supabase/README.md" })));
    throw err.error;
  }
  S.assets = assets.data;
  S.emotions = emotions.data;
  S.statsDef = buildStatsDef(stats.data, types.data);
  S.choiceTypes = types.data;
  S.chapters = chapters.data;
  renderChapterNav();
}

function renderChapterNav() {
  const cur = S.ed?.id;
  $("#chapter-list").replaceChildren(
    ...S.chapters.map((c) =>
      h("li", {}, h("a", { href: `#ch/${c.id}`, class: c.id === cur ? "active" : "" }, h("span", { text: c.title || c.id }), h("span", { class: `badge ${c.status}`, text: STATUS[c.status] })))
    )
  );
  if (!S.chapters.length) $("#chapter-list").append(h("li", { class: "muted small", text: "Henüz bölüm yok. Ayarlar > İlk kurulum." }));
}

// ================================================================== yönlendirme
window.addEventListener("beforeunload", (e) => {
  if (S.ed?.dirty) e.preventDefault();
});

let lastHash = "";
async function route() {
  const hash = location.hash.slice(1);
  const [kind, id, tab] = hash.split("/");
  const leavingChapter = S.ed && !(kind === "ch" && id === S.ed.id);
  if (leavingChapter && S.ed.dirty && !confirm("Kaydedilmemiş değişiklikler kaybolacak. Devam edilsin mi?")) {
    history.replaceState(null, "", "#" + lastHash);
    return;
  }
  lastHash = hash;
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === kind));
  if (kind === "ch" && id) return openChapter(id, tab || "kunye");
  S.ed = null;
  renderChapterNav();
  if (kind === "library") return renderLibraryPage();
  if (kind === "settings") return renderSettings();
  if (S.chapters[0]) location.hash = `#ch/${S.chapters[0].id}`;
  else renderSettings();
}

// ================================================================== bölüm düzenleyici
async function openChapter(id, tab) {
  if (!S.ed || S.ed.id !== id) {
    const { data, error } = await S.sb.rpc("chapter_json", { p_id: id });
    if (error || !data) return toast(error ? errText(error) : `Bölüm '${id}' bulunamadı.`, true);
    S.ed = { id, data, rev: data.rev, dirty: false };
  }
  S.ed.tab = tab;
  renderChapterNav();
  renderEditor();
}

const TABS = [
  ["kunye", "1. Künye"],
  ["sahne", "2. Sahne Kurulumu"],
  ["akis", "3. Hikâye Akışı"],
  ["karar", "4. Karar ve Geri Bildirim"],
  ["medya", "Bölüm Medyası"],
  ["gecmis", "Geçmiş"],
];

function renderHead() {
  const ed = S.ed;
  const d = ed.data;
  return h(
    "div",
    { class: "editor-head", id: "editor-head" },
    h("div", {}, h("h1", { text: d.title || ed.id }), h("div", { class: "muted small" }, `${ed.id} · sürüm ${ed.rev} · `, h("span", { class: `badge ${d.status}`, text: STATUS[d.status] }), ed.dirty ? h("span", { class: "badge in_review", text: " kaydedilmedi" }) : null)),
    h(
      "div",
      { class: "actions" },
      h("a", { class: "btn", href: `../?chapter=${encodeURIComponent(ed.id)}`, target: "_blank", rel: "noopener", title: "Kaydedilmiş hâli açar; taslaklar yalnızca giriş yapmış yöneticiye görünür." }, "Oyunda önizle ↗"),
      h("button", { class: "btn primary", onclick: saveChapter, disabled: !ed.dirty }, "Kaydet")
    )
  );
}

function renderEditor() {
  const ed = S.ed;
  const head = renderHead();
  const tabs = h(
    "div",
    { class: "tabs", role: "tablist" },
    TABS.map(([k, label]) => h("button", { class: k === ed.tab ? "active" : "", role: "tab", onclick: () => (location.hash = `#ch/${ed.id}/${k}`) }, label))
  );
  const body = h("div", { id: "tab-body" });
  $("#main").replaceChildren(head, h("div", { id: "validation" }), tabs, body);
  ({ kunye: tabKunye, sahne: tabSahne, akis: tabAkis, karar: tabKarar, medya: tabMedya, gecmis: tabGecmis })[ed.tab]?.(body);
  runValidation();
}

/** Değişiklik oldu. Yazarken odak kaybolmasın diye yalnızca başlık yenilenir;
 *  yapıyı değiştiren işlemler (satır ekle/sil, konuşan değişti…) rerender=true ile sekmeyi yeniden çizer. */
function markDirty(rerender = false) {
  S.ed.dirty = true;
  if (rerender) return renderEditor();
  $("#editor-head")?.replaceWith(renderHead());
  runValidation();
}

/** Düğüm ve seçenek kodlarını sıraya göre yeniden numaralar (N01.., OPT_A..). */
function normalize(d) {
  d.dialogue_nodes.forEach((n, i) => (n.id = "N" + String(i + 1).padStart(2, "0")));
  d.decision_node.choices.forEach((o, i) => (o.id = "OPT_" + String.fromCharCode(65 + i)));
  return d;
}

function currentValidation() {
  const d = normalize(S.ed.data);
  const v = validate(d, { catalog: catalogFor(S.ed.id), stats: S.statsDef, chapterIds: new Set(S.chapters.map((c) => c.id)), fileId: S.ed.id });
  return v;
}

let vTimer = null;
function runValidation() {
  clearTimeout(vTimer);
  vTimer = setTimeout(() => {
    const box = $("#validation");
    if (!box || !S.ed) return;
    const v = currentValidation();
    const strip = (m) => m.replace(`${S.ed.id} > `, "");
    box.className = "validation " + (v.errors.length ? "bad" : "ok");
    box.replaceChildren(
      ...[
        h("strong", { text: v.errors.length ? `${v.errors.length} hata — oyunda açılmaz` : "Bölüm geçerli, oyunda açılır." }),
        v.errors.length ? h("ul", {}, v.errors.map((e) => h("li", { text: strip(e) }))) : null,
        v.warnings.length ? h("ul", { class: "warnings" }, v.warnings.map((w) => h("li", { text: "Uyarı: " + strip(w) }))) : null,
      ].filter(Boolean)
    );
  }, 150);
}

async function saveChapter() {
  const v = currentValidation();
  if (S.ed.data.status === "published" && v.errors.length) return toast("Hatalı bölüm yayına alınamaz. Durumu 'Taslak' yap ya da hataları düzelt.", true);
  const { data: rev, error } = await S.sb.rpc("save_chapter", { p: normalize(S.ed.data), p_rev: S.ed.rev });
  if (error) return toast("Kaydedilemedi: " + errText(error), true);
  toast(v.errors.length ? `Taslak kaydedildi (sürüm ${rev}). ${v.errors.length} hata hâlâ var.` : `Kaydedildi (sürüm ${rev}).`);
  const id = S.ed.id;
  S.ed = null;
  await reloadData();
  openChapter(id, location.hash.split("/")[2] || "kunye");
}

// ---------- alan bağlayıcılar
function getPath(obj, path) {
  return path.reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj, path, val) {
  let o = obj;
  for (const k of path.slice(0, -1)) o = o[k] ??= {};
  o[path.at(-1)] = val;
}

/** Bölüm verisine bağlı form alanı. opts: { type, options:[[değer, etiket]], hint, rows, rerender, placeholder, list } */
function field(label, path, opts = {}) {
  const d = S.ed.data;
  const v = getPath(d, path) ?? "";
  const type = opts.type || "text";
  let input;
  const onchange = (val) => {
    setPath(d, path, val);
    markDirty(opts.rerender);
  };
  if (type === "textarea") {
    input = h("textarea", { rows: opts.rows || 3, placeholder: opts.placeholder, oninput: (e) => onchange(e.target.value) });
    input.value = v;
  } else if (type === "select") {
    input = h(
      "select",
      { onchange: (e) => onchange(e.target.value) },
      (opts.options || []).map(([val, lab]) => h("option", { value: val, selected: String(val) === String(v) }, lab))
    );
  } else if (type === "number") {
    input = h("input", { type: "number", value: v, step: opts.step || 1, min: opts.min, max: opts.max, oninput: (e) => onchange(e.target.value === "" ? 0 : Number(e.target.value)) });
  } else {
    input = h("input", { type, value: v ?? "", placeholder: opts.placeholder, list: opts.list, oninput: (e) => onchange(e.target.value) });
  }
  return h("label", {}, label, input, opts.hint ? h("div", { class: "hint", text: opts.hint }) : null);
}

function soundOptions(chapterId, emptyLabel = "— yok —") {
  return [["", emptyLabel], ...assetsIn(chapterId, "sound").map((a) => [a.id, `${a.label || a.id}${a.chapter_id ? "" : " (ortak)"}`])];
}

function playButton(getId) {
  return h("button", {
    class: "btn small",
    type: "button",
    title: "Dinle",
    onclick: () => {
      const a = assetById(getId());
      if (a) new Audio(urlOf(a)).play();
    },
  }, "▶");
}

// ---------- 1. Künye
function tabKunye(root) {
  const d = S.ed.data;
  d.metadata ??= {};
  d.review ??= { reviewed_by: "", reviewed_at: null };
  root.append(
    h(
      "div",
      { class: "card grid two" },
      h("label", {}, "Bölüm kodu", h("input", { value: S.ed.id, disabled: true }), h("div", { class: "hint", text: "Değiştirilemez; sonraki-düğüm bağlantıları bu kodu kullanır." })),
      field("Başlık", ["title"], { rerender: false, placeholder: "Kırık Zincir: Grup Ödevi" }),
      field("Sıra numarası", ["sort_order"], { type: "number", hint: "Bölüm listesinde ve 'Yeni oyun'da sıralama." }),
      field("Hedef kitle", ["metadata", "target_audience"], { list: "audiences", placeholder: "5. - 8. sınıf (10-14 yaş)" }),
      field("Ana tema", ["metadata", "theme"], { placeholder: "Pasif-agresif dışlama, görevi sabote etme…" }),
      field("Hedef beceri", ["metadata", "target_skill"], { placeholder: "Sınır çizme ve atılgan iletişim" })
    ),
    h("datalist", { id: "audiences" }, AUDIENCES.map((a) => h("option", { value: a }))),
    h(
      "div",
      { class: "card" },
      h("h3", { text: "Yayın ve inceleme" }),
      h(
        "div",
        { class: "grid three" },
        field("Durum", ["status"], { type: "select", rerender: true, options: Object.entries(STATUS), hint: "Oyuncular yalnızca 'Yayında' bölümleri görür." }),
        field("Rehber öğretmen (isteğe bağlı)", ["review", "reviewed_by"], { placeholder: "Ad Soyad" }),
        field("Onay tarihi (isteğe bağlı)", ["review", "reviewed_at"], { type: "date" })
      )
    ),
    h("div", { class: "card" }, field("Yazar notları", ["notes"], { type: "textarea", rows: 4, hint: "Oyunda görünmez. Fikirler, yapılacaklar, kaynaklar." })),
    h(
      "div",
      { class: "card" },
      h("h3", { text: "Temel mekanik (statlar)" }),
      h("p", { class: "muted small", text: "Bu bölümde kullanılan barlar. Başlangıç değerleri '2. Sahne Kurulumu'nda, seçeneklerin etkileri '4. Karar'da girilir." }),
      h("ul", {}, Object.entries(S.statsDef.stats).map(([k, s]) => h("li", {}, `${s.label} (${k}) — ${s.min}-${s.max}, ${s.higher_is_better ? "yüksek iyi" : "düşük iyi"}`)))
    )
  );
}

// ---------- 2. Sahne kurulumu
function tabSahne(root) {
  const id = S.ed.id;
  const d = S.ed.data;
  const ss = (d.scene_setup ??= { location: "", background_asset: "", ambient_audio: "", initial_stats: {}, characters: [] });
  const bgs = assetsIn(id, "background");
  const bg = assetById(ss.background_asset);
  const bgImg = bg && assetById(bg.meta?.image);
  root.append(
    h(
      "div",
      { class: "card grid two" },
      field("Mekân (açıklama)", ["scene_setup", "location"], { placeholder: "7/B Sınıfı - Öğle arası / grup ödevi toplantısı" }),
      h(
        "div",
        {},
        field("Arka plan görseli", ["scene_setup", "background_asset"], { type: "select", rerender: true, options: [["", "— seç —"], ...bgs.map((a) => [a.id, `${a.label || a.id}${a.chapter_id ? "" : " (ortak)"}`])] }),
        bgImg ? h("img", { class: "bg-thumb", src: urlOf(bgImg), alt: "" }) : h("div", { class: "hint", text: "Yeni mekân: Bölüm Medyası ya da Ortak kütüphane > Yeni mekân." })
      ),
      h("div", {}, h("div", { class: "row" }, h("div", { style: "flex:1" }, field("Atmosfer / ortam sesi (döngüde çalar)", ["scene_setup", "ambient_audio"], { type: "select", options: soundOptions(id) })), playButton(() => ss.ambient_audio)))
    ),
    h(
      "div",
      { class: "card" },
      h("h3", { text: "Başlangıç statları" }),
      h("div", { class: "stat-inputs" }, Object.entries(S.statsDef.stats).map(([k, s]) => field(s.label, ["scene_setup", "initial_stats", k], { type: "number", min: s.min, max: s.max })))
    )
  );

  // Karakterler
  const chars = assetsIn(id, "character");
  const list = h("div", {});
  ss.characters.forEach((c, i) => {
    const thumb = h("span", {});
    spriteThumb(c.id, thumb);
    list.append(
      h(
        "div",
        { class: "item" },
        h("div", { class: "item-head" }, h("span", { class: "row" }, thumb, h("strong", { text: c.name || c.id })), h("button", { class: "btn small danger", onclick: () => (ss.characters.splice(i, 1), markDirty(true)) }, "Kaldır")),
        h(
          "div",
          { class: "grid three" },
          field("Karakter (çizim)", ["scene_setup", "characters", i, "id"], { type: "select", rerender: true, options: [["", "— seç —"], ...chars.map((a) => [a.id, `${a.label || a.id}${a.chapter_id ? "" : " (ortak)"}`])] }),
          field("Oyunda görünen ad", ["scene_setup", "characters", i, "name"], { placeholder: "Kerem" }),
          field("Konum", ["scene_setup", "characters", i, "position"], { type: "select", options: POSITIONS.map((p) => [p, POSITION_LABELS[p]]) }),
          field("Rol", ["scene_setup", "characters", i, "role"], { list: "roles", placeholder: "bully_manipulator" }),
          h("div", { style: "grid-column: span 2" }, field("Açıklama", ["scene_setup", "characters", i, "description"], { type: "textarea", rows: 2, placeholder: "Grubun 'lideri' gibi davranan, işi başkalarına yıkıp suçu onlara atan kişi." }))
        )
      )
    );
  });
  const free = POSITIONS.find((p) => !ss.characters.some((c) => c.position === p));
  root.append(
    h(
      "div",
      { class: "card" },
      h("h3", { text: "Karakterler" }),
      h("p", { class: "muted small", text: "Oyuncunun karakteri için ID olarak 'player' kullanılır. En fazla 5 karakter (5 konum)." }),
      list,
      h("datalist", { id: "roles" }, ["protagonist", "bully_manipulator", "bully_supporter", "bystander", "ally", "teacher", "parent"].map((r) => h("option", { value: r }))),
      h(
        "button",
        {
          class: "btn",
          style: "margin-top:10px",
          disabled: !free,
          onclick: () => {
            const pick = chars.find((a) => !ss.characters.some((c) => c.id === a.id));
            ss.characters.push({ id: pick?.id || "", name: pick?.meta?.default_name || "", role: "", description: "", position: free });
            markDirty(true);
          },
        },
        "+ Karakter ekle"
      )
    )
  );
}

/** Karakterin kesilmiş çizimini küçük resim olarak ekler. */
const thumbCache = new Map();
async function spriteThumb(charId, into, height = 46) {
  const a = assetById(charId);
  const img = a && assetById(a.meta?.image);
  if (!img) return;
  const key = charId + JSON.stringify(a.meta.crop) + img.id;
  try {
    if (!thumbCache.has(key)) thumbCache.set(key, loadImage(urlOf(img)).then((im) => cutSprite(im, a.meta.crop)));
    const c = await thumbCache.get(key);
    const copy = h("canvas", { width: c.width, height: c.height });
    copy.getContext("2d").drawImage(c, 0, 0);
    copy.style.height = height + "px";
    into.replaceChildren(copy);
  } catch (e) {
    into.textContent = "⚠";
  }
}

// ---------- 3. Hikâye akışı
function tabAkis(root) {
  const id = S.ed.id;
  const d = S.ed.data;
  d.dialogue_nodes ??= [];
  const chars = d.scene_setup?.characters || [];
  const speakers = [[NARRATOR, "Anlatıcı"], ...chars.map((c) => [c.id, c.name || c.id])];
  const emos = S.emotions.map((e) => [e.id, e.label]);
  const list = h("div", {});
  d.dialogue_nodes.forEach((n, i) => {
    const words = (n.text || "").split(/\s+/).filter(Boolean).length;
    const wc = h("div", { class: "wordcount" + (words > 45 ? " long" : ""), text: `${words} kelime${words > 45 ? " (uzun; en fazla 45 önerilir)" : ""}` });
    const move = (dir) => {
      const j = i + dir;
      if (j < 0 || j >= d.dialogue_nodes.length) return;
      [d.dialogue_nodes[i], d.dialogue_nodes[j]] = [d.dialogue_nodes[j], d.dialogue_nodes[i]];
      markDirty(true);
    };
    const text = field("Metin", ["dialogue_nodes", i, "text"], { type: "textarea", rows: 3 });
    text.querySelector("textarea").addEventListener("input", (e) => {
      const w = e.target.value.split(/\s+/).filter(Boolean).length;
      wc.textContent = `${w} kelime${w > 45 ? " (uzun; en fazla 45 önerilir)" : ""}`;
      wc.className = "wordcount" + (w > 45 ? " long" : "");
    });
    list.append(
      h(
        "div",
        { class: "item" + (n.speaker === NARRATOR ? " narrator" : "") },
        h(
          "div",
          { class: "item-head" },
          h("span", { class: "code", text: "N" + String(i + 1).padStart(2, "0") }),
          h(
            "span",
            { class: "row" },
            h("button", { class: "btn small", title: "Yukarı", onclick: () => move(-1), disabled: i === 0 }, "↑"),
            h("button", { class: "btn small", title: "Aşağı", onclick: () => move(1), disabled: i === d.dialogue_nodes.length - 1 }, "↓"),
            h("button", { class: "btn small", title: "Altına ekle", onclick: () => (d.dialogue_nodes.splice(i + 1, 0, { speaker: NARRATOR, emotion: "neutral", text: "", sfx: "" }), markDirty(true)) }, "+"),
            h("button", { class: "btn small danger", title: "Sil", onclick: () => confirm("Bu satır silinsin mi?") && (d.dialogue_nodes.splice(i, 1), markDirty(true)) }, "Sil")
          )
        ),
        h(
          "div",
          { class: "node-grid" },
          field("Konuşan", ["dialogue_nodes", i, "speaker"], { type: "select", rerender: true, options: speakers }),
          field("Duygu", ["dialogue_nodes", i, "emotion"], { type: "select", options: emos }),
          h("div", {}, text, wc),
          h("div", {}, field("Ses efekti", ["dialogue_nodes", i, "sfx"], { type: "select", options: soundOptions(id) }), playButton(() => n.sfx))
        )
      )
    );
  });
  root.append(
    h(
      "div",
      { class: "card" },
      h("h3", { text: "Hikâye akışı ve çatışma" }),
      h("p", { class: "muted small", text: "Satırlar sırayla oynar. Anlatıcı satırlarında kimse öne çıkmaz. Konuşan listesi '2. Sahne Kurulumu'ndaki karakterlerden gelir." }),
      list,
      h("button", { class: "btn", style: "margin-top:10px", onclick: () => (d.dialogue_nodes.push({ speaker: NARRATOR, emotion: "neutral", text: "", sfx: "" }), markDirty(true)) }, "+ Satır ekle")
    )
  );
}

// ---------- 4. Karar ve geri bildirim
function tabKarar(root) {
  const id = S.ed.id;
  const d = S.ed.data;
  d.decision_node ??= { prompt: "", choices: [] };
  const choices = d.decision_node.choices;
  const types = S.choiceTypes.map((t) => [t.id, t.label]);
  const list = h("div", {});
  choices.forEach((o, i) => {
    o.stats_impact ??= {};
    list.append(
      h(
        "div",
        { class: "item" },
        h(
          "div",
          { class: "item-head" },
          h("span", { class: "code", text: "OPT_" + String.fromCharCode(65 + i) }),
          h("button", { class: "btn small danger", disabled: choices.length <= 2, onclick: () => confirm("Bu seçenek silinsin mi?") && (choices.splice(i, 1), markDirty(true)) }, "Sil")
        ),
        h(
          "div",
          { class: "grid two" },
          field("Oyuncu aksiyonu (butonda görünen seçim)", ["decision_node", "choices", i, "label"], { type: "textarea", rows: 2, placeholder: "Tamam, ben hallederim… (Sessiz kalıp kabul et)" }),
          field("İletişim türü", ["decision_node", "choices", i, "type"], { type: "select", options: [["", "— seç —"], ...types] }),
          field("Kısa vadeli etki", ["decision_node", "choices", i, "short_term_effect"], { type: "textarea", rows: 2, hint: "Yazar için; oyunda görünmez.", placeholder: "Anlık tartışma biter, Efe ve Kerem memnun olur." }),
          field("Uzun vadeli / mekanik etki", ["decision_node", "choices", i, "long_term_effect"], { type: "textarea", rows: 2, hint: "Yazar için; sonraki bölümlerde ne değişir.", placeholder: "2. bölümde Kerem daha fazla iş yükler." })
        ),
        h("h3", { style: "margin-top:12px", text: "Stat etkisi" }),
        h("div", { class: "stat-inputs" }, Object.entries(S.statsDef.stats).map(([k, s]) => field(`${s.label} (±)`, ["decision_node", "choices", i, "stats_impact", k], { type: "number", hint: s.higher_is_better ? "artı = iyi" : "artı = kötü" }))),
        h(
          "div",
          { class: "grid two", style: "margin-top:10px" },
          field("Açılan kilit (isteğe bağlı)", ["decision_node", "choices", i, "unlocks"], { placeholder: "Grup İçi Adalet" }),
          field("Sonraki düğüm / bölüm", ["decision_node", "choices", i, "next_node"], { list: "chapter-ids", placeholder: "CH02_TEAM_REBUILD", hint: "Yazılmış bir bölüm kodu ya da henüz yazılmamış dal adı." })
        ),
        h("h3", { style: "margin-top:12px", text: "Geri bildirim ve farkındalık" }),
        h(
          "div",
          { class: "grid two" },
          field("Sonuç (ne oldu)", ["decision_node", "choices", i, "outcome_narrative"], { type: "textarea", rows: 3 }),
          field("Farkındalık notu", ["decision_node", "choices", i, "feedback_note"], { type: "textarea", rows: 3, hint: "Suçlamadan, ne öğrendiğini anlatan cümle." }),
          h("div", { class: "row" }, h("div", { style: "flex:1" }, field("Seçilince çalan ses (yoksa varsayılan onay sesi)", ["decision_node", "choices", i, "sfx"], { type: "select", options: soundOptions(id, "— varsayılan —") })), playButton(() => o.sfx))
        )
      )
    );
  });
  root.append(
    h("div", { class: "card" }, field("Karar sorusu", ["decision_node", "prompt"], { placeholder: "Bu durumda nasıl bir tepki verirsin?" })),
    h(
      "div",
      { class: "card" },
      h("h3", { text: "Seçenekler (2-4)" }),
      list,
      h("datalist", { id: "chapter-ids" }, S.chapters.map((c) => h("option", { value: c.id }))),
      h(
        "button",
        {
          class: "btn",
          style: "margin-top:10px",
          disabled: choices.length >= 4,
          onclick: () => {
            choices.push({ label: "", type: S.choiceTypes[0]?.id || "", short_term_effect: "", long_term_effect: "", stats_impact: {}, unlocks: "", outcome_narrative: "", feedback_note: "", next_node: "", sfx: "" });
            markDirty(true);
          },
        },
        "+ Seçenek ekle"
      )
    )
  );
}

// ---------- Bölüm medyası
function tabMedya(root) {
  root.append(h("p", { class: "muted", text: `Burada yüklenenler yalnızca ${S.ed.id} bölümünde kullanılabilir. Her bölümde kullanılacak içerik için Ortak kütüphane'yi kullan.` }));
  renderLibrary(root, S.ed.id);
}

// ---------- Geçmiş
async function tabGecmis(root) {
  const { data, error } = await S.sb.from("chapter_versions").select("id,rev,saved_at,snapshot").eq("chapter_id", S.ed.id).order("rev", { ascending: false }).limit(30);
  if (error) return root.append(h("p", { class: "error", text: errText(error) }));
  if (!data.length) return root.append(h("p", { class: "muted", text: "Henüz önceki sürüm yok. Her kayıtta bir önceki hâl burada saklanır." }));
  root.append(
    h(
      "div",
      { class: "card" },
      h("h3", { text: "Önceki sürümler" }),
      h("p", { class: "muted small", text: "Bir sürümü editöre yükleyip 'Kaydet' dersen o hâle dönülür (mevcut hâl de geçmişe eklenir)." }),
      data.map((v) =>
        h(
          "div",
          { class: "item row", style: "justify-content:space-between" },
          h("span", {}, `Sürüm ${v.rev} · ${new Date(v.saved_at).toLocaleString("tr-TR")} · ${v.snapshot.title} · ${v.snapshot.dialogue_nodes.length} satır`),
          h(
            "button",
            {
              class: "btn small",
              onclick: () => {
                S.ed.data = structuredClone(v.snapshot);
                S.ed.dirty = true;
                location.hash = `#ch/${S.ed.id}/kunye`;
                toast(`Sürüm ${v.rev} editöre yüklendi. Kaydedersen geri dönülür.`);
              },
            },
            "Editöre yükle"
          )
        )
      )
    )
  );
}

// ---------- yeni bölüm
$("#new-chapter-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("#new-chapter-id").value.trim().toUpperCase();
  const title = $("#new-chapter-title").value.trim();
  if (!/^CH[0-9]{2}_[A-Z0-9_]{1,40}$/.test(id)) return toast("Bölüm kodu örnek: CH02_TENEFUS (CH + 2 rakam + _ + büyük harf)", true);
  const bg = assetsIn(null, "background")[0];
  const player = assetById("player");
  const p = {
    schema_version: 1,
    chapter_id: id,
    title,
    status: "draft",
    sort_order: S.chapters.length + 1,
    notes: "",
    review: { reviewed_by: "", reviewed_at: null },
    metadata: { target_audience: "middle_school_5_8", theme: "", target_skill: "" },
    scene_setup: {
      location: "",
      background_asset: bg?.id || "",
      ambient_audio: "",
      initial_stats: Object.fromEntries(Object.keys(S.statsDef.stats).map((k) => [k, k === "self_esteem" ? 50 : k === "stress" ? 20 : 30])),
      characters: player ? [{ id: "player", name: "Sen", role: "protagonist", description: "", position: "center_left" }] : [],
    },
    dialogue_nodes: [{ speaker: NARRATOR, emotion: "neutral", text: "Bölüm burada başlıyor…", sfx: "" }],
    decision_node: {
      prompt: "Ne yaparsın?",
      choices: ["passive", "assertive"].map((t) => ({ label: "", type: t, short_term_effect: "", long_term_effect: "", stats_impact: {}, unlocks: "", outcome_narrative: "", feedback_note: "", next_node: "", sfx: "" })),
    },
  };
  const { error } = await S.sb.rpc("save_chapter", { p: normalize(p), p_rev: 0 });
  if (error) return toast(errText(error), true);
  e.target.reset();
  await reloadData();
  location.hash = `#ch/${id}`;
  toast(`${id} oluşturuldu (taslak).`);
});

// ================================================================== kütüphane
function renderLibraryPage() {
  const main = $("#main");
  main.replaceChildren(
    h("h1", { text: "Ortak kütüphane" }),
    h("p", { class: "muted", text: "Buradaki sesler, resimler, mekânlar ve karakterler her bölümde kullanılabilir. Yalnızca bir bölüme ait içerik için o bölümün 'Bölüm Medyası' sekmesini kullan." })
  );
  renderLibrary(main, null);
}

/** scope: null = ortak, chapter_id = o bölüm */
function renderLibrary(root, scope) {
  const wrap = h("div", {});
  root.append(wrap);
  const draw = () => {
    const mine = S.assets.filter((a) => a.chapter_id === scope);
    const section = (title, type, extra) => {
      const items = mine.filter((a) => a.type === type);
      return h("div", { class: "card" }, h("div", { class: "row", style: "justify-content:space-between" }, h("h2", { text: `${title} (${items.length})` }), extra), items.length ? h("div", { class: "lib-grid" }, items.map((a) => assetCard(a, draw))) : h("p", { class: "muted small", text: "Henüz yok." }));
    };
    wrap.replaceChildren(
      uploadBox(scope, draw),
      section("Mekânlar (arka planlar)", "background", h("button", { class: "btn", onclick: () => backgroundDialog(scope, null, draw) }, "+ Yeni mekân")),
      section("Karakterler", "character", h("button", { class: "btn", onclick: () => characterDialog(scope, null, draw) }, "+ Yeni karakter")),
      section("Sesler", "sound"),
      section("Resimler (kaynak görseller)", "image")
    );
  };
  draw();
}

function uploadBox(scope, after) {
  const input = h("input", { type: "file", multiple: true, accept: "audio/ogg,audio/mpeg,audio/wav,image/png,image/jpeg,image/webp", style: "max-width:340px" });
  const log = h("div", { class: "small muted" });
  const box = h(
    "div",
    { class: "upload card" },
    h("h2", { text: "Dosya yükle" }),
    h("p", { class: "muted small", text: "Ses: .ogg, .mp3, .wav · Resim: .png (saydam zeminli en iyisi), .jpg, .webp · En fazla 15 MB. Sürükleyip bırakabilirsin." }),
    h("div", { class: "row" }, input, h("button", { class: "btn primary", onclick: () => go([...input.files]) }, "Yükle")),
    log
  );
  async function go(files) {
    if (!files.length) return toast("Önce dosya seç.", true);
    for (const f of files) {
      log.textContent = `Yükleniyor: ${f.name}…`;
      try {
        await uploadFile(f, scope);
        log.textContent = `Yüklendi: ${f.name}`;
      } catch (e) {
        toast(`${f.name}: ${errText(e)}`, true);
        log.textContent = "";
      }
    }
    await reloadData();
    after();
  }
  box.addEventListener("dragover", (e) => (e.preventDefault(), box.classList.add("drag")));
  box.addEventListener("dragleave", () => box.classList.remove("drag"));
  box.addEventListener("drop", (e) => {
    e.preventDefault();
    box.classList.remove("drag");
    go([...e.dataTransfer.files]);
  });
  return box;
}

/** Dosyayı depoya yükler ve assets'e ekler. Döner: yeni asset satırı. */
async function uploadFile(file, scope, label = null) {
  if (file.size > MAX_UPLOAD) throw new Error("Dosya 15 MB'tan büyük.");
  const kind = await sniff(file);
  if (!kind) throw new Error("Desteklenmeyen dosya türü (ses: ogg/mp3/wav, resim: png/jpg/webp).");
  const id = uniqueId(file.name, kind.type === "image" ? "img_" : "");
  const path = `${scope || "generic"}/${id}.${kind.ext}`;
  // Tarayıcının bildirdiği türe değil, içerikten tespit edilen türe güven (örn. .ogg bazen video/ogg gelir).
  const body = new Blob([file], { type: kind.mime });
  const up = await S.sb.storage.from(MEDIA_BUCKET).upload(path, body, { contentType: kind.mime, upsert: false });
  if (up.error) throw up.error;
  const row = { id, type: kind.type, chapter_id: scope, label: label || file.name.replace(/\.[^.]+$/, ""), storage_path: path, mime: kind.mime, size_bytes: file.size, meta: kind.type === "sound" ? { volume: 0.6 } : {} };
  const ins = await S.sb.from("assets").insert(row).select().single();
  if (ins.error) {
    await S.sb.storage.from(MEDIA_BUCKET).remove([path]);
    throw ins.error;
  }
  S.assets.push(ins.data);
  return ins.data;
}

function assetCard(a, redraw) {
  const thumb = h("div", { class: "thumb" });
  if (a.type === "image") thumb.append(h("img", { src: urlOf(a), alt: "", loading: "lazy" }));
  else if (a.type === "background") {
    const img = assetById(a.meta?.image);
    thumb.append(img ? h("img", { src: urlOf(img), alt: "", loading: "lazy" }) : h("span", { text: "görsel yok" }));
  } else if (a.type === "character") spriteThumb(a.id, thumb, 130);
  else if (a.type === "sound") thumb.replaceChildren(h("audio", { controls: true, preload: "none", src: urlOf(a) }));
  const label = h("input", {
    value: a.label,
    title: "Ad (değiştirip kutudan çık)",
    onchange: async (e) => {
      const { error } = await S.sb.from("assets").update({ label: e.target.value, updated_at: new Date().toISOString() }).eq("id", a.id);
      if (error) return toast(errText(error), true);
      a.label = e.target.value;
      toast("Ad güncellendi.");
    },
  });
  const extra = [];
  if (a.type === "sound")
    extra.push(
      h("label", {}, "Ses seviyesi", h("input", { type: "range", min: 0, max: 1, step: 0.05, value: a.meta?.volume ?? 0.6, onchange: (e) => updateMeta(a, { volume: Number(e.target.value) }) })),
      h("label", {}, "En fazla süre (sn, boş = tamamı)", h("input", { type: "number", min: 0, step: 0.5, value: a.meta?.max_duration ?? "", onchange: (e) => updateMeta(a, { max_duration: e.target.value ? Number(e.target.value) : undefined }) }))
    );
  if (a.type === "background") extra.push(h("button", { class: "btn small", onclick: () => backgroundDialog(a.chapter_id, a, redraw) }, "Düzenle"));
  if (a.type === "character") extra.push(h("button", { class: "btn small", onclick: () => characterDialog(a.chapter_id, a, redraw) }, "Düzenle / kırp"));
  return h(
    "div",
    { class: "asset" },
    thumb,
    label,
    h("div", { class: "row", style: "justify-content:space-between" }, h("span", { class: "id", text: a.id }), h("span", { class: `badge ${a.chapter_id ? "chapter" : "generic"}`, text: a.chapter_id || "ortak" })),
    extra,
    h(
      "div",
      { class: "row" },
      a.chapter_id ? h("button", { class: "btn small", title: "Her bölümde kullanılabilir yap", onclick: () => moveToGeneric(a, redraw) }, "Ortağa taşı") : null,
      h("button", { class: "btn small danger", onclick: () => removeAsset(a, redraw) }, "Sil")
    )
  );
}

async function updateMeta(a, patch) {
  const meta = { ...(a.meta || {}), ...patch };
  for (const k of Object.keys(meta)) if (meta[k] === undefined) delete meta[k];
  const { error } = await S.sb.from("assets").update({ meta, updated_at: new Date().toISOString() }).eq("id", a.id);
  if (error) return toast(errText(error), true);
  a.meta = meta;
  toast("Kaydedildi.");
}

async function moveToGeneric(a, redraw) {
  const { error } = await S.sb.from("assets").update({ chapter_id: null, updated_at: new Date().toISOString() }).eq("id", a.id);
  if (error) return toast(errText(error), true);
  await reloadData();
  toast(`'${a.label || a.id}' artık ortak kütüphanede.`);
  redraw();
}

/** Bir içeriğin nerelerde kullanıldığını bulur. */
async function usageOf(id) {
  const sb = S.sb;
  const [ch1, ch2, cc, dn, co] = await Promise.all([
    sb.from("chapters").select("id").eq("background_id", id),
    sb.from("chapters").select("id").eq("ambient_sound_id", id),
    sb.from("chapter_characters").select("chapter_id").eq("character_id", id),
    sb.from("dialogue_nodes").select("chapter_id,seq").eq("sfx_id", id),
    sb.from("choices").select("chapter_id,option_code").eq("sfx_id", id),
  ]);
  const out = [];
  ch1.data?.forEach((r) => out.push(`${r.id} mekânı`));
  ch2.data?.forEach((r) => out.push(`${r.id} ortam sesi`));
  cc.data?.forEach((r) => out.push(`${r.chapter_id} karakteri`));
  dn.data?.forEach((r) => out.push(`${r.chapter_id} satır ${r.seq}`));
  co.data?.forEach((r) => out.push(`${r.chapter_id} ${r.option_code}`));
  for (const a of S.assets) {
    if (a.meta?.image === id) out.push(`${a.label || a.id} (${a.type}) görseli`);
    if (a.meta?.intro_sfx === id) out.push(`${a.label || a.id} açılış sesi`);
  }
  return out;
}

async function removeAsset(a, redraw) {
  const used = await usageOf(a.id);
  if (used.length) return toast(`Silinemez, kullanılıyor: ${used.join(", ")}`, true);
  if (!confirm(`'${a.label || a.id}' silinsin mi? (Dosya depoda kalır; gerekirse geri getirilebilir.)`)) return;
  const { error } = await S.sb.from("assets").update({ deleted_at: new Date().toISOString() }).eq("id", a.id);
  if (error) return toast(errText(error), true);
  await reloadData();
  toast("Silindi.");
  redraw();
}

// ---------- diyaloglar (modal)
function modal(title, body, onSave, saveLabel = "Kaydet") {
  const err = h("p", { class: "error" });
  const close = () => back.remove();
  const save = h("button", { class: "btn primary" }, saveLabel);
  save.addEventListener("click", async () => {
    save.disabled = true;
    err.textContent = "";
    try {
      await onSave();
      close();
    } catch (e) {
      err.textContent = errText(e);
    } finally {
      save.disabled = false;
    }
  });
  const back = h("div", { class: "dialog-backdrop", onclick: (e) => e.target === back && close() }, h("div", { class: "card dialog" }, h("h2", { text: title }), body, err, h("div", { class: "row", style: "justify-content:flex-end;margin-top:12px" }, h("button", { class: "btn", onclick: close }, "Vazgeç"), save)));
  document.body.append(back);
}

/** Mevcut bir resmi seçme ya da yenisini yükleme. onPick(imageAsset) */
function imagePicker(scope, currentId, onPick) {
  const imgs = assetsIn(scope, "image");
  const sel = h("select", {}, h("option", { value: "", text: "— mevcut resimlerden seç —" }), imgs.map((i) => h("option", { value: i.id, selected: i.id === currentId }, `${i.label || i.id}${i.chapter_id ? "" : " (ortak)"}`)));
  sel.addEventListener("change", () => onPick(assetById(sel.value)));
  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp" });
  file.addEventListener("change", async () => {
    if (!file.files[0]) return;
    try {
      const a = await uploadFile(file.files[0], scope);
      sel.append(h("option", { value: a.id, selected: true }, a.label));
      sel.value = a.id;
      onPick(a);
    } catch (e) {
      toast(errText(e), true);
    }
  });
  return h("div", { class: "grid two" }, h("label", {}, "Resim", sel), h("label", {}, "…ya da yeni resim yükle", file));
}

function backgroundDialog(scope, existing, redraw) {
  const m = structuredClone(existing?.meta || { image: "", focus: "50% 50%", intro_sfx: "", positions: DEFAULT_POSITIONS });
  m.positions ??= structuredClone(DEFAULT_POSITIONS);
  const label = h("input", { value: existing?.label || "", placeholder: "Okul bahçesi - teneffüs" });
  const preview = h("div", {});
  const showPreview = () => {
    const img = assetById(m.image);
    preview.replaceChildren(img ? h("img", { class: "bg-thumb", src: urlOf(img), alt: "" }) : h("p", { class: "muted small", text: "Resim seçilmedi." }));
  };
  showPreview();
  const posTable = h(
    "table",
    { class: "small", style: "width:100%;border-collapse:collapse" },
    h("tr", {}, ["Konum", "Yatay (0-1)", "Alttan (0-1)", "Boy (0-1)"].map((t) => h("th", { style: "text-align:left", text: t }))),
    POSITIONS.map((p) =>
      h(
        "tr",
        {},
        h("td", { text: POSITION_LABELS[p] }),
        ["x", "bottom", "height"].map((k) =>
          h("td", {}, h("input", { type: "number", min: 0, max: 1, step: 0.01, value: m.positions[p]?.[k] ?? DEFAULT_POSITIONS[p][k], oninput: (e) => ((m.positions[p] ??= { ...DEFAULT_POSITIONS[p] })[k] = Number(e.target.value)) }))
        )
      )
    )
  );
  const sfxSel = h("select", {}, soundOptions(scope).map(([v, l]) => h("option", { value: v, selected: v === m.intro_sfx }, l)));
  const focus = h("input", { value: m.focus || "50% 50%" });
  modal(
    existing ? `Mekânı düzenle: ${existing.id}` : "Yeni mekân",
    h(
      "div",
      { class: "grid" },
      h("label", {}, "Ad", label),
      imagePicker(scope, m.image, (img) => ((m.image = img?.id || ""), showPreview())),
      preview,
      h("div", { class: "grid two" }, h("label", {}, "Açılış sesi (bölüm başında bir kez)", sfxSel), h("label", {}, "Odak (dar ekranda görünen kısım, örn. '45% 60%')", focus)),
      h("details", {}, h("summary", { text: "Karakter konumları (ekran oranı)" }), posTable)
    ),
    async () => {
      if (!m.image) throw new Error("Bir resim seç ya da yükle.");
      m.intro_sfx = sfxSel.value;
      m.focus = focus.value;
      if (existing) {
        const { error } = await S.sb.from("assets").update({ label: label.value, meta: m, updated_at: new Date().toISOString() }).eq("id", existing.id);
        if (error) throw error;
      } else {
        const id = uniqueId(label.value || "mekan", "bg_");
        const { error } = await S.sb.from("assets").insert({ id, type: "background", chapter_id: scope, label: label.value || id, meta: m });
        if (error) throw error;
      }
      await reloadData();
      redraw();
      if (S.ed) runValidation();
      toast("Mekân kaydedildi.");
    }
  );
}

function characterDialog(scope, existing, redraw) {
  const m = structuredClone(existing?.meta || { image: "", crop: null, default_name: "" });
  const label = h("input", { value: existing?.label || "", placeholder: "Kerem" });
  const name = h("input", { value: m.default_name || "", placeholder: "Oyunda görünen varsayılan ad" });
  const idInput = h("input", { value: existing?.id || "", placeholder: "otomatik (örn. kerem)", disabled: !!existing, title: "Bölümler karakteri bu ID ile kullanır; oyuncu için 'player'." });
  const cropBox = h("div", {});
  const preview = h("div", { class: "crop-preview" });
  const nums = ["x", "y", "w", "h"].map((k, i) => h("input", { type: "number", min: 0, step: 1, placeholder: k, style: "width:84px", value: m.crop?.[i] ?? "", oninput: () => setCropFromNums() }));
  function setCropFromNums() {
    const v = nums.map((n) => Number(n.value));
    m.crop = v.every((x, i) => Number.isFinite(x) && (i < 2 ? x >= 0 : x > 0)) && nums.every((n) => n.value !== "") ? v : null;
    drawSel();
    updatePreview();
  }
  let imgEl = null;
  let sel = null;
  function drawSel() {
    if (!imgEl || !sel) return;
    const s = imgEl.clientWidth / imgEl.naturalWidth;
    if (!m.crop) return (sel.hidden = true);
    sel.hidden = false;
    Object.assign(sel.style, { left: m.crop[0] * s + "px", top: m.crop[1] * s + "px", width: m.crop[2] * s + "px", height: m.crop[3] * s + "px" });
  }
  async function updatePreview() {
    const img = assetById(m.image);
    if (!img) return preview.replaceChildren(h("span", { class: "muted small", text: "Resim seç" }));
    try {
      const im = await loadImage(urlOf(img));
      preview.replaceChildren(cutSprite(im, m.crop));
    } catch (e) {
      preview.replaceChildren(h("span", { class: "error", text: "Önizleme yapılamadı: " + e.message }));
    }
  }
  function showCropper() {
    const img = assetById(m.image);
    if (!img) return cropBox.replaceChildren();
    imgEl = h("img", { src: urlOf(img), alt: "", crossorigin: "anonymous", draggable: "false" });
    sel = h("div", { class: "sel", hidden: true });
    const wrap = h("div", { class: "cropper" }, imgEl, sel);
    let start = null;
    const pt = (e) => {
      const r = imgEl.getBoundingClientRect();
      const s = imgEl.naturalWidth / r.width;
      return [Math.max(0, Math.min(r.width, e.clientX - r.left)) * s, Math.max(0, Math.min(r.height, e.clientY - r.top)) * s];
    };
    wrap.addEventListener("pointerdown", (e) => {
      start = pt(e);
      wrap.setPointerCapture(e.pointerId);
    });
    wrap.addEventListener("pointermove", (e) => {
      if (!start) return;
      const p = pt(e);
      m.crop = [Math.round(Math.min(start[0], p[0])), Math.round(Math.min(start[1], p[1])), Math.round(Math.abs(p[0] - start[0])), Math.round(Math.abs(p[1] - start[1]))];
      drawSel();
    });
    wrap.addEventListener("pointerup", () => {
      start = null;
      if (m.crop && (m.crop[2] < 8 || m.crop[3] < 8)) m.crop = null;
      nums.forEach((n, i) => (n.value = m.crop ? m.crop[i] : ""));
      drawSel();
      updatePreview();
    });
    imgEl.addEventListener("load", drawSel);
    cropBox.replaceChildren(h("p", { class: "muted small", text: "Karakteri fareyle (ya da parmakla) çerçevele. Resim zaten tek karakterse kırpmaya gerek yok. Açık renkli (beyaz) zemin oyunda otomatik saydam olur." }), wrap);
  }
  showCropper();
  updatePreview();
  modal(
    existing ? `Karakteri düzenle: ${existing.id}` : "Yeni karakter",
    h(
      "div",
      { class: "grid" },
      h("div", { class: "grid three" }, h("label", {}, "Ad (kütüphanede)", label), h("label", {}, "Varsayılan oyun adı", name), h("label", {}, "ID", idInput)),
      imagePicker(scope, m.image, (img) => ((m.image = img?.id || ""), (m.crop = null), nums.forEach((n) => (n.value = "")), showCropper(), updatePreview())),
      h("div", { class: "grid two" }, cropBox, h("div", {}, h("div", { class: "small", text: "Oyunda görünecek hâli" }), preview, h("div", { class: "row small", style: "margin-top:6px" }, "Kesim (px):", nums, h("button", { class: "btn small", type: "button", onclick: () => ((m.crop = null), nums.forEach((n) => (n.value = "")), drawSel(), updatePreview()) }, "Kırpma yok"))))
    ),
    async () => {
      if (!m.image) throw new Error("Bir resim seç ya da yükle.");
      m.default_name = name.value || label.value;
      if (existing) {
        const { error } = await S.sb.from("assets").update({ label: label.value, meta: m, updated_at: new Date().toISOString() }).eq("id", existing.id);
        if (error) throw error;
        thumbCache.clear();
      } else {
        const want = idInput.value.trim();
        if (want && !/^[a-z0-9_]{2,40}$/.test(want)) throw new Error("ID yalnızca küçük harf, rakam ve _ içerebilir (örn. kerem, player).");
        if (want && assetById(want)) throw new Error(`'${want}' ID'si kullanılıyor.`);
        const id = want || uniqueId(label.value || name.value || "karakter");
        const { error } = await S.sb.from("assets").insert({ id, type: "character", chapter_id: scope, label: label.value || id, meta: m });
        if (error) throw error;
      }
      await reloadData();
      redraw();
      if (S.ed) runValidation();
      toast("Karakter kaydedildi.");
    }
  );
}

// ================================================================== ayarlar
function renderSettings() {
  const p1 = h("input", { type: "password", autocomplete: "new-password", minlength: 8 });
  const p2 = h("input", { type: "password", autocomplete: "new-password", minlength: 8 });
  const log = h("div", { class: "log", hidden: true });
  $("#main").replaceChildren(
    h("h1", { text: "Ayarlar" }),
    h(
      "div",
      { class: "card" },
      h("h2", { text: "Şifre değiştir" }),
      h("p", { class: "muted small", text: "Panel herkese açık bir adreste (dureygame.surge.sh/admin) duracak. 'admin123' gibi tahmin edilebilir bir şifreyi ilk girişte değiştir." }),
      h("div", { class: "grid two" }, h("label", {}, "Yeni şifre (en az 8 karakter)", p1), h("label", {}, "Yeni şifre (tekrar)", p2)),
      h(
        "button",
        {
          class: "btn primary",
          style: "margin-top:10px",
          onclick: async () => {
            if (p1.value.length < 8) return toast("Şifre en az 8 karakter olmalı.", true);
            if (p1.value !== p2.value) return toast("Şifreler aynı değil.", true);
            const { error } = await S.sb.auth.updateUser({ password: p1.value });
            if (error) return toast(errText(error), true);
            p1.value = p2.value = "";
            toast("Şifre değiştirildi.");
          },
        },
        "Şifreyi değiştir"
      )
    ),
    h(
      "div",
      { class: "card" },
      h("h2", { text: "İlk kurulum: yerel içeriği aktar" }),
      h("p", { class: "muted small", text: "Repodaki mevcut içeriği (sınıf görseli, karakter çizimleri, sesler, data/chapters içindeki bölümler) veritabanına yükler. Yalnızca oyun yerelde çalışırken (npm run serve) çalışır. Var olan ID'ler atlanır; tekrar çalıştırmak güvenlidir." }),
      h("button", { class: "btn", onclick: () => importLocal(log) }, "Yerel içeriği aktar"),
      log
    )
  );
}

async function importLocal(log) {
  log.hidden = false;
  log.textContent = "";
  const say = (m) => ((log.textContent += m + "\n"), (log.scrollTop = log.scrollHeight));
  const root = new URL("../../", location.href).href;
  const get = async (p) => {
    const r = await fetch(root + p, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${p} okunamadı (${r.status}). Panel yerel sunucuda mı açık? (cd web && npm run serve)`);
    return r;
  };
  const res = (p) => String(p).replace(/^res:\/\//, "");
  try {
    const cat = await (await get("data/catalog/catalog.json")).json();
    const idx = await (await get("data/chapters/index.json")).json();
    const have = new Set(S.assets.map((a) => a.id));
    const uploadRes = async (path, id, type, label, meta = {}) => {
      if (have.has(id)) return say(`atlandı (var): ${id}`);
      const blob = await (await get(res(path))).blob();
      const kind = await sniff(blob);
      if (!kind) throw new Error(`${path}: tür tanınmadı`);
      const sp = `generic/${id}.${kind.ext}`;
      const up = await S.sb.storage.from(MEDIA_BUCKET).upload(sp, new Blob([blob], { type: kind.mime }), { contentType: kind.mime, upsert: true });
      if (up.error) throw up.error;
      const ins = await S.sb.from("assets").insert({ id, type, chapter_id: null, label, storage_path: sp, mime: kind.mime, size_bytes: blob.size, meta });
      if (ins.error) throw ins.error;
      have.add(id);
      say(`yüklendi: ${id} (${Math.round(blob.size / 1024)} KB)`);
    };
    const insertMeta = async (id, type, label, meta) => {
      if (have.has(id)) return say(`atlandı (var): ${id}`);
      const ins = await S.sb.from("assets").insert({ id, type, chapter_id: null, label, meta });
      if (ins.error) throw ins.error;
      have.add(id);
      say(`eklendi: ${id} (${type})`);
    };
    // 1) Resimler (mekân ve karakter kaynakları)
    const imgId = (p) => "img_" + slug(res(p).split("/").pop());
    const images = new Set([...Object.values(cat.backgrounds || {}).map((b) => b.image), ...Object.values(cat.characters || {}).map((c) => c.sprite?.image)].filter(Boolean));
    for (const p of images) await uploadRes(p, imgId(p), "image", res(p).split("/").pop());
    // 2) Sesler
    const sounds = { ...(cat.audio || {}), ...(cat.sfx || {}) };
    for (const [id, s] of Object.entries(sounds)) {
      if (!s.path) continue;
      const meta = { volume: s.volume ?? 0.6 };
      if (s.max_duration) meta.max_duration = s.max_duration;
      if (s.queue_until_unlock) meta.queue_until_unlock = true;
      await uploadRes(s.path, id, "sound", s.label || id, meta);
    }
    // 3) Mekânlar ve karakterler
    for (const [id, b] of Object.entries(cat.backgrounds || {})) await insertMeta(id, "background", b.label || id, { image: imgId(b.image), focus: b.focus, positions: b.positions, intro_sfx: b.intro_sfx || "" });
    const names = { player: "Sen", kerem: "Kerem", selin: "Selin", efe: "Efe", peer_girl: "Arkadaş" };
    for (const [id, c] of Object.entries(cat.characters || {})) await insertMeta(id, "character", c.label || names[id] || id, { image: imgId(c.sprite.image), crop: c.sprite.crop || null, default_name: names[id] || id });
    // 4) Bölümler
    await reloadData();
    for (const id of idx.chapters) {
      if (S.chapters.some((c) => c.id === id)) {
        say(`atlandı (var): bölüm ${id}`);
        continue;
      }
      const ch = await (await get(`data/chapters/${id}.json`)).json();
      ch.status = "published";
      ch.sort_order ??= S.chapters.length + 1;
      ch.notes = (ch.notes || "") + "Yerel dosyadan aktarıldı.";
      const { error } = await S.sb.rpc("save_chapter", { p: ch, p_rev: 0 });
      if (error) throw error;
      say(`bölüm aktarıldı: ${id} (yayında)`);
    }
    await reloadData();
    say("Bitti.");
    toast("Aktarım tamamlandı.");
  } catch (e) {
    say("HATA: " + errText(e));
    toast(errText(e), true);
  }
}
