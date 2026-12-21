// YALNIZCA TEST: Yönetim panelini Supabase olmadan denemek için sahte veri katmanı.
// tools/admin_mock.html import map ile js/data.js yerine bunu yükler. Yayına (dist) girmez.
// Gerçek data.js'teki yardımcıları (buildCatalog, errText...) aynen kullanır; yalnızca supabase() sahtedir.
// "?real" sorgusu import map anahtarıyla eşleşmez, böylece gerçek modül yüklenir (döngü olmaz).
export { errText, buildCatalog, buildStatsDef, loadCatalog, listChapters, loadChapter } from "../js/data.js?real";

const ROOT = new URL("../../", import.meta.url).href;
const db = { assets: [], chapters: [], chapter_characters: [], dialogue_nodes: [], choices: [], chapter_versions: [], stat_definitions: [], emotions: [], choice_types: [] };
const chJson = {}; // id -> bölüm JSON
const log = (...a) => (window.__mockLog ||= []).push(a);

async function seed() {
  const cat = await (await fetch(ROOT + "data/catalog/catalog.json")).json();
  const stats = await (await fetch(ROOT + "data/stats.json")).json();
  const ch = await (await fetch(ROOT + "data/chapters/CH01_GRUP_ODEVI.json")).json();
  const res = (p) => p.replace(/^res:\/\//, "");
  db.stat_definitions = Object.entries(stats.stats).map(([id, s], i) => ({ id, label: s.label, min_value: s.min, max_value: s.max, higher_is_better: s.higher_is_better, sort: i }));
  db.choice_types = Object.entries(stats.choice_types).map(([id, label], i) => ({ id, label, sort: i }));
  db.emotions = cat.emotions.map((id, i) => ({ id, label: id, sort: i }));
  const imgs = {};
  for (const b of Object.values(cat.backgrounds)) imgs[b.image] = 1;
  for (const c of Object.values(cat.characters)) imgs[c.sprite.image] = 1;
  for (const p of Object.keys(imgs)) db.assets.push({ id: "img_" + res(p).split("/").pop().replace(/\W+/g, "_"), type: "image", chapter_id: null, label: res(p).split("/").pop(), storage_path: res(p), meta: {} });
  const imgId = (p) => "img_" + res(p).split("/").pop().replace(/\W+/g, "_");
  for (const [id, b] of Object.entries(cat.backgrounds)) db.assets.push({ id, type: "background", chapter_id: null, label: b.label, meta: { image: imgId(b.image), positions: b.positions, focus: b.focus, intro_sfx: b.intro_sfx } });
  for (const [id, c] of Object.entries(cat.characters)) db.assets.push({ id, type: "character", chapter_id: null, label: id, meta: { image: imgId(c.sprite.image), crop: c.sprite.crop, default_name: id } });
  for (const [id, s] of Object.entries({ ...cat.audio, ...cat.sfx })) db.assets.push({ id, type: "sound", chapter_id: null, label: s.label, storage_path: res(s.path), meta: { volume: s.volume } });
  ch.status = "draft";
  ch.rev = 1;
  ch.review = { reviewed_by: "", reviewed_at: null };
  chJson[ch.chapter_id] = ch;
  db.chapters.push({ id: ch.chapter_id, title: ch.title, status: "draft", sort_order: 1, rev: 1 });
}
const ready = seed();

class Q {
  constructor(table) {
    this.t = table;
    this.f = [];
    this.op = "select";
  }
  select() {
    return this;
  }
  is(c, v) {
    this.f.push((r) => (r[c] ?? null) === v);
    return this;
  }
  eq(c, v) {
    this.f.push((r) => r[c] === v);
    return this;
  }
  or() {
    return this;
  }
  order() {
    return this;
  }
  limit() {
    return this;
  }
  single() {
    this.one = true;
    return this;
  }
  insert(row) {
    this.op = "insert";
    this.row = row;
    return this;
  }
  update(p) {
    this.op = "update";
    this.patch = p;
    return this;
  }
  async run() {
    await ready;
    const rows = db[this.t];
    if (!rows) return { data: null, error: { message: `relation ${this.t} does not exist` } };
    if (this.op === "insert") {
      if (rows.some((r) => r.id === this.row.id)) return { data: null, error: { message: "duplicate key value" } };
      rows.push({ ...this.row });
      log("insert", this.t, this.row.id);
      return { data: this.one ? { ...this.row } : [this.row], error: null };
    }
    const hit = rows.filter((r) => this.f.every((f) => f(r)));
    if (this.op === "update") {
      hit.forEach((r) => Object.assign(r, this.patch));
      log("update", this.t, hit.map((r) => r.id));
      return { data: hit, error: null };
    }
    return { data: this.one ? hit[0] : hit.map((r) => ({ ...r })), error: null };
  }
  then(ok, bad) {
    return this.run().then(ok, bad);
  }
}

const client = {
  from: (t) => new Q(t),
  async rpc(name, args) {
    await ready;
    if (name === "is_admin") return { data: true, error: null };
    if (name === "chapter_json") return { data: structuredClone(chJson[args.p_id] || null), error: null };
    if (name === "save_chapter") {
      const p = args.p;
      const cur = chJson[p.chapter_id];
      if (args.p_rev === 0 && cur) return { data: null, error: { message: "zaten var" } };
      if (args.p_rev !== 0 && cur.rev !== args.p_rev) return { data: null, error: { message: "değiştirildi" } };
      const rev = (cur?.rev || 0) + 1;
      if (cur) db.chapter_versions.push({ id: db.chapter_versions.length + 1, chapter_id: p.chapter_id, rev: cur.rev, saved_at: new Date().toISOString(), snapshot: cur });
      chJson[p.chapter_id] = { ...structuredClone(p), rev };
      const row = db.chapters.find((c) => c.id === p.chapter_id);
      if (row) Object.assign(row, { title: p.title, status: p.status, rev });
      else db.chapters.push({ id: p.chapter_id, title: p.title, status: p.status, sort_order: p.sort_order, rev });
      log("save_chapter", p.chapter_id, rev);
      return { data: rev, error: null };
    }
    return { data: null, error: { message: "Could not find the function " + name } };
  },
  auth: {
    getSession: async () => ({ data: { session: { user: { email: "admin@example.com" } } } }),
    signInWithPassword: async () => ({ data: { user: { email: "admin@example.com" } }, error: null }),
    signOut: async () => ({}),
    updateUser: async () => ({ error: null }),
  },
  storage: {
    from: () => ({
      getPublicUrl: (p) => ({ data: { publicUrl: ROOT + p } }),
      upload: async (p) => (log("upload", p), { error: null }),
      remove: async () => ({ error: null }),
    }),
  },
};

export async function supabase() {
  return client;
}
export function mediaUrl(sb, storagePath) {
  return sb.storage.from("media").getPublicUrl(storagePath).data.publicUrl;
}
