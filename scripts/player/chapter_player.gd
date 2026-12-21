class_name ChapterPlayer
extends Node3D
## Genel, veriyle çalışan bölüm oynatıcı.
## data/chapters/<id>.json dosyasını okur; seti ve karakterleri kurar,
## diyalog -> karar -> sonuç -> farkındalık notu -> bölüm sonu akışını yürütür.
## Bölüme özel kod yoktur: yeni bölüm = yeni JSON dosyası.

signal state_changed(state: State)
signal chapter_finished(chapter_id: String, option_id: String, next_node: String)

enum State { LOADING, ERROR, DIALOGUE, CHOICE, OUTCOME, FEEDBACK, END }

## Boşsa StoryManager.current_chapter_id kullanılır.
@export var chapter_id_override: String = ""
## Yazı makinesi hızı (karakter/sn). 0 = anında.
@export var chars_per_second: float = 45.0

const ACTOR_LABEL_HEIGHT := 0.35
const COLOR_GOOD := Color(0.42, 0.78, 0.52)
const COLOR_BAD := Color(0.92, 0.45, 0.38)
const COLOR_ACCENT := Color(0.98, 0.80, 0.45)

var state: State = State.LOADING
var chapter: Dictionary = {}
var chapter_id: String = ""
var validation: Dictionary = {}

var _catalog: Dictionary = {}
var _stats_def: Dictionary = {}
var _set: Node3D
var _actors: Dictionary = {}          # id -> Node3D
var _names: Dictionary = {}           # id -> görünen isim
var _node_index: int = -1
var _chosen: Dictionary = {}
var _type_tween: Tween

# UI
var _ui: CanvasLayer
var _title: Label
var _stat_bars: Dictionary = {}       # stat -> ProgressBar
var _stat_values: Dictionary = {}     # stat -> Label
var _dialog_panel: PanelContainer
var _speaker_label: Label
var _text_label: Label
var _hint_label: Label
var _choice_panel: PanelContainer
var _choice_prompt: Label
var _choice_box: VBoxContainer
var _feedback_panel: PanelContainer
var _feedback_text: Label
var _feedback_deltas: Label
var _end_panel: PanelContainer
var _end_text: Label
var _error_panel: PanelContainer
var _error_text: Label


func _ready() -> void:
	chapter_id = chapter_id_override if chapter_id_override != "" else StoryManager.current_chapter_id
	_catalog = ChapterDB.catalog()
	_stats_def = ChapterDB.stats_def().get("stats", {})
	_build_ui()

	chapter = ChapterDB.load_chapter(chapter_id)
	validation = ChapterDB.validate(chapter, chapter_id)
	for w in validation.warnings:
		push_warning(w)
	if not validation.errors.is_empty():
		_show_errors(validation.errors)
		return

	_build_set()
	_spawn_actors()
	_play_ambient()
	_init_stats()
	_show_title()
	_node_index = -1
	advance()


# ---------------------------------------------------------------- akış

## Bir sonraki adıma geçer (tıklama / boşluk). Yazı devam ediyorsa önce yazıyı tamamlar.
func advance() -> void:
	if _type_tween and _type_tween.is_running():
		_type_tween.kill()
		_text_label.visible_ratio = 1.0
		return
	match state:
		State.LOADING, State.DIALOGUE:
			_node_index += 1
			var nodes: Array = chapter.get("dialogue_nodes", [])
			if _node_index < nodes.size():
				_show_dialogue(nodes[_node_index])
			else:
				_show_choice()
		State.OUTCOME:
			_show_feedback()


## Seçenek seçer (buton ya da test). index: choices dizisindeki sıra.
func choose(index: int) -> void:
	if state != State.CHOICE:
		return
	var choices: Array = chapter.decision_node.choices
	if index < 0 or index >= choices.size():
		return
	_chosen = choices[index]
	var before := StoryManager.stats.duplicate()
	var after := ChapterDB.apply_impact(before, _chosen.get("stats_impact", {}))
	StoryManager.set_stats(after)
	StoryManager.record_choice(chapter_id, str(_chosen.id), str(_chosen.next_node))
	_update_stat_bars(true)
	_feedback_deltas.text = _format_deltas(before, after)

	_choice_panel.visible = false
	_highlight_speaker("player")
	_set_dialog("", str(_chosen.outcome_narrative))
	_set_state(State.OUTCOME)


