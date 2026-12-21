// Veri katmanı: oyun ve yönetim paneli içeriği buradan okur.
// Kaynak: Supabase (veritabanı + dosya deposu). Supabase'e ulaşılamazsa ya da şema henüz
// kurulmadıysa oyun yerel dosyalara düşer (data/chapters, data/catalog) — böylece geliştirme bozulmaz.
import { SUPABASE_URL, SUPABASE_KEY, SUPABASE_JS, MEDIA_BUCKET } from "./config.js";

const LOCAL_ROOT = new URL("../../", import.meta.url).href; // repo kökü (yerel geliştirme)
let clientPromise = null;

/** Paylaşılan Supabase istemcisi (oturum tarayıcıda saklanır; panelde giriş yapan oyunda taslakları da görür). */
export function supabase() {
  if (!clientPromise)
    clientPromise = import(SUPABASE_JS).then(({ createClient }) =>
      createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, storageKey: "durey.auth" } })
    );
  return clientPromise;
}

export function mediaUrl(sb, storagePath) {
  return sb.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl;
}

/** Supabase hatasını Türkçe ve anlaşılır bir mesaja çevirir. */
export function errText(e) {
  if (!e) return "";
  const m = e.message || String(e);
  if (/JWT|not authorized|permission denied|42501|row-level security/i.test(m)) return "Yetki yok: yönetici olarak giriş yapmalısın.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Sunucuya ulaşılamadı (internet bağlantısını kontrol et).";
  if (/chapter_characters_chapter_id_position_key/.test(m)) return "Aynı konumda iki karakter var (2. Sahne Kurulumu).";
  if (/chapter_characters_pkey/.test(m)) return "Aynı karakter bölüme iki kez eklenmiş (2. Sahne Kurulumu).";
  if (/violates foreign key/i.test(m)) return "Seçilmemiş ya da silinmiş bir içerik var (karakter, mekân, ses ya da iletişim türü). Kırmızı hata listesine bak.";
  if (/duplicate key|already exists/i.test(m)) return "Bu ID zaten kullanılıyor.";
  if (/exceeded the maximum allowed size|Payload too large/i.test(m)) return "Dosya çok büyük (en fazla 15 MB).";
  if (/mime type .* is not supported/i.test(m)) return "Bu dosya türü yüklenemez (ses: ogg/mp3/wav, resim: png/jpg/webp).";
  if (/relation .* does not exist|Could not find the function|schema cache/i.test(m))
    return "Veritabanı henüz kurulmamış (supabase/README.md adımları).";
  return m;
}

// ------------------------------------------------------------------ katalog (oyun biçimi)

/**
 * Oyunun kullandığı katalog ve stat tanımları.
 * chapterId verilince: ortak içerik + o bölümün içeriği. null: tümü (panel).
 * @returns { catalog, statsDef, source: "supabase" | "local" }
 */
export async function loadCatalog(chapterId = null) {
  try {
    const sb = await supabase();
    let q = sb.from("assets").select("id,type,chapter_id,label,storage_path,mime,meta").is("deleted_at", null);
    if (chapterId) q = q.or(`chapter_id.is.null,chapter_id.eq.${chapterId}`);
    const [assets, stats, emotions, types] = await Promise.all([
      q,
      sb.from("stat_definitions").select("*").order("sort"),
      sb.from("emotions").select("*").order("sort"),
      sb.from("choice_types").select("*").order("sort"),
    ]);
    for (const r of [assets, stats, emotions, types]) if (r.error) throw r.error;
    if (!assets.data.length) throw new Error("Veritabanında içerik yok (ilk kurulum aktarımı yapılmamış).");
    return { catalog: buildCatalog(sb, assets.data, emotions.data), statsDef: buildStatsDef(stats.data, types.data), source: "supabase", raw: assets.data };
  } catch (e) {
    console.warn("Supabase katalog okunamadı, yerel dosyalar kullanılıyor:", errText(e));
    const [catalog, statsDef] = await Promise.all([localJson("data/catalog/catalog.json"), localJson("data/stats.json")]);
    return { catalog, statsDef, source: "local" };
  }
}

export function buildCatalog(sb, assets, emotions) {
  const byId = Object.fromEntries(assets.map((a) => [a.id, a]));
  const imageUrl = (id) => (byId[id]?.storage_path ? mediaUrl(sb, byId[id].storage_path) : "");
  const cat = { backgrounds: {}, characters: {}, audio: {}, sfx: {}, emotions: emotions.map((e) => e.id), emotion_labels: Object.fromEntries(emotions.map((e) => [e.id, e.label])) };
  for (const a of assets) {
    const m = a.meta || {};
    const scope = a.chapter_id || "generic";
    if (a.type === "background")
      cat.backgrounds[a.id] = { label: a.label, scope, image: imageUrl(m.image), image_id: m.image, focus: m.focus, positions: m.positions || {}, intro_sfx: m.intro_sfx || "" };
    else if (a.type === "character")
      cat.characters[a.id] = { label: a.label, scope, default_name: m.default_name || a.label, sprite: { image: imageUrl(m.image), image_id: m.image, crop: m.crop || null } };
    else if (a.type === "sound") {
      const s = { label: a.label, scope, path: mediaUrl(sb, a.storage_path), volume: m.volume ?? 0.6 };
      if (m.max_duration) s.max_duration = m.max_duration;
      if (m.queue_until_unlock) s.queue_until_unlock = true;
      cat.sfx[a.id] = s;
      cat.audio[a.id] = s; // her ses ortam sesi olarak da seçilebilir
    } else if (a.type === "image") {
      (cat.images ||= {})[a.id] = { label: a.label, scope, url: mediaUrl(sb, a.storage_path) };
    }
  }
  return cat;
}

export function buildStatsDef(stats, types) {
  return {
    stats: Object.fromEntries(stats.map((s) => [s.id, { label: s.label, min: s.min_value, max: s.max_value, higher_is_better: s.higher_is_better }])),
    choice_types: Object.fromEntries(types.map((t) => [t.id, t.label])),
  };
}

// ------------------------------------------------------------------ bölümler

/** Oyunun açabileceği bölüm ID'leri (oyuncu: yayındakiler; giriş yapmış yönetici: hepsi). */
export async function listChapters() {
  try {
    const sb = await supabase();
    const { data, error } = await sb.from("chapters").select("id,title,status,sort_order,rev,updated_at").order("sort_order").order("id");
    if (error) throw error;
    if (!data.length) throw new Error("Veritabanında bölüm yok.");
    return { chapters: data, source: "supabase" };
  } catch (e) {
    console.warn("Supabase bölüm listesi okunamadı, yerel dosyalar kullanılıyor:", errText(e));
    const idx = await localJson("data/chapters/index.json");
    return { chapters: idx.chapters.map((id) => ({ id, title: id, status: "published" })), source: "local" };
  }
}

export async function loadChapter(id, source = "supabase") {
  if (source === "supabase") {
    const sb = await supabase();
    const { data, error } = await sb.rpc("chapter_json", { p_id: id });
    if (error) throw new Error(errText(error));
    if (!data) throw new Error(`Bölüm '${id}' bulunamadı ya da henüz yayında değil.`);
    return data;
  }
  return localJson(`data/chapters/${id}.json`);
}

async function localJson(p) {
  const r = await fetch(LOCAL_ROOT + p, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${p} okunamadı (${r.status})`);
  return r.json();
}
