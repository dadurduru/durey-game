"""Sınıf sahne setini üretir: Godot için scenes/sets/classroom_set.tscn,
web (Three.js) için data/sets/classroom_set.json. İkisi de aynı tanımdan gelir.

Set mantık içermez: mekân geometrisi + isimli konum noktaları (Positions/*) + MainCamera.
Kenney furniture kiti yarım ölçekli olduğu için her mobilya FURN_SCALE ile büyütülür
(duvar 1.29 -> 2.58 m, sıra 0.38 -> 0.77 m).

Çalıştır:  python tools/gen_classroom_set.py
"""
import json
import math
import pathlib

FURN = "res://assets/kenney_furniture-kit/Models/GLTF format/"
FURN_SCALE = 2.0
OUT = pathlib.Path(__file__).resolve().parent.parent / "scenes" / "sets" / "classroom_set.tscn"

ROOM_X = 4.5      # oda yarı genişlik (x: -4.5..4.5)
ROOM_BACK = -6.0  # arka duvar (karatahta)
ROOM_FRONT = 3.0
WALL_H = 3.0

OUT_JSON = pathlib.Path(__file__).resolve().parent.parent / "data" / "sets" / "classroom_set.json"
web = {"materials": {}, "boxes": [], "props": [], "positions": {}, "lights": [], "camera": {}}
ext = []          # (id, path)
subs = []         # metin blokları
nodes = []        # metin blokları


def ext_id(path):
    for i, p in ext:
        if p == path:
            return i
    i = f"{len(ext) + 1}_res"
    ext.append((i, path))
    return i


def mat(name, rgb, emission=None):
    s = f'[sub_resource type="StandardMaterial3D" id="Mat_{name}"]\nalbedo_color = Color({rgb[0]}, {rgb[1]}, {rgb[2]}, 1)\nroughness = 0.85\n'
    if emission:
        s += f"emission_enabled = true\nemission = Color({emission[0]}, {emission[1]}, {emission[2]}, 1)\nemission_energy_multiplier = 0.6\n"
    subs.append(s)
    web["materials"][name] = {"color": list(rgb), "emissive": list(emission) if emission else None}


def box_mesh(name, size, matname):
    subs.append(
        f'[sub_resource type="BoxMesh" id="Box_{name}"]\nmaterial = SubResource("Mat_{matname}")\nsize = Vector3({size[0]}, {size[1]}, {size[2]})\n'
    )


def basis_y(deg, s=1.0):
    r = math.radians(deg)
    c, n = math.cos(r) * s, math.sin(r) * s
    # Godot Transform3D(xx, xy, xz, yx, yy, yz, zx, zy, zz, ox, oy, oz) sütun düzeninde basis
    return [c, 0, -n, 0, s, 0, n, 0, c]


def xform(b, o):
    # b: [x ekseni, y ekseni, z ekseni] (sütunlar). Godot .tscn satır sırası ister -> transpoz.
    rows = [b[0], b[3], b[6], b[1], b[4], b[7], b[2], b[5], b[8]]
    v = rows + list(o)
    return "Transform3D(" + ", ".join(f"{x:.6g}" for x in v) + ")"


def node(name, parent, typ=None, inst=None, b=None, o=(0, 0, 0), extra=""):
    head = f'[node name="{name}"'
    if typ:
        head += f' type="{typ}"'
    head += f' parent="{parent}"'
    if inst:
        head += f' instance=ExtResource("{ext_id(inst)}")'
    head += "]\n"
    body = ""
    if b is not None or o != (0, 0, 0):
        body += f"transform = {xform(b or basis_y(0), o)}\n"
    nodes.append(head + body + extra)


def box(name, parent, size, center, matname):
    box_mesh(name, size, matname)
    web["boxes"].append({"name": name, "size": list(size), "center": list(center), "material": matname})
    node(name, parent, "MeshInstance3D", o=center, extra=f'mesh = SubResource("Box_{name}")\n')


