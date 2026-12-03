import * as THREE from "three";

const RING = [
  [0.22, -0.32],
  [0.78, -0.18],
  [1, 0.08],
  [0.94, 0.4],
  [0.58, 0.8],
  [0.2, 1],
  [-0.2, 1],
  [-0.58, 0.8],
  [-0.94, 0.4],
  [-1, 0.08],
  [-0.78, -0.18],
  [-0.22, -0.32],
];

const FACET = [
  [0.3, -0.28],
  [1, 0.02],
  [0.72, 0.72],
  [0.16, 1],
  [-0.16, 1],
  [-0.72, 0.72],
  [-1, 0.02],
  [-0.3, -0.28],
];

export const ABSOLUTE_MAX_KMH = 249;

export const CARS = [
  {
    id: "veloce",
    name: "赤霄 Veloce",
    tag: "长鼻楔形",
    flavor: "直道上最愿意往前扑。弯里要自己把车头按住，不能靠它自己回正。",
    kmh: 232,
    accel: 0.94,
    grip: 0.78,
    drift: 0.74,
    nitro: 0.82,
    color: "#c1121f",
    accent: "#f0c14a",
    rim: "#d7d2c8",
    lamp: "round",
    tail: "#ff2a3c",
    glass: "#8fb4c9",
    wing: false,
    intake: false,
    facet: false,
    env: 1.45,
    stations: [
      [-2.05, 0.48, 0.9, 0.4, 0.42, 0],
      [-1.35, 0.52, 0.98, 0.52, 0.92, 1],
      [-0.55, 0.5, 0.94, 0.5, 0.72, 1],
      [0.2, 0.44, 0.9, 0.4, 0.4, 0],
      [0.9, 0.4, 0.88, 0.34, 0.3, 0],
      [1.5, 0.38, 0.8, 0.3, 0.24, 0],
      [2.05, 0.36, 0.55, 0.22, 0.18, 0],
      [2.32, 0.34, 0.28, 0.14, 0.12, 0],
    ],
    wheelX: 0.9,
    frontZ: 1.45,
    rearZ: -1.38,
  },
  {
    id: "aeris",
    name: "银隼 Aeris",
    tag: "轻量中置",
    flavor: "转向最听话。同样的弯，它可以比别的车多留一截速度。",
    kmh: 226,
    accel: 0.8,
    grip: 0.98,
    drift: 0.58,
    nitro: 0.9,
    color: "#e7edf2",
    accent: "#14c4c4",
    rim: "#9aa3ad",
    lamp: "slit",
    tail: "#ff5530",
    glass: "#b7d4e2",
    wing: true,
    intake: true,
    facet: false,
    env: 1.7,
    stations: [
      [-2.15, 0.46, 0.96, 0.36, 0.4, 0],
      [-1.4, 0.48, 1.02, 0.4, 0.46, 0],
      [-0.55, 0.46, 0.96, 0.38, 0.42, 0],
      [0.15, 0.5, 0.9, 0.5, 0.86, 1],
      [0.8, 0.54, 0.86, 0.58, 1, 1],
      [1.35, 0.48, 0.82, 0.46, 0.7, 1],
      [1.85, 0.4, 0.62, 0.28, 0.28, 0],
      [2.12, 0.36, 0.3, 0.16, 0.14, 0],
    ],
    wheelX: 0.94,
    frontZ: 1.35,
    rearZ: -1.45,
  },
  {
    id: "amber",
    name: "琥珀 GT",
    tag: "宽臀后置",
    flavor: "车尾愿意滑。漂得干净的时候，氮气回得比别人快。",
    kmh: 218,
    accel: 0.76,
    grip: 0.84,
    drift: 1,
    nitro: 0.7,
    color: "#d4893a",
    accent: "#2a2118",
    rim: "#c9a36a",
    lamp: "round",
    tail: "#ffb703",
    glass: "#d7c2a4",
    wing: false,
    intake: false,
    facet: false,
    env: 1.4,
    stations: [
      [-2.05, 0.52, 1.04, 0.46, 0.5, 0],
      [-1.35, 0.56, 1.06, 0.56, 0.9, 1],
      [-0.6, 0.56, 0.98, 0.6, 1, 1],
      [0.15, 0.5, 0.94, 0.48, 0.62, 1],
      [0.85, 0.46, 0.92, 0.4, 0.36, 0],
      [1.45, 0.44, 0.9, 0.36, 0.3, 0],
      [1.95, 0.42, 0.58, 0.24, 0.2, 0],
    ],
    wheelX: 0.98,
    frontZ: 1.22,
    rearZ: -1.32,
  },
  {
    id: "aurora",
    name: "极光 RS",
    tag: "宽体直线",
    flavor: "五辆里极速最高，仍然压在 250 公里以下。它赢在稳，和不出弯。",
    kmh: 242,
    accel: 0.86,
    grip: 0.9,
    drift: 0.62,
    nitro: 0.76,
    color: "#163e9a",
    accent: "#d5dbe6",
    rim: "#e8eef5",
    lamp: "blade",
    tail: "#ff3355",
    glass: "#9eb6d8",
    wing: true,
    intake: true,
    facet: false,
    env: 1.55,
    stations: [
      [-2.2, 0.4, 1.02, 0.3, 0.5, 0],
      [-1.4, 0.42, 1.06, 0.38, 0.88, 1],
      [-0.5, 0.44, 1.02, 0.4, 1, 1],
      [0.35, 0.42, 1, 0.34, 0.66, 1],
      [1.15, 0.38, 1, 0.28, 0.38, 0],
      [1.85, 0.36, 0.92, 0.24, 0.3, 0],
      [2.35, 0.34, 0.48, 0.16, 0.18, 0],
    ],
    wheelX: 1.02,
    frontZ: 1.5,
    rearZ: -1.5,
  },
  {
    id: "owl",
    name: "夜枭 X",
    tag: "霓虹棱面",
    flavor: "氮气最猛，也最好转。出弯早一点按下，整条直道都会亮起来。",
    kmh: 236,
    accel: 0.9,
    grip: 0.72,
    drift: 0.96,
    nitro: 1,
    color: "#17151d",
    accent: "#c084fc",
    rim: "#2a2433",
    lamp: "slit",
    tail: "#d7a6ff",
    glass: "#c9b6e8",
    wing: true,
    intake: true,
    facet: true,
    env: 1.85,
    glow: "#b388ff",
    stations: [
      [-2.2, 0.4, 1.04, 0.28, 0.48, 0],
      [-1.3, 0.42, 1.08, 0.36, 0.86, 1],
      [-0.35, 0.44, 1.02, 0.38, 1, 1],
      [0.5, 0.4, 1, 0.32, 0.6, 1],
      [1.25, 0.36, 0.98, 0.26, 0.36, 0],
      [1.9, 0.34, 0.82, 0.2, 0.26, 0],
      [2.28, 0.32, 0.36, 0.14, 0.16, 0],
    ],
    wheelX: 1.02,
    frontZ: 1.4,
    rearZ: -1.42,
  },
];

