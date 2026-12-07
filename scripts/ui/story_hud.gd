extends CanvasLayer
## Story HUD displaying chapter title banners and narrative text boxes.

const ChapterData = preload("res://scripts/core/chapter_data.gd")

signal replay_requested
signal continue_requested

@onready var title_container: Control = $TitleBanner
@onready var subtitle_label: Label = $TitleBanner/VBoxContainer/SubtitleLabel
@onready var title_label: Label = $TitleBanner/VBoxContainer/TitleLabel
@onready var narration_panel: PanelContainer = $NarrationMargin/NarrationPanel
@onready var narration_label: Label = $NarrationMargin/NarrationPanel/MarginContainer/VBoxContainer/NarrationLabel
@onready var replay_button: Button = $NarrationMargin/NarrationPanel/MarginContainer/VBoxContainer/ButtonsRow/ReplayButton
@onready var continue_button: Button = $NarrationMargin/NarrationPanel/MarginContainer/VBoxContainer/ButtonsRow/ContinueButton

var _banner_tween: Tween
var _narration_tween: Tween


func _ready() -> void:
	title_container.modulate.a = 0.0
	narration_panel.modulate.a = 0.0
	narration_panel.visible = false
	replay_button.pressed.connect(func() -> void: replay_requested.emit())
	continue_button.pressed.connect(func() -> void: continue_requested.emit())


func show_chapter_banner(chapter: ChapterData) -> void:
	if not chapter:
		return
	subtitle_label.text = chapter.subtitle.to_upper()
	title_label.text = chapter.title

	if _banner_tween and _banner_tween.is_valid():
		_banner_tween.kill()

	title_container.modulate.a = 0.0
	_banner_tween = create_tween()
	_banner_tween.tween_property(title_container, "modulate:a", 1.0, 0.9).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	_banner_tween.tween_interval(2.6)
	_banner_tween.tween_property(title_container, "modulate:a", 0.0, 1.0).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)


func show_narration(text: String) -> void:
	if text.is_empty():
		return
	narration_label.text = text
	narration_panel.visible = true

	if _narration_tween and _narration_tween.is_valid():
		_narration_tween.kill()

	narration_panel.modulate.a = 0.0
	_narration_tween = create_tween()
	_narration_tween.tween_property(narration_panel, "modulate:a", 1.0, 0.7).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)


func hide_narration() -> void:
	if _narration_tween and _narration_tween.is_valid():
		_narration_tween.kill()
	narration_panel.visible = false
	narration_panel.modulate.a = 0.0
