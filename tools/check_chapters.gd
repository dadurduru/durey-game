extends Node
## Headless bölüm kontrolü. Hata varsa 1 ile çıkar.
## Kullanım: Godot_console.exe --headless --path . res://tools/check_chapters.tscn [-- CH01_GRUP_ODEVI]
## Sahne olarak çalışır ki autoload'lar (StoryManager) oyundaki gibi yüklensin.

var _fail := false


func _ready() -> void:
	_run.call_deferred()


func _run() -> void:
	await get_tree().process_frame
	var ids := ChapterDB.list_chapter_ids()
	var args := OS.get_cmdline_user_args()
	if not args.is_empty():
		ids = PackedStringArray(args)
	if ids.is_empty():
		_err("data/chapters/ altında bölüm yok.")
	for id in ids:
		print("\n== %s ==" % id)
		var ch := ChapterDB.load_chapter(id)
		var v := ChapterDB.validate(ch, id)
		for w in v.warnings:
			print("  UYARI: ", w)
		for e in v.errors:
			_err(e)
		if not v.errors.is_empty():
			continue
		var sim := ChapterDB.simulate(ch)
		for opt in sim:
			print("  %s -> %s" % [opt, sim[opt]])
		await _check_set(ch, id)
		var n: int = ch.decision_node.choices.size()
		for i in n:
			await _autoplay(id, i)
	print("\nSONUÇ: %s" % ("HATALI" if _fail else "GEÇTİ"))
	get_tree().quit(1 if _fail else 0)


func _check_set(ch: Dictionary, id: String) -> void:
	var cat := ChapterDB.catalog()
	var scene_path: String = cat.backgrounds[ch.scene_setup.background_asset].scene
	var s := (load(scene_path) as PackedScene).instantiate()
	for c in ch.scene_setup.characters:
		if s.get_node_or_null("Positions/" + str(c.position)) == null:
			_err("%s > karakterler: '%s' konumu %s setinde yok." % [id, c.position, scene_path])
	if s.get_node_or_null("MainCamera") == null:
		_err("%s: %s setinde MainCamera yok." % [id, scene_path])
	s.free()


func _autoplay(id: String, choice_index: int) -> void:
	StoryManager.stats.clear()
	var p := (load("res://scenes/player/chapter_player.tscn") as PackedScene).instantiate() as ChapterPlayer
	if p == null:
		_err("%s: chapter_player.tscn yüklenemedi (script hatası?)." % id)
		return
	p.chapter_id_override = id
	p.chars_per_second = 0.0
	add_child(p)
	await get_tree().process_frame
	var guard := 0
	while p.state == ChapterPlayer.State.DIALOGUE and guard < 200:
		p.advance()
		guard += 1
	if p.state != ChapterPlayer.State.CHOICE:
		_err("%s: otomatik oynatma karara ulaşamadı (durum %s)." % [id, p.state])
	else:
		p.choose(choice_index)
		p.advance()
		if p.state != ChapterPlayer.State.FEEDBACK:
			_err("%s: seçim %d sonrası farkındalık notu gösterilmedi." % [id, choice_index])
		else:
			p.finish()
			var key := "%s.choice" % id
			print("  oynatma %d: %s, statlar %s" % [choice_index, StoryManager.flags.get(key, "?"), StoryManager.stats])
	p.queue_free()
	await get_tree().process_frame


func _err(msg: String) -> void:
	_fail = true
	printerr("  HATA: ", msg)
