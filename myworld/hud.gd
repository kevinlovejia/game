extends CanvasLayer


func _ready() -> void:
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Microsoft YaHei UI", "Microsoft YaHei", "SimHei"])
	for node in find_children("*", "Label", true, false):
		node.add_theme_font_override("font", font)
