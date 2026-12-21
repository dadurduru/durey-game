// Prosedürel okul/ev eşyaları ("kit"ler). Hazır 3D model olmayan eşyalar burada basit
// parçalardan kurulur. Ölçüler metre. Görünüm referansı: assets/bizim_assets/sinif_ornek.jpeg
// Her kit: (THREE, params) => THREE.Object3D, tabanı y=0'da, önü +Z yönünde.
import * as THREE from "three";

const M = new Map();
function mat(hex, opts = {}) {
  const key = hex + JSON.stringify(opts);
  if (!M.has(key)) M.set(key, new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.8, ...opts }));
  return M.get(key);
}

export const COLORS = {
  wood: "#c89560",
  woodDark: "#9c6b3f",
  blue: "#3d5d93",
  green: "#3f7d5c",
  metalGrey: "#a9b0b6",
  white: "#f2f2ee",
  maroon: "#7d2f37",
};

function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === "string" ? mat(color, opts) : color);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function tube(len, r, color, x, y, z, axis = "y") {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat(color, { metalness: 0.4, roughness: 0.5 }));
  m.position.set(x, y, z);
  if (axis === "x") m.rotation.z = Math.PI / 2;
  if (axis === "z") m.rotation.x = Math.PI / 2;
  m.castShadow = true;
  return m;
}

/** Çift kişilik okul sırası: ahşap tabla + kitap rafı + metal boru ayaklar. params: {legs: "blue"|"green"} */
function schoolDesk(p = {}) {
  const g = new THREE.Group();
  const leg = COLORS[p.legs] || p.legs || COLORS.blue;
  const W = 1.2, D = 0.5, H = 0.76;
  g.add(box(W, 0.035, D, COLORS.wood, 0, H, 0));
  g.add(box(W - 0.08, 0.02, D - 0.12, COLORS.woodDark, 0, H - 0.14, -0.03)); // kitap rafı
  g.add(box(W - 0.08, 0.12, 0.015, COLORS.woodDark, 0, H - 0.08, -D / 2 + 0.05)); // ön panel
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.05);
    g.add(tube(H, 0.017, leg, x, H / 2, D / 2 - 0.06));
    g.add(tube(H, 0.017, leg, x, H / 2, -D / 2 + 0.06));
    g.add(tube(D - 0.12, 0.014, leg, x, 0.06, 0, "z")); // ayak altı
    g.add(tube(D - 0.12, 0.014, leg, x, H - 0.04, 0, "z"));
  }
  g.add(tube(W - 0.1, 0.012, leg, 0, 0.22, -D / 2 + 0.06, "x")); // ayaklık
  return g;
}

/** Okul sandalyesi: ahşap oturak ve sırtlık, metal çerçeve. Önü +Z (oturan +Z'ye bakar). */
function schoolChair(p = {}) {
  const g = new THREE.Group();
  const leg = COLORS[p.legs] || p.legs || COLORS.blue;
  const S = 0.4, H = 0.45;
  g.add(box(S, 0.03, S, COLORS.wood, 0, H, 0));
  g.add(box(S, 0.2, 0.025, COLORS.wood, 0, H + 0.34, -S / 2 + 0.02));
  for (const sx of [-1, 1]) {
    const x = sx * (S / 2 - 0.03);
    g.add(tube(H, 0.014, leg, x, H / 2, S / 2 - 0.04));
    g.add(tube(H + 0.44, 0.014, leg, x, (H + 0.44) / 2, -S / 2 + 0.03)); // arka ayak sırtlığa uzanır
  }
  g.add(tube(S - 0.06, 0.012, leg, 0, 0.12, S / 2 - 0.04, "x"));
  return g;
}

/** Öğretmen masası: ahşap kasa, çekmeceler. */
function teacherDesk() {
  const g = new THREE.Group();
  const W = 1.4, D = 0.7, H = 0.76;
  g.add(box(W, 0.04, D, COLORS.wood, 0, H, 0));
  g.add(box(0.45, H - 0.02, D - 0.04, COLORS.woodDark, W / 2 - 0.25, (H - 0.02) / 2, 0));
  g.add(box(0.04, H - 0.02, D - 0.04, COLORS.woodDark, -W / 2 + 0.04, (H - 0.02) / 2, 0));
  g.add(box(W - 0.1, 0.4, 0.02, COLORS.woodDark, 0, H - 0.22, -D / 2 + 0.04)); // öğrenciye bakan panel
  for (const y of [0.18, 0.42, 0.64]) g.add(box(0.12, 0.02, 0.02, "#444", W / 2 - 0.25, y, D / 2));
  return g;
}

/** Gri metal dolap (2 sütun x 3 kapak). */
function locker() {
  const g = new THREE.Group();
  const W = 0.8, H = 1.55, D = 0.45;
  g.add(box(W, H, D, "#b9bec3", 0, H / 2, 0, { metalness: 0.3, roughness: 0.55 }));
  for (let c = 0; c < 2; c++)
    for (let r = 0; r < 3; r++) {
      const x = -W / 4 + c * (W / 2);
      const y = 0.15 + r * 0.47 + 0.22;
      g.add(box(W / 2 - 0.04, 0.42, 0.01, "#c9cdd1", x, y, D / 2 + 0.005, { metalness: 0.3 }));
      g.add(box(0.02, 0.08, 0.02, "#555", x + W / 4 - 0.07, y, D / 2 + 0.02));
    }
  return g;
}