func finish() -> void:
	if state != State.FEEDBACK:
		return
	var next := str(_chosen.get("next_node", ""))
	chapter_finished.emit(chapter_id, str(_chosen.get("id", "")), next)
	if ChapterDB.has_chapter(next):
		StoryManager.play_chapter(next)
		return
	_feedback_panel.visible = false
	_end_text.text = "Bu bölüm burada bitiyor.\n\nSonraki dal: %s\n(Bu dal henüz yazılmadı.)" % next
	_end_panel.visible = true
	_set_state(State.END)


func restart() -> void:
	StoryManager.stats.clear()
	StoryManager.play_chapter(chapter_id)


func _unhandled_input(event: InputEvent) -> void:
	if state != State.DIALOGUE and state != State.OUTCOME:
		return
	var pressed := false
	if event is InputEventMouseButton:
		pressed = event.pressed and event.button_index == MOUSE_BUTTON_LEFT
	elif event is InputEventScreenTouch:
		pressed = event.pressed
	elif event.is_action_pressed("ui_accept"):
		pressed = true
	if pressed:
		get_viewport().set_input_as_handled()
		advance()


func _set_state(s: State) -> void:
	state = s
	state_changed.emit(s)


func _show_dialogue(n: Dictionary) -> void:
	var sp := str(n.get("speaker", ChapterDB.NARRATOR))
	var who := ""
	if sp != ChapterDB.NARRATOR:
		who = _names.get(sp, sp)
	_highlight_speaker(sp)
	_set_dialog(who, str(n.get("text", "")), sp == ChapterDB.NARRATOR)
	_set_state(State.DIALOGUE)


func _show_choice() -> void:
	_dialog_panel.visible = false
	_highlight_speaker("player")
	_choice_prompt.text = str(chapter.decision_node.get("prompt", ""))
	for c in _choice_box.get_children():
		c.queue_free()
	var choices: Array = chapter.decision_node.choices
	for i in choices.size():
		var b := Button.new()
		b.text = str(choices[i].label)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size = Vector2(0, 56)
		b.add_theme_font_size_override("font_size", 20)
		b.pressed.connect(choose.bind(i))
		_choice_box.add_child(b)
	_choice_panel.visible = true
	_set_state(State.CHOICE)


func _show_feedback() -> void:
	_dialog_panel.visible = false
	_feedback_text.text = str(_chosen.get("feedback_note", ""))
	_feedback_panel.visible = true
	_set_state(State.FEEDBACK)


# ---------------------------------------------------------------- dünya

func _build_set() -> void:
	var bg: Dictionary = _catalog.backgrounds[chapter.scene_setup.background_asset]
	_set = (load(bg.scene) as PackedScene).instantiate()
	add_child(_set)