function stationsOf(spec) {
  return spec.stations.map(([z, y, rx, ry, top, glass]) => ({ z, y, rx, ry, top, glass: !!glass }));
}

function hullGeometry(stations, ring) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const push = (x, y, z, u, v) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };
  const rings = stations.map((s, i) => ring.map((p, j) => {
    const ry = s.ry * 1.7;
    const yn = p[1] > 0 ? p[1] * s.top : p[1] * 0.42;
    return push(p[0] * s.rx, s.y + yn * ry, s.z, j / ring.length, i / Math.max(1, stations.length - 1));
  }));
  for (let i = 0; i < stations.length - 1; i += 1) {
    for (let j = 0; j < ring.length; j += 1) {
      const a = rings[i][j];
      const b = rings[i][(j + 1) % ring.length];
      const c = rings[i + 1][j];
      const d = rings[i + 1][(j + 1) % ring.length];
      indices.push(a, c, b, b, c, d);
    }
  }
  const cap = (ringIds, s, tail) => {
    const center = push(0, s.y + 0.02, s.z, 0.5, tail ? 0 : 1);
    for (let j = 0; j < ringIds.length; j += 1) {
      const a = ringIds[j];
      const b = ringIds[(j + 1) % ringIds.length];
      if (tail) indices.push(center, b, a);
      else indices.push(center, a, b);
    }
  };
  cap(rings[0], stations[0], true);
  cap(rings[rings.length - 1], stations[stations.length - 1], false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  let idx = 0;
  for (let i = 1; i < pos.count; i += 1) {
    if (Math.abs(pos.getX(i)) > Math.abs(pos.getX(idx))) idx = i;
  }
  if (pos.getX(idx) * nor.getX(idx) < 0) {
    const index = geo.index;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      index.setX(i, index.getX(i + 1));
      index.setX(i + 1, a);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

function paintMaterial(color, env) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.86,
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: env,
  });
}