def furn(name, parent, model, pos, deg=0.0):
    node(name, parent, inst=FURN + model, b=basis_y(deg, FURN_SCALE), o=pos)
    web["props"].append({"name": name, "model": FURN + model, "pos": list(pos), "rot_y": deg, "scale": FURN_SCALE})


def look_at_basis(eye, target):
    fx, fy, fz = (target[i] - eye[i] for i in range(3))
    ln = math.sqrt(fx * fx + fy * fy + fz * fz)
    f = (fx / ln, fy / ln, fz / ln)
    z = (-f[0], -f[1], -f[2])  # kamera -Z'ye bakar
    up = (0, 1, 0)
    x = (up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0])
    lx = math.sqrt(sum(a * a for a in x))
    x = tuple(a / lx for a in x)
    y = (z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0])
    return [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]]


# --- Malzemeler ---
mat("floor", (0.72, 0.66, 0.56))
mat("wall_low", (0.55, 0.70, 0.60))
mat("wall_high", (0.93, 0.90, 0.82))
mat("board", (0.10, 0.24, 0.18))
mat("board_frame", (0.55, 0.40, 0.25))
mat("window", (0.70, 0.85, 0.95), emission=(0.75, 0.88, 1.0))
mat("ceiling", (0.95, 0.95, 0.93))

# --- Kök ---
nodes.append('[node name="ClassroomSet" type="Node3D"]\n')
nodes.append('[node name="WorldEnvironment" type="WorldEnvironment" parent="."]\nenvironment = SubResource("Env")\n')
node("Sun", ".", "DirectionalLight3D", b=look_at_basis((0, 0, 0), (0.6, -0.55, -0.6)), o=(0, 5, 0),
     extra="light_color = Color(1, 0.95, 0.85, 1)\nlight_energy = 1.1\nshadow_enabled = true\n")
node("RoomFill", ".", "OmniLight3D", o=(0, 2.7, -1.5), extra="light_energy = 0.8\nomni_range = 9.0\n")

# --- Oda ---
node("Room", ".", "Node3D")
W = ROOM_X * 2
D = ROOM_FRONT - ROOM_BACK
cz = (ROOM_FRONT + ROOM_BACK) / 2
box("Floor", "Room", (W, 0.1, D), (0, -0.05, cz), "floor")
box("Ceiling", "Room", (W, 0.1, D), (0, WALL_H + 0.05, cz), "ceiling")
for side, x in (("Left", -ROOM_X), ("Right", ROOM_X)):
    box(f"Wall{side}Low", "Room", (0.1, 1.2, D), (x, 0.6, cz), "wall_low")
    box(f"Wall{side}High", "Room", (0.1, WALL_H - 1.2, D), (x, 1.2 + (WALL_H - 1.2) / 2, cz), "wall_high")
box("WallBackLow", "Room", (W, 1.2, 0.1), (0, 0.6, ROOM_BACK), "wall_low")
box("WallBackHigh", "Room", (W, WALL_H - 1.2, 0.1), (0, 1.2 + (WALL_H - 1.2) / 2, ROOM_BACK), "wall_high")
# Pencereler (sol duvar) - asset yok, yer tutucu kutu
for i, z in enumerate((-4.2, -1.8, 0.6)):
    box(f"Window{i}", "Room", (0.05, 1.3, 1.6), (-ROOM_X + 0.06, 1.85, z), "window")
# Karatahta - asset yok, yer tutucu kutu
box("BoardFrame", "Room", (3.4, 1.4, 0.06), (0, 1.75, ROOM_BACK + 0.06), "board_frame")
box("Board", "Room", (3.2, 1.2, 0.05), (0, 1.75, ROOM_BACK + 0.1), "board")

