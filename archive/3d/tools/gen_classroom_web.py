"""Web (Three.js) sınıf setini üretir: data/sets/classroom_set.json

Görünüm referansı: assets/bizim_assets/sinif_ornek.jpeg
  - Düz eşyalar (karatahta, çerçeveler, pano, afişler, pencere manzarası) bu görselden kesilir ("decals").
  - Sıra, sandalye, dolap, kalorifer vb. web/js/props.js içindeki prosedürel kitlerle kurulur ("kits").
Ölçüler metre. Oda: x -4.5..4.5, z -6 (karatahta duvarı) .. 3, yükseklik 3.
Karakterler Positions'taki noktalarda durur ve +Z'ye (kameraya) bakar; açı derece.

Çalıştır:  python tools/gen_classroom_web.py
"""
import json
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "sets" / "classroom_set.json"
REF = "res://assets/bizim_assets/sinif_ornek.jpeg"  # 2720 x 1530 px

X, BACK, FRONT, H = 4.5, -6.0, 3.0, 3.0
BAND = 1.0  # duvar alt bandı yüksekliği

materials = {
    "floor": {"tile": {"size": 0.6, "color": "#e4dccd", "line": "#cdc2ad", "tiles": 1}},
    "ceiling": {"tile": {"size": 0.6, "color": "#eeece6", "line": "#d3cec4", "tiles": 1}},
    "wall_low": {"color": [0.91, 0.80, 0.63]},
    "wall_high": {"color": [0.96, 0.91, 0.82]},
    "rail": {"color": [0.80, 0.66, 0.47]},
}
boxes, decals, kits = [], [], []


def box(name, size, center, material, cast=False):
    boxes.append({"name": name, "size": size, "center": center, "material": material, "cast_shadow": cast})


def decal(name, crop, size, pos, rot_y=0, depth=0.02, emissive=None, edge=None):
    d = {"name": name, "image": "ref", "crop": crop, "size": size, "pos": pos, "rot_y": rot_y, "depth": depth}
    if emissive:
        d["emissive"] = emissive
    if edge:
        d["edge_color"] = edge
    decals.append(d)


def kit(kind, pos, rot_y=0, name=None, **params):
    k = {"kit": kind, "pos": pos, "rot_y": rot_y}
    if name:
        k["name"] = name
    if params:
        k["params"] = params
    kits.append(k)


# --- Oda kabuğu ---
W, D, cz = 2 * X, FRONT - BACK, (FRONT + BACK) / 2
box("Floor", [W, 0.1, D], [0, -0.05, cz], "floor")
box("Ceiling", [W, 0.1, D], [0, H + 0.05, cz], "ceiling")
for side, x in (("Left", -X), ("Right", X)):
    box(f"Wall{side}Low", [0.1, BAND, D], [x, BAND / 2, cz], "wall_low")
    box(f"Wall{side}High", [0.1, H - BAND, D], [x, BAND + (H - BAND) / 2, cz], "wall_high")
    box(f"Wall{side}Rail", [0.12, 0.04, D], [x, BAND, cz], "rail")
box("WallBackLow", [W, BAND, 0.1], [0, BAND / 2, BACK], "wall_low")
box("WallBackHigh", [W, H - BAND, 0.1], [0, BAND + (H - BAND) / 2, BACK], "wall_high")
box("WallBackRail", [W, 0.04, 0.12], [0, BAND, BACK], "rail")
box("Beam", [W, 0.25, 0.35], [0, H - 0.125, -2.5], "wall_high", cast=True)

# --- Arka duvar: karatahta, çerçeveler, pano, afişler (görselden kesit) ---
zb = BACK + 0.06
decal("Blackboard", [340, 456, 680, 346], [3.2, 1.63], [-0.6, 1.45, zb], depth=0.05, edge=[0.55, 0.57, 0.58])
decal("FrameIstiklal", [503, 279, 125, 170], [0.45, 0.61], [-1.25, 2.6, zb], depth=0.03)
decal("FrameAtaturk", [647, 275, 117, 168], [0.43, 0.62], [-0.6, 2.6, zb], depth=0.03)
decal("FrameHitabe", [781, 307, 108, 159], [0.42, 0.62], [0.05, 2.6, zb], depth=0.03)
decal("CorkBoard", [0, 435, 290, 330], [1.1, 1.25], [-3.15, 1.6, zb], depth=0.04)
decal("PosterSchedule", [1058, 513, 98, 81], [0.42, 0.35], [1.35, 2.05, zb], depth=0.005, edge=[0.9, 0.9, 0.9])
decal("PosterClub", [1172, 503, 63, 95], [0.3, 0.45], [1.85, 2.05, zb], depth=0.005, edge=[0.9, 0.9, 0.9])
kit("coat_hooks", [1.55, 1.55, BACK + 0.07], name="CoatHooks")
kit("locker", [2.75, 0, BACK + 0.3], name="Locker")
kit("potted_plant", [2.55, 1.55, BACK + 0.3])
kit("water_bottle", [2.95, 1.55, BACK + 0.3])
kit("trash_bin", [1.75, 0, BACK + 0.35], name="TrashBin")