func _spawn_actors() -> void:
	var idle_anim := _load_anim(str(_catalog.get("animations", {}).get("idle", "")))
	for c in chapter.scene_setup.characters:
		var id := str(c.id)
		_names[id] = str(c.name)
		var marker := _set.get_node_or_null("Positions/" + str(c.position)) as Node3D
		if marker == null:
			push_error("%s: set içinde 'Positions/%s' noktası yok." % [chapter_id, c.position])
			continue
		var info: Dictionary = _catalog.characters[id]
		var model := (load(info.model) as PackedScene).instantiate() as Node3D
		var actor := Node3D.new()
		actor.name = "Actor_" + id
		actor.transform = marker.transform
		_set.get_node("Positions").add_child(actor)
		actor.add_child(model)
		var skin := str(info.get("skin", ""))
		if skin != "" and ResourceLoader.exists(skin):
			var m := StandardMaterial3D.new()
			m.albedo_texture = load(skin)
			m.roughness = 0.9
			_override_materials(model, m)
		var h := _measure(model).size.y
		var target := float(info.get("height_m", 1.45))
		if h > 0.01:
			model.scale = Vector3.ONE * (target / h)
		if idle_anim:
			var ap := AnimationPlayer.new()
			var lib := AnimationLibrary.new()
			lib.add_animation(&"idle", idle_anim)
			model.add_child(ap)
			ap.add_animation_library(&"", lib)
			ap.play(&"idle")
			ap.seek(randf() * idle_anim.length, true)
		var tag := Label3D.new()
		tag.text = str(c.name)
		tag.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		tag.font_size = 48
		tag.pixel_size = 0.004
		tag.outline_size = 12
		tag.modulate = COLOR_ACCENT
		tag.position = Vector3(0, target + ACTOR_LABEL_HEIGHT * 0.5, 0)
		tag.visible = false
		tag.name = "NameTag"
		actor.add_child(tag)
		_actors[id] = actor


func _override_materials(n: Node, m: Material) -> void:
	if n is MeshInstance3D:
		(n as MeshInstance3D).material_override = m
	for c in n.get_children():
		_override_materials(c, m)


func _highlight_speaker(id: String) -> void:
	for k in _actors:
		(_actors[k].get_node("NameTag") as Label3D).visible = (k == id)


func _load_anim(path: String) -> Animation:
	if path == "" or not ResourceLoader.exists(path):
		return null
	var tmp := (load(path) as PackedScene).instantiate()
	var src := _find_anim_player(tmp)
	var anim: Animation = null
	if src:
		for n in src.get_animation_list():
			if not String(n).begins_with("0_") and n != &"RESET":
				anim = src.get_animation(n).duplicate() as Animation
				anim.loop_mode = Animation.LOOP_LINEAR
				break
	tmp.free()
	return anim


func _find_anim_player(n: Node) -> AnimationPlayer:
	if n is AnimationPlayer:
		return n
	for c in n.get_children():
		var f := _find_anim_player(c)
		if f:
			return f
	return null


## Modelin kendi koordinatlarında (ölçek uygulanmadan) mesh sınır kutusu.
func _measure(root: Node3D) -> AABB:
	var acc := [AABB(), false]
	_acc_aabb(root, Transform3D.IDENTITY, acc, true)
	return acc[0]


func _acc_aabb(n: Node, xf: Transform3D, acc: Array, is_root: bool) -> void:
	var t := xf
	if n is Node3D and not is_root:
		t = xf * (n as Node3D).transform
	if n is MeshInstance3D and (n as MeshInstance3D).mesh:
		var a: AABB = t * (n as MeshInstance3D).mesh.get_aabb()
		acc[0] = a if not acc[1] else (acc[0] as AABB).merge(a)
		acc[1] = true
	for c in n.get_children():
		_acc_aabb(c, t, acc, false)


func _play_ambient() -> void:
	var amb := str(chapter.scene_setup.get("ambient_audio", ""))
	var path := str(_catalog.get("audio", {}).get(amb, {}).get("path", ""))
	if path == "" or not ResourceLoader.exists(path):
		return
	var p := AudioStreamPlayer.new()
	p.stream = load(path)
	p.volume_db = -10.0
	add_child(p)
	p.play()


func _init_stats() -> void:
	if StoryManager.stats.is_empty():
		StoryManager.set_stats(ChapterDB.apply_impact(chapter.scene_setup.get("initial_stats", {}), {}))
	_update_stat_bars(false)


# ---------------------------------------------------------------- UI