/** Beyaz kalorifer peteği. params: {width} */
function radiator(p = {}) {
  const g = new THREE.Group();
  const W = p.width || 1.2;
  const n = Math.round(W / 0.06);
  for (let i = 0; i < n; i++) g.add(box(0.035, 0.6, 0.12, COLORS.white, -W / 2 + i * (W / n), 0.42, 0));
  g.add(tube(W + 0.2, 0.02, COLORS.white, 0, 0.14, 0.03, "x"));
  return g;
}

/** Tavan floresan armatürü (tavana asılı, y=0 tavan). */
function ceilingLight() {
  const g = new THREE.Group();
  g.add(box(1.4, 0.06, 0.22, "#dfe3e6", 0, -0.03, 0));
  g.add(box(1.3, 0.02, 0.14, "#ffffff", 0, -0.065, 0, { emissive: new THREE.Color("#fffbe8"), emissiveIntensity: 1.2 }));
  return g;
}

/** Askılık + asılı montlar. params: {coats: ["#253049", ...]} */
function coatHooks(p = {}) {
  const g = new THREE.Group();
  const coats = p.coats || ["#2b3550", "#8d9399", "#cdb896"];
  const W = 1.0;
  g.add(box(W, 0.08, 0.03, COLORS.woodDark, 0, 0, 0));
  coats.forEach((c, i) => {
    const x = -W / 2 + 0.2 + i * 0.28;
    g.add(box(0.03, 0.03, 0.08, "#555", x, 0, 0.04));
    g.add(box(0.26, 0.6, 0.08, c, x, -0.33, 0.07));
    g.add(box(0.08, 0.1, 0.06, c, x, -0.02, 0.07)); // yaka/kapüşon
  });
  return g;
}

function trashBin(p = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.45, 14), mat(p.color || "#2f5fa8"));
  m.position.y = 0.225;
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

function backpack(p = {}) {
  const g = new THREE.Group();
  const c = p.color || "#3d5a80";
  g.add(box(0.3, 0.38, 0.14, c, 0, 0.19, 0));
  g.add(box(0.24, 0.16, 0.05, c, 0, 0.12, 0.09));
  g.add(box(0.2, 0.03, 0.03, "#222", 0, 0.39, 0)); // sap
  return g;
}

function book(p = {}) {
  const g = new THREE.Group();
  const open = p.open;
  if (open) {
    g.add(box(0.36, 0.015, 0.24, "#f4f1e8", 0, 0.008, 0));
    g.add(box(0.005, 0.016, 0.24, "#bbb", 0, 0.012, 0));
  } else {
    g.add(box(0.2, 0.03, 0.27, p.color || "#3e6fb0", 0, 0.015, 0));
    g.add(box(0.19, 0.026, 0.26, "#f4f1e8", 0.006, 0.015, 0));
  }
  return g;
}

function pencilCase(p = {}) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.14, 4, 8), mat(p.color || "#8a5cc0"));
  m.rotation.z = Math.PI / 2;
  m.position.y = 0.035;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

function waterBottle() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: "#bfe3f5", transparent: true, opacity: 0.6, roughness: 0.2 })
  );
  m.position.y = 0.11;
  g.add(m);
  g.add(box(0.04, 0.03, 0.04, "#2f6fbf", 0, 0.235, 0));
  return g;
}

/** Tül/kalın perde, toplu. params: {height} */
function curtain(p = {}) {
  const g = new THREE.Group();
  const H = p.height || 2.2;
  for (let i = 0; i < 5; i++) g.add(box(0.07, H, 0.05, i % 2 ? "#dcc99a" : "#e6d6ad", -0.14 + i * 0.07, H / 2, (i % 2) * 0.03));
  return g;
}

function column(p = {}) {
  const g = new THREE.Group();
  g.add(box(p.w || 0.35, p.h || 3, p.d || 0.35, p.color || "#efe3cb", 0, (p.h || 3) / 2, 0));
  return g;
}

function pottedPlant() {
  const g = new THREE.Group();
  g.add(box(0.16, 0.14, 0.16, "#b5653e", 0, 0.07, 0));
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 5), mat("#4f8f45"));
    const a = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.04, 0.22, Math.sin(a) * 0.04);
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(leaf);
  }
  return g;
}

export const KITS = {
  school_desk: schoolDesk,
  school_chair: schoolChair,
  teacher_desk: teacherDesk,
  locker,
  radiator,
  ceiling_light: ceilingLight,
  coat_hooks: coatHooks,
  trash_bin: trashBin,
  backpack,
  book,
  pencil_case: pencilCase,
  water_bottle: waterBottle,
  curtain,
  column,
  potted_plant: pottedPlant,
};

/** Kareli zemin/tavan dokusu (canvas). */
export function tileTexture({ color = "#e6dccb", line = "#cbbfa9", tiles = 1, px = 256 } = {}) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const x = c.getContext("2d");
  x.fillStyle = color;
  x.fillRect(0, 0, px, px);
  x.strokeStyle = line;
  x.lineWidth = Math.max(2, px / 128);
  const s = px / tiles;
  for (let i = 0; i <= tiles; i++) {
    x.beginPath();
    x.moveTo(i * s, 0);
    x.lineTo(i * s, px);
    x.moveTo(0, i * s);
    x.lineTo(px, i * s);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
