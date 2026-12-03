import * as THREE from "three";

const UP = new THREE.Vector3(0, 1, 0);

function asphaltTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#3a342e";
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 1800; i += 1) {
    const shade = 40 + Math.random() * 40;
    g.fillStyle = `rgba(${shade},${shade - 4},${shade - 8},0.35)`;
    g.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  }
  g.strokeStyle = "rgba(255,248,230,0.85)";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 22);
  g.lineTo(512, 22);
  g.moveTo(0, 234);
  g.lineTo(512, 234);
  g.stroke();
  g.strokeStyle = "rgba(255,248,230,0.7)";
  g.lineWidth = 4;
  g.setLineDash([28, 22]);
  g.beginPath();
  g.moveTo(0, 128);
  g.lineTo(512, 128);
  g.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

function windowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.fillStyle = "#141820";
  g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 8) {
    for (let x = 3; x < 64; x += 7) {
      if (Math.random() > 0.42) continue;
      const warm = Math.random() > 0.35;
      g.fillStyle = warm ? `rgba(255, ${170 + Math.random() * 60 | 0}, 90, 0.95)` : "rgba(120, 190, 255, 0.75)";
      g.fillRect(x, y, 4, 5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function posterTexture(title, a, b) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const g = canvas.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 160);
  g.fillStyle = "rgba(255,255,255,0.14)";
  g.beginPath();
  g.arc(210, 30, 40, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff8ee";
  g.font = "800 42px Segoe UI, Microsoft YaHei, sans-serif";
  g.fillText(title, 16, 96);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function softTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function ribbonGeometry(samples, lateral, y, height, closed = true) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const count = samples.length;
  samples.forEach((sample, i) => {
    const origin = sample.pos.clone().addScaledVector(sample.right, lateral);
    positions.push(origin.x, y, origin.z, origin.x, y + height, origin.z);
    const u = sample.dist / 16;
    uvs.push(u, 0, u, 1);
    if (!closed && i === count - 1) return;
    const n = (i + 1) % count;
    const a = i * 2;
    const b = a + 1;
    const c = n * 2;
    const d = c + 1;
    indices.push(a, b, c, c, b, d);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function deckGeometry(samples, inner, outer) {
  const positions = [];
  const indices = [];
  samples.forEach((sample) => {
    const a = sample.pos.clone().addScaledVector(sample.right, inner);
    const b = sample.pos.clone().addScaledVector(sample.right, outer);
    positions.push(a.x, 0.012, a.z, b.x, 0.012, b.z);
  });
  for (let i = 0; i < samples.length; i += 1) {
    const n = (i + 1) % samples.length;
    const a = i * 2;
    const b = a + 1;
    const c = n * 2;
    const d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  faceUp(geo);
  return geo;
}

function faceUp(geo) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  if (pos.getY(0) === undefined) return;
  if (nor.getY(0) < 0) {
    const index = geo.index;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i);
      index.setX(i, index.getX(i + 1));
      index.setX(i + 1, a);
    }
    geo.computeVertexNormals();
  }
}

function roadGeometry(samples, half) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const count = samples.length;
  samples.forEach((sample) => {
    const left = sample.pos.clone().addScaledVector(sample.right, half);
    const right = sample.pos.clone().addScaledVector(sample.right, -half);
    positions.push(left.x, 0.02, left.z, right.x, 0.02, right.z);
    const u = sample.dist / 18;
    uvs.push(u, 0, u, 1);
  });
  for (let i = 0; i < count; i += 1) {
    const n = (i + 1) % count;
    const a = i * 2;
    const b = a + 1;
    const c = n * 2;
    const d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  faceUp(geo);
  return geo;
}

export function buildTrack(scene, renderer) {
  const sunDir = new THREE.Vector3(-0.62, 0.34, 0.28).normalize();
  const layout = [
    [78, 40], [78, 130], [78, 200], [24, 258], [-36, 258],
    [-78, 196], [-78, 90], [-112, 28], [-46, -36], [-78, -120],
    [-24, -186], [36, -186], [78, -120], [78, -40],
  ];
  const curve = new THREE.CatmullRomCurve3(
    layout.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    "centripetal",
    0.35,
  );
  const length = curve.getLength();
  const count = Math.max(80, Math.round(length / 2));
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const u = i / count;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(UP, tan);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    samples.push({
      dist: u * length,
      pos,
      tan,
      right,
      yaw: Math.atan2(tan.x, tan.z),
    });
  }

  const half = 7.6;
  const roadMap = asphaltTexture();
  const road = new THREE.Mesh(
    roadGeometry(samples, half),
    new THREE.MeshStandardMaterial({
      map: roadMap,
      roughness: 0.62,
      metalness: 0.18,
      envMapIntensity: 0.45,
    }),
  );
  road.receiveShadow = true;
  scene.add(road);

  const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x6d624f, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide });
  [-1, 1].forEach((side) => {
    const inner = side * half;
    const outer = side * (half + 3.6);
    const shoulder = new THREE.Mesh(deckGeometry(samples, inner, outer), shoulderMat);
    shoulder.receiveShadow = true;
    scene.add(shoulder);
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide });
  [-1, 1].forEach((side) => {
    scene.add(new THREE.Mesh(ribbonGeometry(samples, side * (half + 0.15), 0, 0.7), wallMat));
  });

  const windows = windowTexture();
  windows.repeat.set(1, 2);
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x2a3140,
    map: windows,
    emissive: 0xfff1dd,
    emissiveMap: windows,
    emissiveIntensity: 0.85,
    roughness: 0.45,
    metalness: 0.35,
  });
  const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, 160);
  const dummy = new THREE.Object3D();
  let built = 0;
  const placeTower = (x, y, z, w, h, d, yaw) => {
    if (built >= 160) return;
    dummy.position.set(x, y + h / 2, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    towers.setMatrixAt(built, dummy.matrix);
    const tint = new THREE.Color().setHSL(0.08 + Math.random() * 0.08, 0.25, 0.35 + Math.random() * 0.2);
    towers.setColorAt(built, tint);
    built += 1;
  };
  samples.forEach((sample, index) => {
    if (index % 4 !== 0) return;
    [-1, 1].forEach((side) => {
      const dist = 16 + ((index * 17) % 18);
      const pos = sample.pos.clone().addScaledVector(sample.right, side * (half + dist));
      const tall = 16 + ((index * 13) % 48);
      placeTower(pos.x, 0, pos.z, 8 + (index % 5), tall, 8 + ((index + 3) % 6), sample.yaw);
    });
  });
  for (let i = 0; i < 36 && built < 160; i += 1) {
    const ang = (i / 36) * Math.PI * 2;
    const radius = 340 + (i % 5) * 18;
    placeTower(Math.cos(ang) * radius, 0, Math.sin(ang) * radius, 14, 40 + (i % 7) * 12, 14, ang);
  }
  towers.count = built;
  towers.instanceMatrix.needsUpdate = true;
  if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
  scene.add(towers);

  const posters = [
    ["暮城", "#ff7a3c", "#6a1b3a"],
    ["GOLD", "#f2c14e", "#8a4b12"],
    ["NITRO", "#67d7ff", "#123a72"],
    ["24H", "#f5f0e6", "#243044"],
    ["LIN", "#e7edf2", "#1c2430"],
  ];
  samples.forEach((sample, index) => {
    if (index % 18 !== 0) return;
    const poster = posters[(index / 18) % posters.length | 0];
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 6.2),
      new THREE.MeshStandardMaterial({
        map: posterTexture(poster[0], poster[1], poster[2]),
        roughness: 0.4,
        metalness: 0.15,
        emissive: 0xffffff,
        emissiveMap: posterTexture(poster[0], poster[1], poster[2]),
        emissiveIntensity: 0.25,
      }),
    );
    const side = index % 36 === 0 ? 1 : -1;
    board.position.copy(sample.pos).addScaledVector(sample.right, side * (half + 6));
    board.position.y = 4.2;
    board.lookAt(sample.pos.x, 4.2, sample.pos.z);
    scene.add(board);
  });

  const pole = new THREE.MeshStandardMaterial({ color: 0x2c2926, roughness: 0.6, metalness: 0.4 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffd7a1,
    emissive: 0xffb15a,
    emissiveIntensity: 2.2,
    toneMapped: false,
  });
  samples.forEach((sample, index) => {
    if (index % 10 !== 0) return;
    [-1, 1].forEach((side) => {
      const root = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 8), pole);
      stick.position.y = 2.6;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), lampMat);
      head.position.y = 5.2;
      root.add(stick, head);
      root.position.copy(sample.pos).addScaledVector(sample.right, side * (half + 2.4));
      scene.add(root);
    });
  });

  const neonMat = new THREE.MeshStandardMaterial({
    color: 0xff4d8d,
    emissive: 0xff4d8d,
    emissiveIntensity: 2,
    toneMapped: false,
  });
  const neons = [];
  samples.forEach((sample, index) => {
    if (index % 22 !== 0) return;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(7, 0.12, 0.12), neonMat.clone());
    const side = index % 2 === 0 ? 1 : -1;
    bar.position.copy(sample.pos).addScaledVector(sample.right, side * (half + 9));
    bar.position.y = 8 + (index % 5);
    bar.lookAt(sample.pos.x, bar.position.y, sample.pos.z);
    scene.add(bar);
    neons.push(bar.material);
  });

  const start = samples[0];
  const gantry = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x24262b, metalness: 0.7, roughness: 0.35 });
  [-half, half].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), steel);
    leg.position.copy(start.pos).addScaledVector(start.right, x);
    leg.position.y = 3.5;
    gantry.add(leg);
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 1, 0.35, 0.6), steel);
  beam.position.copy(start.pos);
  beam.position.y = 7;
  beam.rotation.y = start.yaw;
  gantry.add(beam);
  const lights = [-2.2, 0, 2.2].map((offset) => {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x3a0c0c, emissive: 0xff2430, emissiveIntensity: 0.2 }),
    );
    bulb.position.copy(start.pos).addScaledVector(start.right, offset);
    bulb.position.y = 6.6;
    gantry.add(bulb);
    return bulb;
  });
  scene.add(gantry);

  const stripe = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2, 1.4),
    new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.5 }),
  );
  stripe.rotation.order = "YXZ";
  stripe.rotation.y = start.yaw;
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.copy(start.pos);
  stripe.position.y = 0.045;
  scene.add(stripe);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        sunDir: { value: sunDir.clone() },
        zenith: { value: new THREE.Color("#2a3d68") },
        horizon: { value: new THREE.Color("#ffb07a") },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vDir = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 sunDir;
        uniform vec3 zenith;
        uniform vec3 horizon;
        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.55, h));
          float glow = pow(max(dot(dir, sunDir), 0.0), 6.0);
          float disc = pow(max(dot(dir, sunDir), 0.0), 280.0);
          col += vec3(1.0, 0.62, 0.28) * glow * 0.85;
          col += vec3(1.0, 0.9, 0.7) * disc * 4.0;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(sky.clone());
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  const clouds = softTexture();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: clouds,
    color: 0xffd2aa,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cloudMeshes = [];
  for (let i = 0; i < 6; i += 1) {
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(90, 36), cloudMat);
    cloud.position.set(-80 + i * 40, 70 + (i % 3) * 12, -40 + (i % 2) * 60);
    cloud.rotation.x = -0.4;
    scene.add(cloud);
    cloudMeshes.push(cloud);
  }

  scene.fog = new THREE.FogExp2(0xffb07a, 0.0065);
  const sun = new THREE.DirectionalLight(0xffb36a, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 8;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xffc8a4, 0x2a241c, 0.7));

  function wrap(dist) {
    const w = dist % length;
    return w < 0 ? w + length : w;
  }

  function indexAt(dist) {
    return Math.round((wrap(dist) / length) * count) % count;
  }

  function frame(dist) {
    return samples[indexAt(dist)];
  }

  function project(x, z, hint) {
    const start = ((hint % count) + count) % count;
    let best = start;
    let bestD = Infinity;
    for (let k = -48; k <= 48; k += 1) {
      const i = (start + k + count) % count;
      const dx = x - samples[i].pos.x;
      const dz = z - samples[i].pos.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const sample = samples[best];
    const dx = x - sample.pos.x;
    const dz = z - sample.pos.z;
    return {
      index: best,
      lateral: dx * sample.right.x + dz * sample.right.z,
      along: dx * sample.tan.x + dz * sample.tan.z,
      dist: sample.dist + (dx * sample.tan.x + dz * sample.tan.z),
      frame: sample,
    };
  }

  function pose(dist, lateral) {
    const sample = frame(dist);
    const pos = sample.pos.clone().addScaledVector(sample.right, lateral);
    pos.y = 0.04;
    return { pos, yaw: sample.yaw, frame: sample };
  }

  return {
    length,
    half,
    limit: half - 1.35,
    minimap: samples.filter((_, i) => i % 2 === 0).map((sample) => ({ x: sample.pos.x, z: sample.pos.z })),
    wrap,
    frame,
    pose,
    project,
    indexAt,
    setStartLights(mode) {
      lights.forEach((bulb) => {
        const mat = bulb.material;
        if (mode === "go") {
          mat.emissive.set("#b6ff8a");
          mat.emissiveIntensity = 3;
        } else if (mode === "ready") {
          mat.emissive.set("#ff2430");
          mat.emissiveIntensity = 2.4;
        } else {
          mat.emissive.set("#ff2430");
          mat.emissiveIntensity = 0.25;
        }
      });
    },
    update(focus, time) {
      sun.position.copy(focus).addScaledVector(sunDir, 48);
      sun.target.position.copy(focus);
      neons.forEach((mat, i) => {
        mat.emissiveIntensity = 1.4 + Math.sin(time * 3 + i) * 0.7;
      });
      towerMat.emissiveIntensity = 0.75 + Math.sin(time * 1.5) * 0.08;
      cloudMeshes.forEach((cloud, i) => {
        cloud.position.x += Math.sin(time * 0.15 + i) * 0.02;
      });
    },
  };
}
