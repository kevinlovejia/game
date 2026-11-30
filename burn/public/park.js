import { demoPose, matchPlayers, metrics } from "./logic.js";
import { drawLimbs, openRoom } from "./room.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const COLORS = ["#ff8a3d", "#19c2b0"];
const NAMES = ["橙兔", "青狐"];
const keys = new Set();
const state = {
  playing: false,
  demo: false,
  mode: 1,
  players: [],
  people: [],
  phone: false,
  ready: false,
};

window.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (event.code.startsWith("Arrow")) event.preventDefault();
});
window.addEventListener("keyup", (event) => keys.delete(event.code));

function makePlayer(index) {
  return {
    index, lane: 1, hop: 0, vy: 0, duck: false, jumping: false,
    hearts: 3, invuln: 0, distance: 0, speed: 320, spawn: 1.1,
    obstacles: [], alive: true, run: 0, baseX: null, prevHip: null,
    laneVote: 1, laneCount: 0, jumpLock: 0,
  };
}

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();
window.addEventListener("resize", resize);

function panelOf(index) {
  const width = innerWidth / state.mode;
  return { x: width * index, y: 0, w: width, h: innerHeight };
}

function keyControl(index) {
  const map = index === 0
    ? ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]
    : ["KeyA", "KeyD", "KeyW", "KeyS"];
  const using = map.some((code) => keys.has(code));
  let lane = 1;
  if (keys.has(map[0])) lane = 0;
  else if (keys.has(map[1])) lane = 2;
  return { using, lane, jump: keys.has(map[2]), duck: keys.has(map[3]) };
}

function poseControl(person, player, dt) {
  if (!person?.pts) return null;
  const hipX = (person.pts.lh[0] + person.pts.rh[0]) / 2;
  const hipY = (person.pts.lh[1] + person.pts.rh[1]) / 2;
  if (player.baseX == null) {
    player.baseX = hipX;
    player.prevHip = hipY;
    return { lane: 1, jump: false, duck: false };
  }
  const dx = hipX - player.baseX;
  let vote = 1;
  if (dx < -0.07) vote = 0;
  else if (dx > 0.07) vote = 2;
  if (vote === player.laneVote) player.laneCount += 1;
  else {
    player.laneVote = vote;
    player.laneCount = 1;
  }
  const lane = player.laneCount >= 3 ? vote : player.lane;
  const rise = (player.prevHip - hipY) / Math.max(0.016, dt);
  player.prevHip = hipY;
  const body = metrics(person.pts);
  const duck = Boolean(body && body.depth > 0.4);
  return { lane, jump: rise > 0.7 && !duck, duck };
}

function botControl(player, panel) {
  const charX = panel.w * 0.26;
  const ahead = player.obstacles
    .filter((item) => !item.hit && item.x > charX - 10 && item.x < charX + 240)
    .sort((a, b) => a.x - b.x)[0];
  if (!ahead || ahead.lane !== player.lane) return { lane: player.lane, jump: false, duck: false };
  if (ahead.kind === "air") return { lane: player.lane, jump: false, duck: true };
  return { lane: (player.lane + 1) % 3, jump: false, duck: false };
}

function controlFor(player, panel, person, dt) {
  if (state.demo) return botControl(player, panel);
  const key = keyControl(player.index);
  if (key.using) return key;
  return poseControl(person, player, dt) || { lane: player.lane, jump: false, duck: false };
}

function spawn(player, panel) {
  player.obstacles.push({
    lane: Math.floor(Math.random() * 3),
    kind: Math.random() < 0.42 ? "air" : "ground",
    x: panel.w + 90,
    hit: false,
  });
}

