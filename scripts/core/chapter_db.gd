class_name ChapterDB
extends RefCounted
## Bölüm, katalog ve stat verilerini JSON'dan okur ve doğrular.
## Tüm hata mesajları Türkçedir ve yerini söyler (bölüm > düğüm > alan).

const CHAPTERS_DIR := "res://data/chapters/"
const CATALOG_PATH := "res://data/catalog/catalog.json"
const STATS_PATH := "res://data/stats.json"
const SCHEMA_VERSION := 1
const POSITIONS: Array[String] = ["far_left", "center_left", "center", "center_right", "far_right"]
const NARRATOR := "narrator"


static func read_json(path: String) -> Variant:
	if not FileAccess.file_exists(path):
		return null
	var text := FileAccess.get_file_as_string(path)
	var json := JSON.new()
	if json.parse(text) != OK:
		push_error("%s satır %d: JSON hatası: %s" % [path, json.get_error_line(), json.get_error_message()])
		return null
	return json.data


static func catalog() -> Dictionary:
	var d: Variant = read_json(CATALOG_PATH)
	return d if d is Dictionary else {}


static func stats_def() -> Dictionary:
	var d: Variant = read_json(STATS_PATH)
	return d if d is Dictionary else {}


## data/chapters/ altındaki tüm bölüm ID'leri (dosya adı = chapter_id).
static func list_chapter_ids() -> PackedStringArray:
	var ids := PackedStringArray()
	var dir := DirAccess.open(CHAPTERS_DIR)
	if dir == null:
		return ids
	for f in dir.get_files():
		if f.ends_with(".json") and f != "index.json":
			ids.append(f.get_basename())
	ids.sort()
	return ids


static func chapter_path(chapter_id: String) -> String:
	return CHAPTERS_DIR + chapter_id + ".json"


static func has_chapter(chapter_id: String) -> bool:
	return FileAccess.file_exists(chapter_path(chapter_id))


static func load_chapter(chapter_id: String) -> Dictionary:
	var d: Variant = read_json(chapter_path(chapter_id))
	return d if d is Dictionary else {}


