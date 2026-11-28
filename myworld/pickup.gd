extends Node3D

var _viewed := false


func _ready() -> void:
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Microsoft YaHei UI", "Microsoft YaHei", "SimHei"])
	$Label3D.font = font
	$Area3D.body_entered.connect(_on_body_entered)
	$Area3D.body_exited.connect(_on_body_exited)


func interact() -> void:
	_viewed = true
	var mesh: MeshInstance3D = $Mesh
	var material := mesh.get_surface_override_material(0) as StandardMaterial3D
	if material:
		material = material.duplicate() as StandardMaterial3D
		material.albedo_color = Color(0.25, 0.78, 0.4)
		mesh.set_surface_override_material(0, material)
	$Label3D.text = "已查看"
	var hint := get_node_or_null("../HUD/Hint") as Label
	if hint:
		hint.text = "你查看了金色方块"


func _on_body_entered(body: Node3D) -> void:
	if body.is_in_group("player") and body.has_method("set_nearby"):
		body.set_nearby(self)


func _on_body_exited(body: Node3D) -> void:
	if body.is_in_group("player") and body.has_method("set_nearby"):
		body.set_nearby(null)
		if _viewed:
			var hint := get_node_or_null("../HUD/Hint") as Label
			if hint:
				hint.text = "WASD 移动 · 空格跳跃 · 鼠标转向 · E 交互 · Esc 释放鼠标"