# --- Toplantı masası: 4 sıra birleştirilmiş (2 x 2) ---
node("Furniture", ".", "Node3D")
dw, dd = 0.7345 * FURN_SCALE, 0.38 * FURN_SCALE
front_z = -2.0
furn("DeskA1", "Furniture", "desk.glb", (-dw, 0, front_z))
furn("DeskA2", "Furniture", "desk.glb", (0, 0, front_z))
furn("DeskB1", "Furniture", "desk.glb", (0, 0, front_z - 2 * dd), 180)
furn("DeskB2", "Furniture", "desk.glb", (dw, 0, front_z - 2 * dd), 180)
furn("Books", "Furniture", "books.glb", (-0.5, 0.77, front_z - dd), 20)
furn("Laptop", "Furniture", "laptop.glb", (0.35, 0.77, front_z - dd + 0.1), 190)

# --- Arka plan sıraları (öğrenciler tahtaya bakar) ---
for i, z in enumerate((-4.4, -2.4, -0.4)):
    for j, x in enumerate((-3.9, 2.4)):
        furn(f"RowDesk{i}{j}", "Furniture", "desk.glb", (x + dw, 0, z), 180)
        furn(f"RowChair{i}{j}a", "Furniture", "chair.glb", (x + 0.25, 0, z + 0.65), 180)
        furn(f"RowChair{i}{j}b", "Furniture", "chair.glb", (x + 0.95, 0, z + 0.65), 180)
furn("Bookcase", "Furniture", "bookcaseClosedWide.glb", (ROOM_X - 0.1, 0, -5.2), -90)
furn("Trash", "Furniture", "trashcan.glb", (ROOM_X - 0.6, 0, 1.6), 0)
furn("Plant", "Furniture", "pottedPlant.glb", (-ROOM_X + 0.3, 0, -5.6), 0)

# --- Konum noktaları (bölüm dosyasındaki "position" değerleri) ---
# Karakterler +Z yönüne bakar; açı Y ekseni etrafında derece.
node("Positions", ".", "Node3D")
positions = {
    "far_left": ((-2.0, 0, -3.0), 65),
    "center_left": ((-0.75, 0, -4.0), 10),
    "center": ((0.0, 0, -4.0), 0),
    "center_right": ((0.75, 0, -4.0), -10),
    "far_right": ((2.0, 0, -3.0), -65),
}
for name, (p, deg) in positions.items():
    node(name, "Positions", "Marker3D", b=basis_y(deg), o=p)
    web["positions"][name] = {"pos": list(p), "rot_y": deg}

# --- Kamera ---
eye, target = (0.0, 2.3, 1.4), (0.0, 0.55, -3.2)
web["camera"] = {"eye": list(eye), "target": list(target), "fov": 55.0}
web["lights"] = [
    {"type": "directional", "dir": [0.6, -0.55, -0.6], "color": [1, 0.95, 0.85], "energy": 1.1},
    {"type": "point", "pos": [0, 2.7, -1.5], "color": [1, 1, 1], "energy": 0.8, "range": 9.0},
    {"type": "ambient", "color": [0.85, 0.9, 1.0], "energy": 0.9},
]
node("MainCamera", ".", "Camera3D", b=look_at_basis(eye, target), o=eye, extra="current = true\nfov = 55.0\n")

# --- Yaz ---
env = (
    '[sub_resource type="ProceduralSkyMaterial" id="SkyMat"]\n\n'
    '[sub_resource type="Sky" id="Sky"]\nsky_material = SubResource("SkyMat")\n\n'
    '[sub_resource type="Environment" id="Env"]\nbackground_mode = 2\nsky = SubResource("Sky")\n'
    "ambient_light_source = 3\nambient_light_energy = 0.9\ntonemap_mode = 2\n"
)
out = [f"[gd_scene format=3]\n"]
out += [f'[ext_resource type="PackedScene" path="{p}" id="{i}"]\n' for i, p in ext]
out.append(env)
out += subs
out += nodes
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text("\n".join(out), encoding="utf-8")
OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
web = {"schema_version": 1, "_note": "tools/gen_classroom_set.py tarafindan uretilir, elle duzenlemeyin.", **web}
# Web seti artık tools/gen_classroom_web.py ile ayrı üretilir; burada yazılmaz.
print("written:", OUT, OUT_JSON, "| ext:", len(ext), "| node:", len(nodes))