func _build_ui() -> void:
	_ui = CanvasLayer.new()
	add_child(_ui)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_ui.add_child(root)

	# Başlık
	_title = Label.new()
	_title.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_title.offset_top = 28
	_title.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title.add_theme_font_size_override("font_size", 34)
	_title.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.7))
	_title.add_theme_constant_override("shadow_offset_y", 2)
	_title.modulate.a = 0.0
	_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_title)

	# Stat barları (sol üst)
	var stats_panel := _panel()
	stats_panel.position = Vector2(20, 20)
	stats_panel.custom_minimum_size = Vector2(260, 0)
	stats_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(stats_panel)
	var sv := VBoxContainer.new()
	sv.add_theme_constant_override("separation", 6)
	stats_panel.add_child(sv)
	for k in _stats_def:
		var d: Dictionary = _stats_def[k]
		var row := HBoxContainer.new()
		var name_l := Label.new()
		name_l.text = str(d.label)
		name_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		name_l.add_theme_font_size_override("font_size", 16)
		var val_l := Label.new()
		val_l.add_theme_font_size_override("font_size", 16)
		row.add_child(name_l)
		row.add_child(val_l)
		sv.add_child(row)
		var bar := ProgressBar.new()
		bar.min_value = float(d.min)
		bar.max_value = float(d.max)
		bar.show_percentage = false
		bar.custom_minimum_size = Vector2(0, 12)
		var fill := StyleBoxFlat.new()
		fill.bg_color = COLOR_GOOD if d.higher_is_better else COLOR_BAD
		fill.set_corner_radius_all(4)
		var bgsb := StyleBoxFlat.new()
		bgsb.bg_color = Color(1, 1, 1, 0.12)
		bgsb.set_corner_radius_all(4)
		bar.add_theme_stylebox_override("fill", fill)
		bar.add_theme_stylebox_override("background", bgsb)
		sv.add_child(bar)
		_stat_bars[k] = bar
		_stat_values[k] = val_l

	# Diyalog kutusu (alt)
	_dialog_panel = _bottom_panel(root)
	_dialog_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var dv := VBoxContainer.new()
	dv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_dialog_panel.add_child(dv)
	_speaker_label = Label.new()
	_speaker_label.add_theme_font_size_override("font_size", 22)
	_speaker_label.add_theme_color_override("font_color", COLOR_ACCENT)
	dv.add_child(_speaker_label)
	_text_label = Label.new()
	_text_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_text_label.add_theme_font_size_override("font_size", 22)
	_text_label.custom_minimum_size = Vector2(0, 70)
	dv.add_child(_text_label)
	_hint_label = Label.new()
	_hint_label.text = "Devam etmek için tıkla ▸"
	_hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_hint_label.add_theme_font_size_override("font_size", 14)
	_hint_label.modulate = Color(1, 1, 1, 0.6)
	dv.add_child(_hint_label)
	_dialog_panel.visible = false

	# Karar paneli
	_choice_panel = _bottom_panel(root)
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 10)
	_choice_panel.add_child(cv)
	_choice_prompt = Label.new()
	_choice_prompt.add_theme_font_size_override("font_size", 24)
	_choice_prompt.add_theme_color_override("font_color", COLOR_ACCENT)
	_choice_prompt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	cv.add_child(_choice_prompt)
	_choice_box = VBoxContainer.new()
	_choice_box.add_theme_constant_override("separation", 8)
	cv.add_child(_choice_box)
	_choice_panel.visible = false

	# Farkındalık notu
	_feedback_panel = _bottom_panel(root)
	var fv := VBoxContainer.new()
	fv.add_theme_constant_override("separation", 10)
	_feedback_panel.add_child(fv)
	var ft := Label.new()
	ft.text = "Farkındalık Notu"
	ft.add_theme_font_size_override("font_size", 24)
	ft.add_theme_color_override("font_color", COLOR_ACCENT)
	fv.add_child(ft)
	_feedback_text = Label.new()
	_feedback_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_feedback_text.add_theme_font_size_override("font_size", 22)
	fv.add_child(_feedback_text)
	_feedback_deltas = Label.new()
	_feedback_deltas.add_theme_font_size_override("font_size", 16)
	_feedback_deltas.modulate = Color(1, 1, 1, 0.75)
	fv.add_child(_feedback_deltas)
	var fb := _button("Devam ▸")
	fb.pressed.connect(finish)
	fv.add_child(fb)
	_feedback_panel.visible = false

	# Bölüm sonu
	_end_panel = _bottom_panel(root)
	var ev := VBoxContainer.new()
	ev.add_theme_constant_override("separation", 10)
	_end_panel.add_child(ev)
	_end_text = Label.new()
	_end_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_end_text.add_theme_font_size_override("font_size", 22)
	ev.add_child(_end_text)
	var eh := HBoxContainer.new()
	eh.add_theme_constant_override("separation", 12)
	ev.add_child(eh)
	var again := _button("Tekrar Oyna")
	again.pressed.connect(restart)
	eh.add_child(again)
	var quit_b := _button("Çık")
	quit_b.pressed.connect(func() -> void: get_tree().quit())
	eh.add_child(quit_b)
	_end_panel.visible = false

	# Hata paneli
	_error_panel = _panel()
	_error_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	_error_panel.offset_left = 40
	_error_panel.offset_top = 40
	_error_panel.offset_right = -40
	_error_panel.offset_bottom = -40
	root.add_child(_error_panel)
	_error_text = Label.new()
	_error_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_error_text.add_theme_font_size_override("font_size", 18)
	_error_text.add_theme_color_override("font_color", COLOR_BAD)
	_error_panel.add_child(_error_text)
	_error_panel.visible = false