function makeWheel(rimColor) {
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.105, 14, 28),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.72, metalness: 0.08 }),
  );
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  spin.add(tire);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: rimColor,
    metalness: 1,
    roughness: 0.22,
    clearcoat: 0.7,
    clearcoatRoughness: 0.1,
  });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 24), rimMat);
  rim.rotation.z = Math.PI / 2;
  spin.add(rim);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.8, roughness: 0.35 }),
  );
  disc.rotation.z = Math.PI / 2;
  spin.add(disc);
  for (let i = 0; i < 5; i += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.045), rimMat);
    spoke.rotation.x = (i / 5) * Math.PI;
    spin.add(spoke);
  }
  return spin;
}

function plateTexture(text) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 72;
  const g = canvas.getContext("2d");
  g.fillStyle = "#f6f3ec";
  g.fillRect(0, 0, 256, 72);
  g.strokeStyle = "#1c1c1c";
  g.lineWidth = 6;
  g.strokeRect(4, 4, 248, 64);
  g.fillStyle = "#1a1a1a";
  g.font = "700 34px Segoe UI, Microsoft YaHei, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 38);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCar(spec, { headlights = false } = {}) {
  const group = new THREE.Group();
  const stations = stationsOf(spec);
  const ring = spec.facet ? FACET : RING;
  const body = new THREE.Mesh(hullGeometry(stations, ring), paintMaterial(spec.color, spec.env));
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const glassStations = stations.filter((s) => s.glass).map((s) => ({
    ...s,
    rx: s.rx * 0.78,
    ry: s.ry * 0.62,
    y: s.y + 0.1,
    top: Math.min(1.05, s.top * 1.05),
  }));
  if (glassStations.length > 1) {
    const glass = new THREE.Mesh(
      hullGeometry(glassStations, ring),
      new THREE.MeshPhysicalMaterial({
        color: spec.glass,
        metalness: 0.05,
        roughness: 0.04,
        transparent: true,
        opacity: 0.42,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.6,
      }),
    );
    glass.castShadow = true;
    group.add(glass);
    const seatZ = glassStations[0].z + (glassStations[glassStations.length - 1].z - glassStations[0].z) * 0.45;
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 16, 12),
      new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.45, metalness: 0.15 }),
    );
    helmet.position.set(0.08, 0.72, seatZ);
    helmet.scale.set(1, 0.9, 1.05);
    group.add(helmet);
  }

  const accent = new THREE.MeshStandardMaterial({
    color: spec.accent,
    roughness: 0.4,
    metalness: 0.3,
    emissive: spec.accent,
    emissiveIntensity: spec.glow ? 0.8 : 0.04,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6, metalness: 0.2 });
  const nose = stations[stations.length - 1];
  const tail = stations[0];

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(spec.wheelX * 1.7, 0.045, 0.42), dark);
  splitter.position.set(0, 0.2, nose.z - 0.05);
  group.add(splitter);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.36), dark);
  diffuser.position.set(0, 0.22, tail.z + 0.05);
  group.add(diffuser);

  if (spec.intake) {
    [-1, 1].forEach((side) => {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.7), dark);
      scoop.position.set(side * 0.82, 0.48, -0.2);
      group.add(scoop);
    });
  }
  if (spec.wing) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.05, 0.34), paintMaterial(spec.color, spec.env));
    wing.position.set(0, 1.18, tail.z + 0.15);
    wing.castShadow = true;
    group.add(wing);
    [-0.5, 0.5].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.16), dark);
      leg.position.set(x, 0.95, tail.z + 0.12);
      group.add(leg);
    });
    const accentBar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.02, 0.08), accent);
    accentBar.position.set(0, 1.22, tail.z + 0.28);
    group.add(accentBar);
  }

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.2), accent);
  skirt.position.set(spec.wheelX * 0.92, 0.24, 0.1);
  const skirtL = skirt.clone();
  skirtL.position.x *= -1;
  group.add(skirt, skirtL);

  [-1, 1].forEach((side) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), paintMaterial(spec.color, spec.env));
    mirror.position.set(side * 0.72, 0.78, (glassStations[glassStations.length - 1]?.z ?? 0.4));
    group.add(mirror);
  });

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d2,
    emissive: 0xfff1cc,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: spec.tail,
    emissive: spec.tail,
    emissiveIntensity: 1.1,
    roughness: 0.35,
  });
  const lampGeo = spec.lamp === "round"
    ? new THREE.SphereGeometry(0.07, 16, 12)
    : new THREE.BoxGeometry(spec.lamp === "blade" ? 0.34 : 0.22, 0.06, 0.08);
  [-1, 1].forEach((side) => {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(side * (spec.lamp === "blade" ? 0.48 : 0.42), nose.y + 0.02, nose.z - 0.02);
    group.add(lamp);
    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.06), tailMat);
    tailLamp.position.set(side * 0.48, tail.y + 0.05, tail.z + 0.02);
    group.add(tailLamp);
  });

  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.14),
    new THREE.MeshStandardMaterial({ map: plateTexture(spec.name.split(" ")[0]), roughness: 0.6 }),
  );
  plate.position.set(0, 0.32, tail.z + 0.03);
  plate.rotation.y = Math.PI;
  group.add(plate);

  const spins = [];
  const steer = new THREE.Group();
  steer.position.set(0, 0.34, spec.frontZ);
  [-1, 1].forEach((side) => {
    const wheel = makeWheel(spec.rim);
    wheel.position.set(side * spec.wheelX, 0, 0);
    steer.add(wheel);
    spins.push(wheel);
  });
  group.add(steer);
  [-1, 1].forEach((side) => {
    const wheel = makeWheel(spec.rim);
    wheel.position.set(side * spec.wheelX, 0.34, spec.rearZ);
    group.add(wheel);
    spins.push(wheel);
  });

  const flameMat = new THREE.MeshBasicMaterial({
    color: spec.glow || 0x9fd7ff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const flames = [-0.28, 0.28].map((x) => {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 14), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(x, 0.34, tail.z - 0.05);
    flame.scale.set(1, 0.05, 1);
    flame.visible = false;
    group.add(flame);
    return flame;
  });
  const nitroLight = new THREE.PointLight(spec.glow || 0x9fd0ff, 0, 7, 2);
  nitroLight.position.set(0, 0.4, tail.z - 0.4);
  group.add(nitroLight);

  let headlight = null;
  if (headlights) {
    headlight = new THREE.SpotLight(0xfff2d0, 18, 36, 0.55, 0.55, 1.4);
    headlight.position.set(0, 0.5, nose.z);
    headlight.target.position.set(0, 0.2, nose.z + 12);
    group.add(headlight, headlight.target);
  }

  let glow = null;
  if (spec.glow) {
    glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 3.2),
      new THREE.MeshBasicMaterial({
        color: spec.glow,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.08;
    group.add(glow);
  }

  const spinState = { angle: 0 };
  return {
    spec,
    group,
    update(dt, { speed = 0, steer: turn = 0, nitro = 0, brake = false } = {}) {
      spinState.angle += (speed / 0.34) * dt;
      spins.forEach((wheel) => { wheel.rotation.x = spinState.angle; });
      steer.rotation.y = THREE.MathUtils.clamp(turn, -1, 1) * 0.32;
      tailMat.emissiveIntensity = brake ? 3.4 : 1.15;
      const show = nitro > 0.04;
      flames.forEach((flame, index) => {
        flame.visible = show;
        const flick = show ? 0.75 + Math.sin(performance.now() * 0.04 + index) * 0.25 : 0.05;
        flame.scale.set(0.8 + nitro, 0.15 + nitro * 2.8 * flick, 0.8 + nitro);
      });
      nitroLight.intensity = show ? 4 + nitro * 10 : 0;
      if (glow) glow.material.opacity = 0.18 + nitro * 0.45;
    },
  };
}

export function disposeObject(root) {
  const mats = new Set();
  const geos = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !geos.has(obj.geometry)) {
      geos.add(obj.geometry);
      obj.geometry.dispose();
    }
    const list = obj.material ? [].concat(obj.material) : [];
    list.forEach((mat) => {
      if (mats.has(mat)) return;
      mats.add(mat);
      mat.dispose();
    });
  });
}