function updatePlayer(player, panel, person, dt) {
  if (!player.alive) return;
  const control = controlFor(player, panel, person, dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.jumpLock = Math.max(0, player.jumpLock - dt);
  player.duck = !player.jumping && control.duck;
  if (control.lane !== player.lane) player.lane = control.lane;
  if (control.jump && !player.jumping && player.jumpLock <= 0 && !player.duck) {
    player.jumping = true;
    player.vy = -860;
    player.jumpLock = 0.5;
  }
  if (player.jumping) {
    player.vy += 2300 * dt;
    player.hop += player.vy * dt;
    if (player.hop >= 0) {
      player.hop = 0;
      player.vy = 0;
      player.jumping = false;
    }
  } else player.hop = 0;
  player.run += dt;
  player.distance += player.speed * dt * 0.025;
  player.speed = Math.min(560, player.speed + dt * 7);
  player.spawn -= dt;
  if (player.spawn <= 0) {
    spawn(player, panel);
    player.spawn = Math.max(0.8, 1.65 - player.distance / 500);
  }
  const charX = panel.w * 0.26;
  for (const item of player.obstacles) item.x -= player.speed * dt;
  player.obstacles = player.obstacles.filter((item) => item.x > -140);
  for (const item of player.obstacles) {
    if (item.hit || item.lane !== player.lane || Math.abs(item.x - charX) > 48) continue;
    const cleared = item.kind === "ground" ? player.jumping && player.hop < -46 : player.duck;
    if (cleared) continue;
    item.hit = true;
    if (player.invuln <= 0) {
      player.hearts -= 1;
      player.invuln = 1.15;
      if (player.hearts <= 0) player.alive = false;
    }
  }
}

function drawAnimal(x, y, color, player, kind) {
  ctx.save();
  ctx.translate(x, y);
  if (player.duck) ctx.scale(1.15, 0.62);
  const bob = player.jumping ? 0 : Math.sin(player.run * 10) * 4;
  ctx.translate(0, bob);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -28, 26, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(22, -48, 18, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff8ea";
  ctx.beginPath();
  ctx.ellipse(24, -42, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  if (kind === 0) {
    ctx.beginPath();
    ctx.ellipse(14, -78, 7, 18, -0.3, 0, Math.PI * 2);
    ctx.ellipse(28, -80, 7, 18, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(10, -58);
    ctx.lineTo(4, -78);
    ctx.lineTo(22, -60);
    ctx.fill();
    ctx.fillRect(-28, -18, 22, 8);
  }
  ctx.strokeStyle = "#2a2340";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  const leg = player.jumping ? -10 : Math.sin(player.run * 10) * 8;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(-12, 16 + leg);
  ctx.moveTo(8, -8);
  ctx.lineTo(12, 16 - leg);
  ctx.stroke();
  ctx.restore();
}

function drawMushroom(x, y) {
  ctx.fillStyle = "#fff6ea";
  ctx.fillRect(x - 8, y - 28, 16, 28);
  ctx.fillStyle = "#ff5d73";
  ctx.beginPath();
  ctx.ellipse(x, y - 34, 28, 16, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x - 8, y - 40, 4, 0, Math.PI * 2);
  ctx.arc(x + 8, y - 36, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawBird(x, y) {
  ctx.fillStyle = "#ffe66d";
  ctx.beginPath();
  ctx.ellipse(x, y, 26, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffffcc";
  ctx.beginPath();
  ctx.ellipse(x - 10, y - 12, 14, 7, -0.4, 0, Math.PI * 2);
  ctx.ellipse(x + 12, y - 8, 12, 6, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a2340";
  ctx.beginPath();
  ctx.arc(x + 16, y - 2, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawWorld(player, panel, person) {
  const sky = ctx.createLinearGradient(0, 0, 0, panel.h);
  sky.addColorStop(0, "#8fd6ff");
  sky.addColorStop(1, "#fff6d2");
  ctx.fillStyle = sky;
  ctx.fillRect(panel.x, 0, panel.w, panel.h);
  ctx.fillStyle = "#ffe28a";
  ctx.beginPath();
  ctx.arc(panel.x + panel.w * 0.82, 78, 36, 0, Math.PI * 2);
  ctx.fill();
  const trackTop = panel.h * 0.28;
  const trackH = panel.h * 0.2;
  for (let lane = 0; lane < 3; lane += 1) {
    ctx.fillStyle = lane === 1 ? "#8ed56a" : "#74c456";
    ctx.fillRect(panel.x, trackTop + lane * trackH, panel.w, trackH - 10);
  }
  const charX = panel.x + panel.w * 0.26;
  const foot = trackTop + player.lane * trackH + trackH * 0.55;
  for (const item of player.obstacles) {
    const y = trackTop + item.lane * trackH + (item.kind === "air" ? trackH * 0.28 : trackH * 0.72);
    if (item.kind === "air") drawBird(panel.x + item.x, y);
    else drawMushroom(panel.x + item.x, y);
  }
  if (player.alive) drawAnimal(charX, foot + player.hop, COLORS[player.index], player, player.index);
  else {
    ctx.fillStyle = "#2a2340";
    ctx.font = "700 32px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.fillText("休息一下", panel.x + 24, panel.h * 0.5);
  }
  if (state.mode === 2) {
    ctx.fillStyle = "#fff6d2";
    ctx.fillRect(panel.x + panel.w - 5, 0, 10, panel.h);
  }
  ctx.fillStyle = "#2a2340";
  ctx.font = "700 28px Segoe UI, Microsoft YaHei, sans-serif";
  ctx.fillText(`${NAMES[player.index]}  ${"♥".repeat(player.hearts)}${"♡".repeat(Math.max(0, 3 - player.hearts))}  ${Math.floor(player.distance)}米`, panel.x + 20, 48);
  if (person) drawLimbs(ctx, person, COLORS[player.index], { x: panel.x + panel.w - 150, y: panel.h - 210, w: 130, h: 180 });
}

function frame(dt) {
  if (!state.playing) return;
  const people = state.demo
    ? [0, 1].slice(0, state.mode).map((index) => ({
      hipX: 0.35 + index * 0.3,
      vis: 1,
      pts: demoPose("jack", performance.now() / 1000 + index, 0.35 + index * 0.3),
    }))
    : matchPlayers(state.people, state.mode);
  state.players.forEach((player, index) => updatePlayer(player, panelOf(index), people[index], dt));
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  state.players.forEach((player, index) => drawWorld(player, panelOf(index), people[index]));
  if (state.players.every((player) => !player.alive)) {
    state.playing = false;
    const best = Math.max(...state.players.map((player) => player.distance));
    document.getElementById("over-title").textContent = "今天跑到这里";
    document.getElementById("over-body").textContent = `最远 ${Math.floor(best)} 米。蘑菇要跳，飞鸟要蹲，旁边还有别的小路。`;
    document.getElementById("over").hidden = false;
    document.getElementById("hud").hidden = true;
  }
}

function begin(mode, demo) {
  state.mode = mode;
  state.demo = demo;
  state.players = Array.from({ length: mode }, (_, index) => makePlayer(index));
  state.playing = true;
  document.getElementById("menu").hidden = true;
  document.getElementById("over").hidden = true;
}

document.getElementById("one").onclick = () => begin(1, false);
document.getElementById("two").onclick = () => begin(2, false);
document.getElementById("demo").onclick = () => begin(2, true);
document.getElementById("retry").onclick = () => begin(state.mode, state.demo);

openRoom({
  onPeople(list) { state.people = list; },
  onStatus(room) {
    state.phone = room.phone;
    state.ready = room.ready;
    document.getElementById("see").textContent = `${room.ready ? "摄像头识别好了" : "正在准备"} · ${room.phone ? "手机已连上" : "还没看到手机"}。方向键也能玩：上跳、下蹲、左右换路。`;
  },
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