func _panel() -> PanelContainer:
	var p := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.08, 0.1, 0.16, 0.88)
	sb.border_color = Color(0.95, 0.76, 0.42, 0.6)
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(14)
	sb.set_content_margin_all(18)
	p.add_theme_stylebox_override("panel", sb)
	return p


func _bottom_panel(parent: Control) -> PanelContainer:
	var p := _panel()
	p.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	p.offset_left = 40
	p.offset_right = -40
	p.offset_bottom = -24
	p.grow_vertical = Control.GROW_DIRECTION_BEGIN
	parent.add_child(p)
	return p


func _button(text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(160, 52)
	b.add_theme_font_size_override("font_size", 20)
	return b


func _set_dialog(speaker: String, text: String, italic_narrator: bool = false) -> void:
	_speaker_label.text = speaker
	_speaker_label.visible = speaker != ""
	_text_label.text = text
	_text_label.modulate = Color(0.85, 0.88, 1.0) if italic_narrator else Color.WHITE
	_dialog_panel.visible = true
	if chars_per_second > 0.0:
		_text_label.visible_ratio = 0.0
		_type_tween = create_tween()
		_type_tween.tween_property(_text_label, "visible_ratio", 1.0, text.length() / chars_per_second)
	else:
		_text_label.visible_ratio = 1.0


func _show_title() -> void:
	_title.text = str(chapter.get("title", ""))
	var t := create_tween()
	t.tween_property(_title, "modulate:a", 1.0, 0.8)
	t.tween_interval(2.5)
	t.tween_property(_title, "modulate:a", 0.0, 1.0)


func _update_stat_bars(animate: bool) -> void:
	for k in _stat_bars:
		var v := float(StoryManager.stats.get(k, 0.0))
		var bar: ProgressBar = _stat_bars[k]
		if animate:
			create_tween().tween_property(bar, "value", v, 0.8).set_trans(Tween.TRANS_SINE)
		else:
			bar.value = v
		(_stat_values[k] as Label).text = str(int(v))


func _format_deltas(before: Dictionary, after: Dictionary) -> String:
	var parts := PackedStringArray()
	for k in _stats_def:
		var d := int(float(after.get(k, 0)) - float(before.get(k, 0)))
		if d != 0:
			parts.append("%s %s%d" % [_stats_def[k].label, "+" if d > 0 else "", d])
	return "  ·  ".join(parts)


func _show_errors(errors: Array) -> void:
	_set_state(State.ERROR)
	_error_text.text = "Bölüm açılamadı (%s):\n\n• %s" % [chapter_id, "\n• ".join(PackedStringArray(errors))]
	_error_panel.visible = true
	for e in errors:
		push_error(e)