## Döner: { "errors": [...], "warnings": [...] }
static func validate(ch: Dictionary, file_id: String = "") -> Dictionary:
	var errors: Array[String] = []
	var warnings: Array[String] = []
	var cat := catalog()
	var sdef: Dictionary = stats_def().get("stats", {})
	var choice_types: Dictionary = stats_def().get("choice_types", {})
	var where := file_id if file_id != "" else str(ch.get("chapter_id", "?"))

	if cat.is_empty():
		errors.append("Katalog okunamadı: %s" % CATALOG_PATH)
	if sdef.is_empty():
		errors.append("Stat tanımları okunamadı: %s" % STATS_PATH)
	if ch.is_empty():
		errors.append("%s: bölüm dosyası boş ya da okunamadı." % where)
		return {"errors": errors, "warnings": warnings}

	if int(ch.get("schema_version", 0)) != SCHEMA_VERSION:
		errors.append("%s: schema_version %d olmalı." % [where, SCHEMA_VERSION])
	var cid := str(ch.get("chapter_id", ""))
	if cid == "":
		errors.append("%s: chapter_id eksik." % where)
	elif file_id != "" and cid != file_id:
		errors.append("%s: chapter_id (%s) dosya adıyla aynı olmalı." % [where, cid])
	if str(ch.get("title", "")).strip_edges() == "":
		errors.append("%s: title (başlık) eksik." % where)

	# --- Sahne kurulumu ---
	var setup: Dictionary = ch.get("scene_setup", {})
	if setup.is_empty():
		errors.append("%s: scene_setup eksik." % where)
	var bg := str(setup.get("background_asset", ""))
	if not cat.get("backgrounds", {}).has(bg):
		errors.append("%s > sahne: '%s' mekânı katalogda yok (data/catalog/catalog.json > backgrounds)." % [where, bg])
	var amb := str(setup.get("ambient_audio", ""))
	if amb != "":
		var a: Dictionary = cat.get("audio", {}).get(amb, {})
		if a.is_empty():
			errors.append("%s > sahne: '%s' sesi katalogda yok." % [where, amb])
		elif str(a.get("path", "")) == "":
			warnings.append("%s > sahne: '%s' sesinin dosyası henüz yok, sessiz oynanacak." % [where, amb])

	var init_stats: Dictionary = setup.get("initial_stats", {})
	for k in init_stats:
		if not sdef.has(k):
			errors.append("%s > başlangıç stat: '%s' data/stats.json içinde tanımlı değil." % [where, k])
		else:
			var v := float(init_stats[k])
			if v < float(sdef[k].min) or v > float(sdef[k].max):
				errors.append("%s > başlangıç stat: '%s' = %s, %s-%s aralığında olmalı." % [where, k, v, sdef[k].min, sdef[k].max])
	for k in sdef:
		if not init_stats.has(k):
			warnings.append("%s > başlangıç stat: '%s' verilmemiş, 0'dan başlayacak." % [where, k])

	var char_ids := {}
	var used_pos := {}
	for c in setup.get("characters", []):
		var id := str(c.get("id", ""))
		if char_ids.has(id):
			errors.append("%s > karakterler: '%s' iki kez yazılmış." % [where, id])
		char_ids[id] = true
		if not cat.get("characters", {}).has(id):
			errors.append("%s > karakterler: '%s' karakteri katalogda yok." % [where, id])
		var pos := str(c.get("position", ""))
		if not POSITIONS.has(pos):
			errors.append("%s > karakterler: '%s' için konum '%s' geçersiz. Geçerli: %s" % [where, id, pos, ", ".join(POSITIONS)])
		elif used_pos.has(pos):
			errors.append("%s > karakterler: '%s' konumunda iki karakter var (%s, %s)." % [where, pos, used_pos[pos], id])
		used_pos[pos] = id
		if str(c.get("name", "")).strip_edges() == "":
			errors.append("%s > karakterler: '%s' için isim eksik." % [where, id])

	# --- Diyalog ---
	var emotions: Array = cat.get("emotions", [])
	var node_ids := {}
	var nodes: Array = ch.get("dialogue_nodes", [])
	if nodes.is_empty():
		errors.append("%s: dialogue_nodes boş." % where)
	for n in nodes:
		var nid := str(n.get("id", "?"))
		var at := "%s > %s" % [where, nid]
		if node_ids.has(nid):
			errors.append("%s: düğüm ID'si tekrar ediyor." % at)
		node_ids[nid] = true
		var sp := str(n.get("speaker", ""))
		if sp != NARRATOR and not char_ids.has(sp):
			errors.append("%s: konuşan '%s' bu bölümün karakterlerinde yok." % [at, sp])
		var emo := str(n.get("emotion", "neutral"))
		if not emotions.has(emo):
			errors.append("%s: duygu '%s' tanımlı değil. Geçerli: %s" % [at, emo, ", ".join(PackedStringArray(emotions))])
		if str(n.get("text", "")).strip_edges() == "":
			errors.append("%s: metin boş." % at)
		_check_text(str(n.get("text", "")), at, warnings)

	# --- Karar ---
	var dec: Dictionary = ch.get("decision_node", {})
	if str(dec.get("prompt", "")).strip_edges() == "":
		errors.append("%s > karar: soru (prompt) boş." % where)
	var choices: Array = dec.get("choices", [])
	if choices.size() < 2 or choices.size() > 4:
		errors.append("%s > karar: 2-4 seçenek olmalı, %d var." % [where, choices.size()])
	var opt_ids := {}
	for o in choices:
		var oid := str(o.get("id", "?"))
		var at := "%s > karar > %s" % [where, oid]
		if opt_ids.has(oid):
			errors.append("%s: seçenek ID'si tekrar ediyor." % at)
		opt_ids[oid] = true
		if not choice_types.has(str(o.get("type", ""))):
			errors.append("%s: tür '%s' geçersiz. Geçerli: %s" % [at, o.get("type", ""), ", ".join(PackedStringArray(choice_types.keys()))])
		for f in ["label", "outcome_narrative", "feedback_note", "next_node"]:
			if str(o.get(f, "")).strip_edges() == "":
				errors.append("%s: '%s' alanı boş." % [at, f])
		for k in o.get("stats_impact", {}):
			if not sdef.has(k):
				errors.append("%s: stat '%s' data/stats.json içinde tanımlı değil." % [at, k])
		var nxt := str(o.get("next_node", ""))
		if nxt != "" and not has_chapter(nxt):
			warnings.append("%s: sonraki düğüm '%s' henüz yazılmadı; bölüm sonu ekranı gösterilecek." % [at, nxt])
		_check_text(str(o.get("label", "")), at, warnings)
		_check_text(str(o.get("outcome_narrative", "")), at, warnings)

	return {"errors": errors, "warnings": warnings}


## Tüm seçimleri başlangıç statlarından itibaren uygular. Döner: { opt_id: {stat: değer} }
static func simulate(ch: Dictionary) -> Dictionary:
	var out := {}
	var init: Dictionary = ch.get("scene_setup", {}).get("initial_stats", {})
	for o in ch.get("decision_node", {}).get("choices", []):
		out[str(o.get("id"))] = apply_impact(init, o.get("stats_impact", {}))
	return out


## Stat sınırları içinde kalacak şekilde etkiyi uygular (yeni sözlük döner).
static func apply_impact(current: Dictionary, impact: Dictionary) -> Dictionary:
	var sdef: Dictionary = stats_def().get("stats", {})
	var res := current.duplicate()
	for k in sdef:
		if not res.has(k):
			res[k] = 0.0
	for k in impact:
		var v := float(res.get(k, 0.0)) + float(impact[k])
		if sdef.has(k):
			v = clampf(v, float(sdef[k].min), float(sdef[k].max))
		res[k] = v
	return res


static func _check_text(t: String, at: String, warnings: Array[String]) -> void:
	var words := t.split(" ", false).size()
	if words > 45:
		warnings.append("%s: metin %d kelime; ekranda uzun kalabilir (öneri: en fazla 45)." % [at, words])