# --- Sağ duvar: pencereler (manzara görselden), kolonlar, kalorifer, perde ---
xw = X - 0.06
decal("WindowA", [1557, 279, 456, 510], [2.0, 2.15], [xw, 1.85, -3.85], rot_y=-90, depth=0.05, emissive=0.45, edge=[0.85, 0.86, 0.86])
decal("WindowB", [2176, 204, 537, 592], [2.0, 2.15], [xw, 1.85, -1.15], rot_y=-90, depth=0.05, emissive=0.45, edge=[0.85, 0.86, 0.86])
for i, z in enumerate((-5.2, -2.5, 0.2)):
    kit("column", [X - 0.18, 0, z], name=f"Column{i}", w=0.35, h=H, d=0.4)
for i, z in enumerate((-3.85, -1.15)):
    kit("radiator", [X - 0.16, 0, z], rot_y=-90, name=f"Radiator{i}", width=1.4)
kit("curtain", [X - 0.12, 0.75, -2.95], rot_y=-90, name="Curtain", height=2.2)

# --- Tavan lambaları ---
for i, (x, z) in enumerate(((-1.8, -4.0), (1.8, -4.0), (-1.8, -0.8), (1.8, -0.8))):
    kit("ceiling_light", [x, H, z], name=f"CeilingLight{i}")

# --- Öğretmen masası (karatahtanın önünde, sol) ---
kit("teacher_desk", [-3.0, 0, -4.7], rot_y=180, name="TeacherDesk")
kit("school_chair", [-3.0, 0, -5.3], rot_y=0, name="TeacherChair", legs="#7d2f37")
kit("book", [-2.7, 0.78, -4.7], rot_y=10, color="#2e7d4f")
kit("book", [-3.3, 0.78, -4.6], rot_y=-5, open=True)

# --- Toplantı masası: iki çift sıra karşılıklı birleştirilmiş (ortada) ---
kit("school_desk", [0, 0, -2.55], 0, name="MeetDeskFront", legs="blue")
kit("school_desk", [0, 0, -3.05], 180, name="MeetDeskBack", legs="green")
# Ön taraftaki sandalyeler; arka tarafta karakterler ayakta durduğu için sandalye yok (biri kenara çekilmiş).
kit("school_chair", [-0.3, 0, -1.9], 170, legs="blue")
kit("school_chair", [0.35, 0, -1.95], 195, legs="blue")
kit("school_chair", [0.0, 0, -3.75], 0, legs="green")
kit("book", [-0.3, 0.795, -2.55], 0, open=True)
kit("book", [0.35, 0.795, -3.05], 12, color="#c4512f")
kit("pencil_case", [0.1, 0.795, -2.45], 20, color="#8a5cc0")
kit("water_bottle", [0.52, 0.795, -2.4])
kit("backpack", [0.62, 0, -1.75], 200, color="#c25b6b")

# --- Arka plan sıra dizileri (öğrenciler karatahtaya, -Z'ye bakar) ---
rows = [(-2.9, z, "blue") for z in (-3.1, -1.5, 0.1)] + [(2.9, z, "green") for z in (-4.3, -2.7, -1.1, 0.5)]
colors = ["#3e6fb0", "#c4512f", "#2e7d4f", "#d9a23a"]
for i, (x, z, legs) in enumerate(rows):
    kit("school_desk", [x, 0, z], 0, name=f"RowDesk{i}", legs=legs)
    for sx in (-0.3, 0.3):
        kit("school_chair", [x + sx, 0, z + 0.42], 180, legs=legs)
    kit("book", [x - 0.3, 0.795, z], 5 * i, open=(i % 2 == 0), color=colors[i % 4])
    if i % 3 == 1:
        kit("backpack", [x + 0.55, 0, z + 0.65], 160, color=colors[(i + 1) % 4])
    if i % 3 == 2:
        kit("pencil_case", [x + 0.25, 0.795, z + 0.05], 30, color=colors[(i + 2) % 4])

# --- Karakter konumları ---
positions = {
    "far_left": {"pos": [-1.15, 0, -2.6], "rot_y": 60},
    "center_left": {"pos": [-0.78, 0, -3.55], "rot_y": 25},
    "center": {"pos": [0.0, 0, -3.62], "rot_y": 0},
    "center_right": {"pos": [0.78, 0, -3.55], "rot_y": -25},
    "far_right": {"pos": [1.15, 0, -2.6], "rot_y": -60},
}

data = {
    "schema_version": 1,
    "_note": "tools/gen_classroom_web.py tarafından üretilir; elle düzenlemeyin.",
    "images": {"ref": REF},
    "background": [0.85, 0.9, 0.95],
    "materials": materials,
    "boxes": boxes,
    "decals": decals,
    "kits": kits,
    "props": [],
    "positions": positions,
    "lights": [
        {"type": "directional", "dir": [-0.75, -0.55, -0.25], "color": [1, 0.95, 0.85], "energy": 1.15},
        {"type": "point", "pos": [0, 2.7, -2.5], "color": [1, 0.98, 0.92], "energy": 0.6, "range": 10.0},
        {"type": "ambient", "color": [1.0, 0.97, 0.9], "energy": 1.0},
    ],
    "camera": {"eye": [0.3, 2.0, 0.9], "target": [0.0, 0.6, -3.4], "fov": 50.0},
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
print("written", OUT, "| boxes", len(boxes), "| decals", len(decals), "| kits", len(kits))
