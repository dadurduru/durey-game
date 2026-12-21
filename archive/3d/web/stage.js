// 3D sahne: set (data/sets/*.json) + karakterler. Mantık yok; player.js yönetir.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { resPath } from "./chapter_db.js";
import { KITS, tileTexture } from "./props.js";

const ROOT = "../"; // web/ klasöründen repo köküne

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdfe6ee);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    this.clock = new THREE.Clock();
    this.loader = new GLTFLoader();
    this.gltfCache = new Map();
    this.mixers = [];
    this.actors = {}; // id -> { root, height }
    this._resize();
    window.addEventListener("resize", () => this._resize());
    this.renderer.setAnimationLoop(() => this._tick());
    this.onFrame = null;
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this._fitFov();
  }

  /** Set 16:9 için tasarlandı. Daha dar ekranda (iPad dikey, telefon) yatay görüşü korumak için dikey açıyı büyüt. */
  _fitFov() {
    const base = this.baseFov || 55;
    const design = 16 / 9;
    let fov = base;
    if (this.camera.aspect < design) {
      const t = Math.tan(THREE.MathUtils.degToRad(base / 2)) * (design / this.camera.aspect);
      fov = Math.min(85, THREE.MathUtils.radToDeg(2 * Math.atan(t)));
    }
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  _tick() {
    const dt = this.clock.getDelta();
    for (const m of this.mixers) m.update(dt);
    this.renderer.render(this.scene, this.camera);
    if (this.onFrame) this.onFrame();
  }

  async loadGltf(res) {
    const url = ROOT + resPath(res);
    if (!this.gltfCache.has(url)) this.gltfCache.set(url, this.loader.loadAsync(url));
    return this.gltfCache.get(url);
  }

  /** data/sets/<set>.json içeriğinden mekânı kurar. */
  async buildSet(set) {
    if (set.background) this.scene.background = srgb(set.background);
    const mats = {};
    for (const [name, m] of Object.entries(set.materials || {})) {
      const mat = new THREE.MeshStandardMaterial({ color: m.tile ? 0xffffff : srgb(m.color), roughness: m.roughness ?? 0.85 });
      if (m.emissive) {
        mat.emissive = srgb(m.emissive);
        mat.emissiveIntensity = 0.6;
      }
      if (m.tile) mat.userData.tile = m.tile; // kutu boyutuna göre tekrar sayısı ayarlanır
      mats[name] = mat;
    }
    for (const b of set.boxes || []) {
      let material = mats[b.material];
      if (material.userData.tile) material = this._tiledMaterial(material, b.size);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...b.size), material);
      mesh.position.set(...b.center);
      mesh.receiveShadow = true;
      mesh.castShadow = !!b.cast_shadow;
      mesh.name = b.name;
      this.scene.add(mesh);
    }

    // Referans görsellerden kesilen düz eşyalar (çerçeve, pano, pencere manzarası...)
    const images = {};
    await Promise.all(
      Object.entries(set.images || {}).map(async ([k, res]) => {
        const img = new Image();
        img.src = ROOT + resPath(res);
        await img.decode();
        images[k] = img;
      })
    );
    for (const d of set.decals || []) {
      const img = images[d.image];
      if (!img) throw new Error(`Set: '${d.image}' görseli tanımlı değil (${d.name}).`);
      const [cx, cy, cw, ch] = d.crop || [0, 0, img.naturalWidth, img.naturalHeight];
      const c = document.createElement("canvas");
      c.width = Math.min(1024, cw);
      c.height = Math.round((c.width / cw) * ch);
      c.getContext("2d").drawImage(img, cx, cy, cw, ch, 0, 0, c.width, c.height);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
      if (d.emissive) {
        face.emissive = new THREE.Color(0xffffff);
        face.emissiveMap = tex;
        face.emissiveIntensity = d.emissive;
      }
      const side = new THREE.MeshStandardMaterial({ color: srgb(d.edge_color || [0.45, 0.32, 0.2]) });
      const depth = d.depth ?? 0.02;
      // BoxGeometry yüz sırası: +x, -x, +y, -y, +z, -z  -> doku +z (ön) yüzünde
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(d.size[0], d.size[1], depth), [side, side, side, side, face, side]);
      mesh.position.set(...d.pos);
      mesh.rotation.y = THREE.MathUtils.degToRad(d.rot_y || 0);
      mesh.receiveShadow = true;
      mesh.name = d.name;
      this.scene.add(mesh);
    }

    // Prosedürel eşyalar (js/props.js)
    for (const k of set.kits || []) {
      const make = KITS[k.kit];
      if (!make) throw new Error(`Set: '${k.kit}' kiti js/props.js içinde yok (${k.name || ""}).`);
      const obj = make(k.params || {});
      obj.position.set(...k.pos);
      obj.rotation.y = THREE.MathUtils.degToRad(k.rot_y || 0);
      obj.name = k.name || k.kit;
      this.scene.add(obj);
    }
    await Promise.all(
      (set.props || []).map(async (p) => {
        const g = await this.loadGltf(p.model);
        const obj = g.scene.clone(true);
        obj.position.set(...p.pos);
        obj.rotation.y = THREE.MathUtils.degToRad(p.rot_y || 0);
        obj.scale.setScalar(p.scale || 1);
        obj.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        obj.name = p.name;
        this.scene.add(obj);
      })
    );
    for (const l of set.lights || []) {
      if (l.type === "directional") {
        const d = new THREE.DirectionalLight(srgb(l.color), l.energy * 2.2);
        const dir = new THREE.Vector3(...l.dir).normalize();
        d.position.copy(dir.clone().multiplyScalar(-10));
        d.castShadow = true;
        d.shadow.mapSize.set(2048, 2048);
        Object.assign(d.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 30 });
        d.shadow.bias = -0.0005;
        this.scene.add(d, d.target);
      } else if (l.type === "point") {
        const p = new THREE.PointLight(srgb(l.color), l.energy * 6, l.range, 1.2);
        p.position.set(...l.pos);
        this.scene.add(p);
      } else if (l.type === "ambient") {
        this.scene.add(new THREE.HemisphereLight(srgb(l.color), 0x8a7e6a, l.energy * 1.4));
      }
    }
    this.positions = set.positions || {};
    const c = set.camera;
    this.baseFov = c.fov || 55;
    this.camera.position.set(...c.eye);
    this.camera.lookAt(new THREE.Vector3(...c.target));
    this._fitFov();
  }

  _tiledMaterial(base, size) {
    const t = base.userData.tile;
    const [x, y, z] = size;
    const min = Math.min(x, y, z);
    const [u, v] = min === y ? [x, z] : min === x ? [z, y] : [x, y];
    const tex = tileTexture(t);
    tex.repeat.set(u / (t.size || 0.6), v / (t.size || 0.6));
    const m = base.clone();
    m.map = tex;
    return m;
  }

  /** Karakteri set konumuna yerleştirir, boyunu ölçekler, bekleme animasyonunu oynatır. */
  async spawnActor(id, info, position, idleRes) {
    const marker = this.positions[position];
    if (!marker) throw new Error(`Set içinde '${position}' konumu yok.`);
    const g = await this.loadGltf(info.model);
    const model = cloneSkinned(g.scene);
    if (info.skin) {
      const tex = await new THREE.TextureLoader().loadAsync(ROOT + resPath(info.skin));
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
      model.traverse((o) => {
        if (o.isMesh) o.material = mat;
      });
    }
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false; // iskeletli mesh'lerde yanlış kırpmayı önler
      }
    });
    model.updateMatrixWorld(true);
    const h = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y;
    const target = info.height_m || 1.45;
    if (h > 0.01) model.scale.multiplyScalar(target / h);

    const root = new THREE.Group();
    root.name = "Actor_" + id;
    root.position.set(...marker.pos);
    root.rotation.y = THREE.MathUtils.degToRad(marker.rot_y || 0);
    root.add(model);
    this.scene.add(root);

    // Klipler: modelin kendi dosyasında varsa onlar (Mini Characters: 32 klip), yoksa ayrı animasyon dosyası.
    let clips = g.animations || [];
    if (!clips.length && idleRes) clips = (await this.loadGltf(idleRes)).animations;
    const actor = { root, height: target, clips: {}, mixer: null, idle: null, current: null };
    if (clips.length) {
      for (const c of clips) actor.clips[c.name] = c;
      // Kenney protagonists'te ilk klip "0.Targeting Pose" (T-poz); bekleme klibini ada göre seç.
      const idle =
        clips.find((a) => /^idle$/i.test(a.name)) ||
        clips.find((a) => /idle/i.test(a.name)) ||
        clips.find((a) => !/^0[._]|targeting|^RESET$|static/i.test(a.name)) ||
        clips[0];
      actor.mixer = new THREE.AnimationMixer(model);
      actor.idle = actor.mixer.clipAction(idle);
      actor.idle.play();
      actor.idle.time = Math.random() * idle.duration;
      actor.current = actor.idle;
      actor.mixer.addEventListener("finished", () => this._backToIdle(actor));
      this.mixers.push(actor.mixer);
    }
    this.actors[id] = actor;
  }

  /** Karakterde bir klibi bir kez oynatır, sonra beklemeye döner. Klip yoksa sessizce geçer. */
  playOnce(id, clipName) {
    const a = this.actors[id];
    const clip = a && clipName && a.clips[clipName];
    if (!clip || !a.mixer) return false;
    const act = a.mixer.clipAction(clip);
    act.reset();
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = false;
    act.play();
    if (a.current && a.current !== act) a.current.crossFadeTo(act, 0.2, false);
    a.current = act;
    return true;
  }

  _backToIdle(a) {
    if (!a.idle || a.current === a.idle) return;
    a.idle.reset().play();
    a.current.crossFadeTo(a.idle, 0.25, false);
    a.current = a.idle;
  }

  /** Karakterin başının üstünün ekran konumu (piksel). Görünmüyorsa null. */
  headScreenPos(id) {
    const a = this.actors[id];
    if (!a) return null;
    const p = new THREE.Vector3(0, a.height + 0.18, 0);
    a.root.localToWorld(p);
    p.project(this.camera);
    if (p.z > 1) return null;
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }
}

function srgb(rgb) {
  return new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
}
