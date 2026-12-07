class_name ChapterBase
extends Node3D
## Base class for all linear story chapters.
## Subclasses implement chapter-specific beats and call finish_chapter() when done.

const ChapterData = preload("res://scripts/core/chapter_data.gd")

signal intro_sequence_finished

@export var chapter_data: ChapterData
@export var auto_play_intro: bool = true

var _intro_done: bool = false


func _ready() -> void:
	_on_chapter_ready()
	if auto_play_intro:
		_start_intro_sequence()


func _on_chapter_ready() -> void:
	pass


func _start_intro_sequence() -> void:
	_intro_done = false


func complete_intro_sequence() -> void:
	if _intro_done:
		return
	_intro_done = true
	_on_intro_finished()
	intro_sequence_finished.emit()


func _on_intro_finished() -> void:
	pass


func finish_chapter() -> void:
	StoryManager.complete_current_chapter()
