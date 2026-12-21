extends Node
## Bölümü pencereli açar, verilen adıma kadar ilerletir ve ekran görüntüsü alır.
## Kullanım: Godot.exe --path . res://tools/screenshot.tscn -- <çıktı.png> <adım> [seçim]
##   adım: 0 = ilk diyalog, N = N. diyalog, "choice" = karar ekranı, "feedback" = not ekranı

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	var out := args[0] if args.size() > 0 else OS.get_user_data_dir() + "/shot.png"
	var step := args[1] if args.size() > 1 else "0"
	var pick := int(args[2]) if args.size() > 2 else 2
	var p := (load("res://scenes/player/chapter_player.tscn") as PackedScene).instantiate() as ChapterPlayer
	p.chars_per_second = 0.0
	add_child(p)
	await get_tree().process_frame
	if step == "choice" or step == "feedback":
		while p.state == ChapterPlayer.State.DIALOGUE:
			p.advance()
		if step == "feedback":
			p.choose(pick)
			p.advance()
	else:
		for i in int(step):
			p.advance()
	for i in 40:
		await get_tree().process_frame
	get_viewport().get_texture().get_image().save_png(out)
	print("saved ", out)
	get_tree().quit()
