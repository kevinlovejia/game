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
    const heading = player ? player.heading : baseYaw;
    const hx = Math.sin(heading);
    const hz = Math.cos(heading);
    const back = 7.4;
    desired.set(target.x - hx * back + shake.x, target.y + 2.45 + shake.y, target.z - hz * back);
    look.set(target.x + hx * 6, target.y + 0.85, target.z + hz * 6);
    const speedMs = player ? player.speed : 0;
    const nitro = player?.nitroOn ? 1 : 0;
    smoothFov = THREE.MathUtils.damp(smoothFov, 56 + (speedMs / 70) * 12 + nitro * 10, 4, dt);
  }
  const blend = spinning ? 1 - Math.pow(0.01, dt) : 1 - Math.pow(0.0008, dt);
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

function inputState() {
  let steer = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) steer -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) steer += 1;
  return {
    steer,
    drift: keys.has("ArrowDown") || keys.has("KeyS") || keys.has("ShiftLeft") || keys.has("ShiftRight"),
    nitro: keys.has("Space"),
  };
}

function updateHud() {
  const player = race.player();
  if (!player) return;
  $("speed").textContent = String(Math.round(player.speed * 3.6));
  $("lap").textContent = `${race.lapOf(player)} / 3`;
  $("place").textContent = `${race.placeOf(player)} / ${race.cars.length}`;
  $("nitro-fill").style.width = `${Math.round(player.nitro * 100)}%`;
  fillMini();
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
      show("hud");
    }
  } else if (mode === "running") {
    const player = race.player();
    if (player && race.finished(player)) {
      mode = "finish";
      $("result-title").textContent = race.placeOf(player) === 1 ? "第一名" : `第 ${race.placeOf(player)} 名`;
      $("result-body").textContent = `${player.spec.name} · ${formatTime(race.time())} · 三圈暮城`;
      show("result");
    }
  }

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
  if (player?.justNitro) fx.burstNitro();
  if (player?.scrape && running) fx.scrape();
  fx.update(dt, race.cars);
  const focus = focusOf();
  track.update(focus, now);
  frameCamera(dt, now);
  if (mode === "running") updateHud();
  updateAudio(player?.speed || (hero ? 8 : 0), player?.nitroOn);
  if (mode !== "countdown" && mode !== "running") track.setStartLights("idle");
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
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (event.code === "ArrowLeft" || event.code === "KeyA") nudge(-1);
  if (event.code === "ArrowRight" || event.code === "KeyD") nudge(1);
  if (event.code === "Enter") {
    if (mode === "menu") beginSelect();
    else if (mode === "select") confirmCar();
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
