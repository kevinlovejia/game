import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { ABSOLUTE_MAX_KMH, CARS, buildCar, disposeObject } from "./cars.js";
import { buildTrack } from "./track.js";
import { createFX, dofShader, speedShader } from "./fx.js";
import { createRace, formatTime } from "./sim.js";
import { drawLimbs, openRoom } from "../room.js";
import { matchPlayers, metrics } from "../logic.js";
import { createChooser } from "../pose-menu.js";

const BEST_KEY = "tiaotiaolin-best-time";
const CONFETTI_COLORS = ["#ff5a1f", "#ffd166", "#7ae582", "#64d2ff", "#c77dff", "#fff4d6", "#ff6b9a"];

const $ = (id) => document.getElementById(id);
const keys = new Set();
let mode = "boot";
let carIndex = 0;
let hero = null;
let baseYaw = 0;
let loadStart = 0;
let countStart = 0;
let audio = null;
let muted = false;
let confetti = [];
let pickupText = "";
let pickupUntil = 0;
const drive = {
  people: [],
  phone: false,
  ready: false,
  person: null,
  fresh: false,
  baseX: null,
  prevHip: null,
  lastPose: 0,
  prevArm: null,
  prevLeg: null,
  lane: 0,
  vote: 0,
  votes: 0,
  jumpPulse: 0,
  jumpLock: 0,
  motion: 0,
  squat: false,
  label: "站着 · 刹车",
};
const menu = createChooser();

openRoom({
  onPeople(list) {
    drive.people = list;
    drive.fresh = true;
    menu.feed(list);
  },
  onStatus(room) {
    drive.phone = room.phone;
    drive.ready = room.ready;
    const see = $("see");
    if (see) {
      see.textContent = room.phone
        ? "手机已连上。菜单里左右移动切换，跳一下确认。开赛后站着刹车，跑起来给油。"
        : "还没看到手机。菜单用左右方向键切换，空格确认。开赛后按住 W 给油，松开刹车。";
    }
  },
});

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$("view").appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color("#ffb07a");
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.12, 2000);
camera.position.set(0, 4, 12);

const track = buildTrack(scene, renderer);
const fx = createFX(scene);
const race = createRace(track, scene);
const ring = new THREE.Mesh(
  new THREE.TorusGeometry(2.55, 0.035, 10, 64),
  new THREE.MeshStandardMaterial({ color: 0xf0c14a, emissive: 0xf0c14a, emissiveIntensity: 0.55, metalness: 1, roughness: 0.25 }),
);
ring.rotation.x = Math.PI / 2;
scene.add(ring);

