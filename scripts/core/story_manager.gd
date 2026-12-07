extends Node
## Autoload singleton managing linear chapter-by-chapter story progression.

const ChapterData = preload("res://scripts/core/chapter_data.gd")

signal chapter_started(chapter: ChapterData)
signal chapter_completed(chapter: ChapterData)
signal story_finished

const DEFAULT_CHAPTERS: Array[String] = [
	"res://data/chapters/chapter_01_bedroom.tres",
]

var chapters: Array[ChapterData] = []
var current_chapter_index: int = 0


func _ready() -> void:
	_load_default_chapters()


func _load_default_chapters() -> void:
	chapters.clear()
	for path in DEFAULT_CHAPTERS:
		if ResourceLoader.exists(path):
			var res := load(path) as ChapterData
			if res:
				chapters.append(res)


func get_current_chapter() -> ChapterData:
	if current_chapter_index >= 0 and current_chapter_index < chapters.size():
		return chapters[current_chapter_index]
	return null


func start_story() -> void:
	if chapters.is_empty():
		push_warning("StoryManager: No chapters registered.")
		return
	load_chapter(0)


func load_chapter(index: int) -> void:
	if index < 0 or index >= chapters.size():
		push_warning("StoryManager: Invalid chapter index %d" % index)
		return
	current_chapter_index = index
	var chapter := chapters[index]
	chapter_started.emit(chapter)
	if not chapter.scene_path.is_empty() and get_tree().current_scene.scene_file_path != chapter.scene_path:
		get_tree().change_scene_to_file(chapter.scene_path)


func complete_current_chapter() -> void:
	var current := get_current_chapter()
	if current:
		chapter_completed.emit(current)
	var next_index := current_chapter_index + 1
	if next_index < chapters.size():
		load_chapter(next_index)
	else:
		story_finished.emit()
