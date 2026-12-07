extends "res://scripts/chapters/chapter_base.gd"
## Chapter 1: Boy's bedroom opening scene (30-second PoC sequence).
## 0-10s: Camera approaches the car bed.
## 10-15.5s: The boy wakes up and gets out of bed.
## 15.5-30s: The boy walks across the room toward the doorway while the camera follows.

const KID_SKIN_TEXTURE := preload("res://assets/kenney_animated-characters-protagonists/Skins/skater-masculine.png")
const WALK_ANIM_SCENE := preload("res://assets/kenney_animated-characters-protagonists/Animations/GLB format/walk.glb")
const IDLE_ANIM_SCENE := preload("res://assets/kenney_animated-characters-protagonists/Animations/GLB format/idle.glb")

@onready var camera_anim_player: AnimationPlayer = $CameraAnimationPlayer
@onready var story_hud: CanvasLayer = $StoryHUD
@onready var kid_character: Node3D = $Room/Furniture/KidCharacter

var _kid_anim_player: AnimationPlayer


func _on_chapter_ready() -> void:
	if not chapter_data:
		chapter_data = load("res://data/chapters/chapter_01_bedroom.tres") as ChapterData

	_apply_kid_skin()
	_setup_kid_animations()
	camera_anim_player.animation_finished.connect(_on_camera_animation_finished)
	story_hud.replay_requested.connect(_on_replay_requested)
	story_hud.continue_requested.connect(_on_continue_requested)


func _apply_kid_skin() -> void:
	if not kid_character:
		return
	var mat := StandardMaterial3D.new()
	mat.albedo_texture = KID_SKIN_TEXTURE
	mat.roughness = 0.75
	_override_mesh_materials(kid_character, mat)


func _override_mesh_materials(node: Node, material: Material) -> void:
	if node is MeshInstance3D:
		(node as MeshInstance3D).material_override = material
	for child in node.get_children():
		_override_mesh_materials(child, material)


func _setup_kid_animations() -> void:
	if not kid_character:
		return
	_kid_anim_player = AnimationPlayer.new()
	_kid_anim_player.name = "KidAnimationPlayer"
	kid_character.add_child(_kid_anim_player)

	var library := AnimationLibrary.new()
	_add_animation_from_glb(library, WALK_ANIM_SCENE, &"Walk", &"Walk")
	_add_animation_from_glb(library, IDLE_ANIM_SCENE, &"Idle", &"Idle")
	_kid_anim_player.add_animation_library(&"", library)


func _add_animation_from_glb(library: AnimationLibrary, scene: PackedScene, source_name: StringName, target_name: StringName) -> void:
	if not scene:
		return
	var temp := scene.instantiate()
	var source_player := _find_animation_player(temp)
	if source_player:
		var anim_name := source_name
		if not source_player.has_animation(anim_name):
			var list := source_player.get_animation_list()
			for candidate in list:
				if candidate != &"0_Targeting Pose":
					anim_name = candidate
					break
		if source_player.has_animation(anim_name):
			var anim := source_player.get_animation(anim_name).duplicate() as Animation
			anim.loop_mode = Animation.LOOP_LINEAR
			library.add_animation(target_name, anim)
	temp.queue_free()


func _find_animation_player(node: Node) -> AnimationPlayer:
	if node is AnimationPlayer:
		return node as AnimationPlayer
	for child in node.get_children():
		var found := _find_animation_player(child)
		if found:
			return found
	return null


func play_kid_idle() -> void:
	if _kid_anim_player and _kid_anim_player.has_animation(&"Idle"):
		_kid_anim_player.play(&"Idle", 0.25)


func play_kid_walk() -> void:
	if _kid_anim_player and _kid_anim_player.has_animation(&"Walk"):
		_kid_anim_player.play(&"Walk", 0.25)


func _start_intro_sequence() -> void:
	super._start_intro_sequence()
	story_hud.hide_narration()
	if chapter_data:
		story_hud.show_chapter_banner(chapter_data)
	camera_anim_player.play(&"RESET")
	camera_anim_player.advance(0.0)
	play_kid_idle()
	camera_anim_player.play(&"camera_intro")


func _on_camera_animation_finished(anim_name: StringName) -> void:
	if anim_name == &"camera_intro":
		play_kid_idle()
		complete_intro_sequence()


func _on_intro_finished() -> void:
	if chapter_data:
		story_hud.show_narration(chapter_data.intro_narration)


func _on_replay_requested() -> void:
	_start_intro_sequence()


func _on_continue_requested() -> void:
	# PoC hook: advances to the next linear chapter once more chapters are added.
	finish_chapter()