class DepthDofPass extends ShaderPass {
  render(gl, writeBuffer, readBuffer, deltaTime, maskActive) {
    if (readBuffer.depthTexture) this.uniforms.tDepth.value = readBuffer.depthTexture;
    super.render(gl, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const dof = new DepthDofPass(dofShader);
composer.addPass(dof);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.72, 0.94);
composer.addPass(bloom);
const speed = new ShaderPass(speedShader);
composer.addPass(speed);
const fxaa = new ShaderPass(FXAAShader);
composer.addPass(fxaa);
composer.addPass(new OutputPass());

function attachDepth() {
  [composer.renderTarget1, composer.renderTarget2].forEach((target) => {
    const depth = new THREE.DepthTexture(target.width, target.height);
    depth.type = THREE.UnsignedShortType;
    target.depthTexture = depth;
  });
}
attachDepth();

const desired = new THREE.Vector3();
const look = new THREE.Vector3();
let smoothFov = 58;

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  attachDepth();
  const pr = renderer.getPixelRatio();
  dof.uniforms.resolution.value.set(innerWidth * pr, innerHeight * pr);
  fxaa.uniforms.resolution.value.set(1 / (innerWidth * pr), 1 / (innerHeight * pr));
}
resize();
window.addEventListener("resize", resize);

function show(next) {
  ["menu", "select", "load", "hud", "count", "result"].forEach((id) => {
    $(id).hidden = id !== next;
  });
  $("boot").hidden = true;
}

function setHero(index) {
  if (hero) {
    scene.remove(hero.group);
    disposeObject(hero.group);
  }
  hero = buildCar(CARS[index], { headlights: true });
  const pose = track.pose(0, 0);
  baseYaw = pose.yaw;
  hero.group.position.copy(pose.pos);
  scene.add(hero.group);
}

function renderStats(spec) {
  $("car-name").textContent = spec.name;
  $("car-tag").textContent = spec.tag;
  $("car-flavor").textContent = spec.flavor;
  $("kmh").textContent = `${spec.kmh} km/h`;
  const bars = { kmh: spec.kmh / ABSOLUTE_MAX_KMH, accel: spec.accel, grip: spec.grip, drift: spec.drift, nitro: spec.nitro };
  Object.entries(bars).forEach(([key, value]) => {
    $(`bar-${key}`).style.width = `${Math.round(value * 100)}%`;
  });
}

function fillMini() {
  const canvas = $("mini");
  const ctx = canvas.getContext("2d");
  const pts = track.minimap;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  pts.forEach((p) => {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  });
  const mapX = (x) => ((x - minX) / (maxX - minX)) * 130 + 10;
  const mapZ = (z) => ((z - minZ) / (maxZ - minZ)) * 130 + 10;
  ctx.clearRect(0, 0, 150, 150);
  ctx.strokeStyle = "rgba(255,244,220,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = mapX(p.x);
    const y = mapZ(p.z);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  race.cars.forEach((car) => {
    ctx.fillStyle = car.ai ? car.spec.color : "#fff6e8";
    ctx.beginPath();
    ctx.arc(mapX(car.view.group.position.x), mapZ(car.view.group.position.z), car.ai ? 3 : 5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function ensureAudio() {
  if (audio || muted) return;
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = "lowpass";
  filter.frequency.value = 280;
  gain.gain.value = 0;
  osc.type = "sawtooth";
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "highpass";
  noiseFilter.frequency.value = 400;
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start();
  audio = { ctx, osc, filter, gain, noiseGain };
}

function updateAudio(speed, nitroOn) {
  if (!audio) return;
  const heard = muted ? 0 : 1;
  audio.osc.frequency.value = 42 + speed * 1.7 + (nitroOn ? 30 : 0);
  audio.filter.frequency.value = 240 + speed * 8;
  audio.gain.gain.value = heard * Math.min(0.045, 0.008 + speed * 0.00045);
  audio.noiseGain.gain.value = heard * Math.min(0.03, speed * 0.00025);
}

function focusOf() {
  if (hero) return hero.group.position;
  const player = race.player();
  return player ? player.view.group.position : look.set(0, 1, 0);
}

function frameCamera(dt, time) {
  const target = focusOf();
  const shake = fx.readShake();
  const spinning = mode === "menu" || mode === "select";
  if (spinning && hero) {
    const ang = time * 0.18 + 0.8;
    const radius = mode === "select" ? 6.4 : 8.6;
    desired.set(target.x + Math.sin(ang) * radius, target.y + 2.05, target.z + Math.cos(ang) * radius);
    look.set(target.x, target.y + 0.55, target.z);
    smoothFov = 50;
  } else {
    const player = race.player();
    const heading = player ? track.frame(player.racePos).yaw : baseYaw;
    const hx = Math.sin(heading);
    const hz = Math.cos(heading);
    const back = 6.6;
    desired.set(target.x - hx * back + shake.x, target.y + 2.35 + shake.y, target.z - hz * back);
    look.set(target.x + hx * 18, target.y + 0.7, target.z + hz * 18);
    const speedMs = player ? player.speed : 0;
    const nitro = player?.nitroOn ? 1 : 0;
    smoothFov = THREE.MathUtils.damp(smoothFov, 56 + (speedMs / 70) * 12 + nitro * 10, 4, dt);
  }
  const blend = spinning ? 1 - Math.pow(0.01, dt) : 1 - Math.exp(-dt * 12);
  camera.position.lerp(desired, Math.min(1, blend));
  camera.lookAt(look);
  camera.fov = smoothFov;
  camera.updateProjectionMatrix();
  dof.uniforms.focus.value = camera.position.distanceTo(target);
  dof.uniforms.aperture.value = spinning ? 0.012 : 0.02 + (race.player()?.speed || 0) * 0.00035;
  const blur = spinning ? 0 : Math.min(0.045, ((race.player()?.speed || 0) / 70) * 0.028 + (race.player()?.nitroOn ? 0.018 : 0));
  speed.uniforms.amount.value = blur;
  speed.uniforms.chroma.value = blur * 0.35;
  speed.uniforms.flash.value = fx.flashAmount();
}

function readBest() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeBest(seconds) {
  try { localStorage.setItem(BEST_KEY, String(seconds)); } catch { /* 浏览器不允许时只显示这一次 */ }
}

function burstConfetti() {
  confetti = Array.from({ length: 220 }, () => ({
    x: Math.random(),
    y: -0.15 - Math.random() * 0.8,
    vx: (Math.random() - 0.5) * 0.55,
    vy: 0.18 + Math.random() * 0.55,
    spin: Math.random() * Math.PI,
    spinV: (Math.random() - 0.5) * 9,
    w: 7 + Math.random() * 8,
    h: 10 + Math.random() * 12,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
  }));
  $("confetti").hidden = false;
}

function stepConfetti(dt) {
  const canvas = $("confetti");
  if (!confetti.length) return;
  if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  }
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  confetti.forEach((piece) => {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 0.42 * dt;
    piece.spin += piece.spinV * dt;
    ctx.save();
    ctx.translate(piece.x * canvas.width, piece.y * canvas.height);
    ctx.rotate(piece.spin);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
    ctx.restore();
  });
  if (confetti.every((piece) => piece.y > 1.15)) {
    confetti = [];
    canvas.hidden = true;
  }
}

function senseBody(dt) {
  drive.jumpPulse = Math.max(0, drive.jumpPulse - dt);
  drive.jumpLock = Math.max(0, drive.jumpLock - dt);
  const person = matchPlayers(drive.people || [], 1)[0];
  drive.person = person;
  if (!person?.pts || !metrics(person.pts)) {
    drive.motion = Math.max(0, drive.motion - dt * 1.4);
    drive.squat = false;
    if (drive.motion < 0.2 && drive.jumpPulse <= 0 && !drive.squat) drive.label = "站着 · 刹车";
    return;
  }
  const pts = person.pts;
  const body = metrics(pts);
  const hipX = (pts.lh[0] + pts.rh[0]) / 2;
  const hipY = (pts.lh[1] + pts.rh[1]) / 2;
  if (!drive.fresh) {
    drive.motion = Math.max(0, drive.motion - dt * 0.25);
  } else {
    drive.fresh = false;
    const now = performance.now();
    const poseDt = Math.max(0.05, drive.lastPose ? (now - drive.lastPose) / 1000 : 0.1);
    drive.lastPose = now;
    if (drive.baseX == null) {
      drive.baseX = hipX;
      drive.prevHip = hipY;
      drive.prevArm = [pts.lw[0], pts.lw[1], pts.rw[0], pts.rw[1]];
      drive.prevLeg = [pts.la[0], pts.la[1], pts.ra[0], pts.ra[1]];
    } else {
      const dx = hipX - drive.baseX;
      let vote = 0;
      if (dx < -0.06) vote = -1;
      else if (dx > 0.06) vote = 1;
      if (vote === drive.vote) drive.votes += 1;
      else {
        drive.vote = vote;
        drive.votes = 1;
      }
      if (drive.votes >= 3) drive.lane = vote;
      const arm = Math.hypot(pts.lw[0] - drive.prevArm[0], pts.lw[1] - drive.prevArm[1])
        + Math.hypot(pts.rw[0] - drive.prevArm[2], pts.rw[1] - drive.prevArm[3]);
      const leg = Math.hypot(pts.la[0] - drive.prevLeg[0], pts.la[1] - drive.prevLeg[1])
        + Math.hypot(pts.ra[0] - drive.prevLeg[2], pts.ra[1] - drive.prevLeg[3]);
      drive.prevArm = [pts.lw[0], pts.lw[1], pts.rw[0], pts.rw[1]];
      drive.prevLeg = [pts.la[0], pts.la[1], pts.ra[0], pts.ra[1]];
      const jogging = arm > 0.018 && leg > 0.018;
      drive.motion = jogging ? Math.min(1, drive.motion + 0.5) : Math.max(0, drive.motion - 0.4);
      const rise = (drive.prevHip - hipY) / poseDt;
      drive.prevHip = hipY;
      drive.squat = body.depth > 0.4;
      if (rise > 0.62 && !drive.squat && drive.jumpLock <= 0) {
        drive.jumpPulse = 0.32;
        drive.jumpLock = 0.58;
      }
    }
  }
  if (drive.squat) drive.label = "下蹲 · 漂移";
  else if (drive.jumpPulse > 0) drive.label = "起跳 · 氮气";
  else if (drive.motion > 0.5) drive.label = "跑起来 · 给油";
  else drive.label = "站着 · 刹车";
}

function keyboardDriving() {
  return ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "Space", "ShiftLeft", "ShiftRight"]
    .some((code) => keys.has(code));
}

function inputState() {
  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");
  if (left) drive.lane = -1;
  else if (right) drive.lane = 1;
  const useKeys = keyboardDriving() || !drive.person;
  const command = useKeys
    ? {
      lane: drive.lane,
      throttle: keys.has("ArrowUp") || keys.has("KeyW") ? 1 : 0,
      drift: keys.has("ArrowDown") || keys.has("KeyS") || keys.has("ShiftLeft") || keys.has("ShiftRight"),
      nitro: keys.has("Space"),
    }
    : {
      lane: drive.lane,
      throttle: drive.motion > 0.5 ? 1 : 0,
      drift: drive.squat,
      nitro: drive.jumpPulse > 0.02,
    };
  drive.command = command;
  return command;
}

function drawBody() {
  const canvas = $("body");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (drive.person) drawLimbs(ctx, drive.person, "#ffb15a", { x: 0, y: 0, w: canvas.width, h: canvas.height });
}

function updateHud() {
  const player = race.player();
  if (!player) return;
  $("speed").textContent = String(Math.round(player.speed * 3.6));
  $("lap").textContent = `${race.lapOf(player)} / 3`;
  $("place").textContent = `${race.placeOf(player)} / ${race.cars.length}`;
  $("nitro-fill").style.width = `${Math.round(player.nitro * 100)}%`;
  const act = $("act");
  if (act) {
    const command = drive.command || { throttle: 0, drift: false, nitro: false };
    const manual = keyboardDriving() || !drive.person;
    const bits = manual
      ? [command.throttle ? "给油" : "刹车", command.drift ? "漂移" : "", command.nitro ? "氮气" : ""].filter(Boolean)
      : [drive.label];
    if (player.boost > 0) bits.push("加速中");
    if (pickupText && performance.now() < pickupUntil) bits.push(pickupText);
    act.textContent = bits.join(" · ");
  }
  fillMini();
  drawBody();
}

const loadSteps = ["擦亮车漆", "点亮霓虹和路灯", "把夕阳对上高楼", "赛道检查完毕"];

function tick(time) {
  const now = time * 0.001;
  const dt = Math.min(0.033, clock.getDelta());
  if (mode === "loading") {
    const p = Math.min(1, (performance.now() - loadStart) / 2300);
    $("load-bar").style.width = `${p * 100}%`;
    $("load-step").textContent = loadSteps[Math.min(loadSteps.length - 1, Math.floor(p * loadSteps.length))];
    if (p >= 1) {
      mode = "countdown";
      countStart = performance.now();
      race.resetClock();
      show("count");
    }
  } else if (mode === "countdown") {
    const countT = (performance.now() - countStart) / 1000;
    const left = 3 - countT;
    if (left > 2) $("count-num").textContent = "3";
    else if (left > 1) $("count-num").textContent = "2";
    else if (left > 0) $("count-num").textContent = "1";
    else $("count-num").textContent = "出发";
    track.setStartLights(left > 0 ? "ready" : "go");
    if (countT >= 3.35) {
      mode = "running";
      drive.baseX = null;
      drive.prevHip = null;
      show("hud");
    }
  } else if (mode === "running") {
    const player = race.player();
    if (player && race.finished(player)) {
      mode = "finish";
      const time = race.time();
      const prev = readBest();
      const beaten = prev == null || time < prev - 0.009;
      if (beaten) writeBest(time);
      const best = beaten ? time : prev;
      const place = race.placeOf(player);
      $("result-title").textContent = beaten ? "新纪录" : (place === 1 ? "第一名" : `第 ${place} 名`);
      $("result-body").textContent = `${player.spec.name} · 第 ${place} 名`;
      $("result-time").textContent = `本次 ${formatTime(time)}`;
      $("result-best").textContent = `纪录 ${formatTime(best)}`;
      if (beaten) burstConfetti();
      else {
        confetti = [];
        $("confetti").hidden = true;
      }
      show("result");
    }
  }

  const choosing = mode === "menu" || mode === "select" || mode === "result";
  menu.setEnabled(choosing);
  menu.setItems(parkChoices(), mode === "select" ? `car-${CARS[carIndex].id}` : "");
  menu.step(dt);
  senseBody(dt);
  const running = mode === "running";
  if (mode === "countdown" || mode === "running" || mode === "finish") {
    race.update(dt, inputState(), running, now);
  }
  if (hero && (mode === "menu" || mode === "select")) {
    hero.group.rotation.y = baseYaw + now * 0.35;
    hero.update(dt, { speed: 4, steer: Math.sin(now) * 0.2, nitro: 0 });
    ring.visible = true;
    ring.position.copy(hero.group.position);
    ring.position.y = 0.06;
  } else {
    ring.visible = false;
  }
  const player = race.player();
  if (player?.picked) {
    pickupText = player.picked === "boost" ? "吃到加速" : "氮气补上了";
    pickupUntil = performance.now() + 1200;
    player.picked = "";
  }
  if (player?.justNitro) fx.burstNitro();
  if (player?.scrape && running) fx.scrape();
  fx.update(dt, race.cars);
  const focus = focusOf();
  track.update(focus, now);
  frameCamera(dt, now);
  if (mode === "running") updateHud();
  updateAudio(player?.speed || (hero ? 8 : 0), player?.nitroOn);
  if (mode !== "countdown" && mode !== "running") track.setStartLights("idle");
  stepConfetti(dt);
  composer.render();
  requestAnimationFrame(tick);
}

const clock = new THREE.Clock();
setHero(0);
renderStats(CARS[0]);
show("menu");
mode = "menu";
requestAnimationFrame(tick);

function beginSelect() {
  ensureAudio();
  mode = "select";
  show("select");
  renderStats(CARS[carIndex]);
}

function confirmCar() {
  ensureAudio();
  confetti = [];
  $("confetti").hidden = true;
  if (hero) {
    scene.remove(hero.group);
    disposeObject(hero.group);
    hero = null;
  }
  race.setup(CARS[carIndex]);
  loadStart = performance.now();
  mode = "loading";
  show("load");
  track.setStartLights("idle");
}

let lastNudge = 0;
function nudge(dir) {
  if (mode !== "select") return;
  const now = performance.now();
  if (now - lastNudge < 180) return;
  lastNudge = now;
  carIndex = (carIndex + dir + CARS.length) % CARS.length;
  setHero(carIndex);
  renderStats(CARS[carIndex]);
  menu.selectKey(`car-${CARS[carIndex].id}`);
}

function parkChoices() {
  if (mode === "menu") {
    return [
      { key: "start", el: $("start") },
      { key: "back", el: document.querySelector("#menu a.btn") },
      { key: "mute", el: $("mute") },
    ];
  }
  if (mode === "select") {
    return [
      ...CARS.map((car, i) => ({
        key: `car-${car.id}`,
        el: $("confirm"),
        focus() {
          if (carIndex === i) return;
          carIndex = i;
          setHero(i);
          renderStats(CARS[i]);
        },
        activate: confirmCar,
      })),
      { key: "mute", el: $("mute") },
    ];
  }
  if (mode === "result") {
    return [
      { key: "again", el: $("again") },
      { key: "change", el: $("change") },
      { key: "mute", el: $("mute") },
    ];
  }
  return [];
}

$("start").onclick = beginSelect;
$("prev").onclick = () => nudge(-1);
$("next").onclick = () => nudge(1);
$("confirm").onclick = confirmCar;
$("again").onclick = () => confirmCar();
$("change").onclick = () => {
  race.clear();
  setHero(carIndex);
  mode = "select";
  show("select");
};
$("mute").onclick = () => {
  muted = !muted;
  $("mute").textContent = muted ? "声音关" : "声音开";
  if (!muted) ensureAudio();
  if (audio?.ctx.state === "suspended") audio.ctx.resume();
};

window.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (menu.keydown(event)) return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (event.code === "ArrowLeft" || event.code === "KeyA") nudge(-1);
  if (event.code === "ArrowRight" || event.code === "KeyD") nudge(1);
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
