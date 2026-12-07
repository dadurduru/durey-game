class_name ChapterData
extends Resource
## Data resource describing a single linear story chapter.

@export var chapter_id: String = "chapter_01"
@export var chapter_number: int = 1
@export var title: String = "Bölüm 1"
@export var subtitle: String = ""
@export_multiline var intro_narration: String = ""
@export_file("*.tscn") var scene_path: String = ""
