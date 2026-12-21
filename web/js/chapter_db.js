// Bölüm verisini doğrular ve stat etkilerini hesaplar.
// Saf modül: DOM ya da dosya sistemi kullanmaz; hem tarayıcı hem Node (tools/check.mjs) kullanır.
// scripts/core/chapter_db.gd ile aynı kurallar. Hata mesajları Türkçe ve yerini söyler.

export const SCHEMA_VERSION = 1;
export const NARRATOR = "narrator";
export const POSITIONS = ["far_left", "center_left", "center", "center_right", "far_right"];

/** "res://x" -> repo köküne göre yol ("x"). */
export function resPath(p) {
  return String(p || "").replace(/^res:\/\//, "");
}

/**
 * @param ch       bölüm JSON'u
 * @param ctx      { catalog, stats, chapterIds: Set<string>, fileId }
 * @returns        { errors: string[], warnings: string[] }
 */
export function validate(ch, ctx) {
  const errors = [];
  const warnings = [];
  const cat = ctx.catalog || {};
  const sdef = (ctx.stats && ctx.stats.stats) || {};
  const choiceTypes = (ctx.stats && ctx.stats.choice_types) || {};
  const ids = ctx.chapterIds || new Set();
  const where = ctx.fileId || (ch && ch.chapter_id) || "?";

  if (!ch || typeof ch !== "object") {
    errors.push(`${where}: bölüm dosyası boş ya da okunamadı.`);
    return { errors, warnings };
  }
  if (ch.schema_version !== SCHEMA_VERSION) errors.push(`${where}: schema_version ${SCHEMA_VERSION} olmalı.`);
  if (!ch.chapter_id) errors.push(`${where}: chapter_id eksik.`);
  else if (ctx.fileId && ch.chapter_id !== ctx.fileId)
    errors.push(`${where}: chapter_id (${ch.chapter_id}) dosya adıyla aynı olmalı.`);
  if (!str(ch.title)) errors.push(`${where}: title (başlık) eksik.`);

  // --- Sahne kurulumu ---
  const setup = ch.scene_setup || {};
  if (!ch.scene_setup) errors.push(`${where}: scene_setup eksik.`);
  const bg = setup.background_asset;
  if (!(cat.backgrounds || {})[bg])
    errors.push(`${where} > sahne: '${bg}' mekânı katalogda yok (data/catalog/catalog.json > backgrounds).`);
  if (setup.ambient_audio) {
    // Her ses ortam sesi olarak seçilebilir (veritabanı kataloğu ile aynı kural).
    const a = (cat.audio || {})[setup.ambient_audio] || (cat.sfx || {})[setup.ambient_audio];
    if (!a) errors.push(`${where} > sahne: '${setup.ambient_audio}' sesi katalogda yok.`);
    else if (!a.path) warnings.push(`${where} > sahne: '${setup.ambient_audio}' sesinin dosyası henüz yok, sessiz oynanacak.`);
  }
  const init = setup.initial_stats || {};
  for (const k of Object.keys(init)) {
    if (!sdef[k]) errors.push(`${where} > başlangıç stat: '${k}' data/stats.json içinde tanımlı değil.`);
    else if (init[k] < sdef[k].min || init[k] > sdef[k].max)
      errors.push(`${where} > başlangıç stat: '${k}' = ${init[k]}, ${sdef[k].min}-${sdef[k].max} aralığında olmalı.`);
  }
  for (const k of Object.keys(sdef))
    if (!(k in init)) warnings.push(`${where} > başlangıç stat: '${k}' verilmemiş, 0'dan başlayacak.`);

  const charIds = new Set();
  const usedPos = {};
  for (const c of setup.characters || []) {
    if (charIds.has(c.id)) errors.push(`${where} > karakterler: '${c.id}' iki kez yazılmış.`);
    charIds.add(c.id);
    if (!(cat.characters || {})[c.id]) errors.push(`${where} > karakterler: '${c.id}' karakteri katalogda yok.`);
    if (!POSITIONS.includes(c.position))
      errors.push(`${where} > karakterler: '${c.id}' için konum '${c.position}' geçersiz. Geçerli: ${POSITIONS.join(", ")}`);
    else if (usedPos[c.position])
      errors.push(`${where} > karakterler: '${c.position}' konumunda iki karakter var (${usedPos[c.position]}, ${c.id}).`);
    usedPos[c.position] = c.id;
    if (!str(c.name)) errors.push(`${where} > karakterler: '${c.id}' için isim eksik.`);
  }

  // --- Diyalog ---
  const emotions = cat.emotions || [];
  const nodeIds = new Set();
  const nodes = ch.dialogue_nodes || [];
  if (!nodes.length) errors.push(`${where}: dialogue_nodes boş.`);
  for (const n of nodes) {
    const at = `${where} > ${n.id || "?"}`;
    if (nodeIds.has(n.id)) errors.push(`${at}: düğüm ID'si tekrar ediyor.`);
    nodeIds.add(n.id);
    if (n.speaker !== NARRATOR && !charIds.has(n.speaker))
      errors.push(`${at}: konuşan '${n.speaker}' bu bölümün karakterlerinde yok.`);
    const emo = n.emotion || "neutral";
    if (!emotions.includes(emo)) errors.push(`${at}: duygu '${emo}' tanımlı değil. Geçerli: ${emotions.join(", ")}`);
    if (!str(n.text)) errors.push(`${at}: metin boş.`);
    if (n.sfx && !(cat.sfx || {})[n.sfx]) errors.push(`${at}: efekt '${n.sfx}' kütüphanede yok.`);
    checkText(n.text, at, warnings);
  }

  // --- Karar ---
  const dec = ch.decision_node || {};
  if (!str(dec.prompt)) errors.push(`${where} > karar: soru (prompt) boş.`);
  const choices = dec.choices || [];
  if (choices.length < 2 || choices.length > 4)
    errors.push(`${where} > karar: 2-4 seçenek olmalı, ${choices.length} var.`);
  const optIds = new Set();
  for (const o of choices) {
    const at = `${where} > karar > ${o.id || "?"}`;
    if (optIds.has(o.id)) errors.push(`${at}: seçenek ID'si tekrar ediyor.`);
    optIds.add(o.id);
    if (!choiceTypes[o.type])
      errors.push(`${at}: tür '${o.type}' geçersiz. Geçerli: ${Object.keys(choiceTypes).join(", ")}`);
    for (const f of ["label", "outcome_narrative", "feedback_note", "next_node"])
      if (!str(o[f])) errors.push(`${at}: '${f}' alanı boş.`);
    if (o.sfx && !(cat.sfx || {})[o.sfx]) errors.push(`${at}: efekt '${o.sfx}' kütüphanede yok.`);
    for (const k of Object.keys(o.stats_impact || {}))
      if (!sdef[k]) errors.push(`${at}: stat '${k}' data/stats.json içinde tanımlı değil.`);
    if (o.next_node && !ids.has(o.next_node))
      warnings.push(`${at}: sonraki düğüm '${o.next_node}' henüz yazılmadı; bölüm sonu ekranı gösterilecek.`);
    checkText(o.label, at, warnings);
    checkText(o.outcome_narrative, at, warnings);
  }
  return { errors, warnings };
}

/** Stat sınırları içinde kalacak şekilde etkiyi uygular (yeni nesne döner). */
export function applyImpact(current, impact, statsDef) {
  const sdef = (statsDef && statsDef.stats) || {};
  const res = { ...current };
  for (const k of Object.keys(sdef)) if (!(k in res)) res[k] = 0;
  for (const [k, d] of Object.entries(impact || {})) {
    let v = Number(res[k] || 0) + Number(d);
    if (sdef[k]) v = Math.min(sdef[k].max, Math.max(sdef[k].min, v));
    res[k] = v;
  }
  return res;
}

/** Her seçimin başlangıç statlarından sonuçlarını döner: { OPT_A: {...}, ... } */
export function simulate(ch, statsDef) {
  const out = {};
  const init = (ch.scene_setup || {}).initial_stats || {};
  for (const o of (ch.decision_node || {}).choices || []) out[o.id] = applyImpact(init, o.stats_impact, statsDef);
  return out;
}

function str(v) {
  return typeof v === "string" && v.trim() !== "";
}

function checkText(t, at, warnings) {
  const words = String(t || "").split(/\s+/).filter(Boolean).length;
  if (words > 45) warnings.push(`${at}: metin ${words} kelime; ekranda uzun kalabilir (öneri: en fazla 45).`);
}
