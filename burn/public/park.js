import { demoPose, matchPlayers, metrics } from "./logic.js";
import { drawLimbs, openRoom } from "./room.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const NAMES = ["橙兔", "青狐"];
const keys = new Set();
const state = {
  playing: false,
  demo: false,
  mode: 1,
  players: [],
  people: [],
};

window.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (event.code.startsWith("Arrow")) event.preventDefault();
});
window.addEventListener("keyup", (event) => keys.delete(event.code));

function makePlayer(index) {
  return {
    index, lane: 1, lanePos: 1, hop: 0, vy: 0, duck: false, jumping: false,
    hearts: 3, invuln: 0, distance: 0, speed: 0.42, spawn: 1.2,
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

function frames() {
  const gap = 36;
  let height = innerHeight - 28;
  let width = height * 9 / 16;
  const maxWidth = state.mode === 1 ? width : (innerWidth - gap - 48) / 2;
  if (width > maxWidth) {
    width = maxWidth;
    height = width * 16 / 9;
  }
  const total = width * state.mode + gap * (state.mode - 1);
  const x0 = (innerWidth - total) / 2;
  const y = (innerHeight - height) / 2;
  return Array.from({ length: state.mode }, (_, index) => ({
    x: x0 + index * (width + gap),
    y,
    w: width,
    h: height,
  }));
}

function project(frame, lane, z, lift = 0) {
  const depth = Math.max(0, Math.min(1, z));
  const horizon = frame.y + frame.h * 0.16;
  const near = frame.y + frame.h * 0.9;
  const y = near + (horizon - near) * depth;
  const half = frame.w * (0.46 + (0.1 - 0.46) * depth);
  const x = frame.x + frame.w / 2 + (lane - 1) * half * 0.78;
  const scale = 0.22 + (1 - depth) * 0.9;
  return { x, y: y - lift * scale, scale, half };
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

function botControl(player) {
  const ahead = player.obstacles
    .filter((item) => !item.hit && item.z < 0.58 && item.z > 0.16)
    .sort((a, b) => a.z - b.z)[0];
  if (!ahead || ahead.lane !== player.lane) return { lane: player.lane, jump: false, duck: false };
  if (ahead.kind === "air") return { lane: player.lane, jump: false, duck: true };
  return { lane: (player.lane + 1) % 3, jump: false, duck: false };
}

function controlFor(player, person, dt) {
  if (state.demo) return botControl(player);
  const key = keyControl(player.index);
  if (key.using) return key;
  return poseControl(person, player, dt) || { lane: player.lane, jump: false, duck: false };
}

function updatePlayer(player, person, dt) {
  if (!player.alive) return;
  const control = controlFor(player, person, dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.jumpLock = Math.max(0, player.jumpLock - dt);
  player.duck = !player.jumping && control.duck;
  if (control.lane !== player.lane) player.lane = control.lane;
  player.lanePos += (player.lane - player.lanePos) * Math.min(1, dt * 9);
  if (control.jump && !player.jumping && player.jumpLock <= 0 && !player.duck) {
    player.jumping = true;
    player.vy = -920;
    player.jumpLock = 0.5;
  }
  if (player.jumping) {
    player.vy += 2500 * dt;
    player.hop += player.vy * dt;
    if (player.hop >= 0) {
      player.hop = 0;
      player.vy = 0;
      player.jumping = false;
    }
  } else player.hop = 0;
  player.run += dt;
  player.distance += player.speed * dt * 18;
  player.speed = Math.min(0.72, player.speed + dt * 0.012);
  player.spawn -= dt;
  if (player.spawn <= 0) {
    player.obstacles.push({
      lane: Math.floor(Math.random() * 3),
      kind: Math.random() < 0.42 ? "air" : "ground",
      z: 1.12,
      hit: false,
    });
    player.spawn = Math.max(0.75, 1.55 - player.distance / 220);
  }
  for (const item of player.obstacles) item.z -= player.speed * dt;
  player.obstacles = player.obstacles.filter((item) => item.z > 0.02);
  for (const item of player.obstacles) {
    if (item.hit || item.lane !== player.lane || item.z > 0.22 || item.z < 0.1) continue;
    const cleared = item.kind === "ground" ? player.jumping && player.hop < -50 : player.duck;
    if (cleared) continue;
    item.hit = true;
    if (player.invuln <= 0) {
      player.hearts -= 1;
      player.invuln = 1.15;
      if (player.hearts <= 0) player.alive = false;
    }
  }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function paintBackdrop() {
  const sky = ctx.createLinearGradient(0, 0, 0, innerHeight);
  sky.addColorStop(0, "#1d4d3a");
  sky.addColorStop(1, "#0d241c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, innerWidth, innerHeight);
}

function drawTree(x, y, scale, kind) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(0, 8, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6b4428";
  roundRect(-4, -6, 8, 18, 2);
  ctx.fill();
  const greens = kind ? ["#2f8f4e", "#3eaf62", "#8ed56a"] : ["#1f6b45", "#2f8f55", "#67c07a"];
  greens.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -18 - index * 12, 18 - index * 2, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawMushroom(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.ellipse(0, 8, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  const stem = ctx.createLinearGradient(-8, 0, 8, 0);
  stem.addColorStop(0, "#f3e2c4");
  stem.addColorStop(1, "#fffaf0");
  ctx.fillStyle = stem;
  roundRect(-7, -8, 14, 18, 4);
  ctx.fill();
  const cap = ctx.createLinearGradient(0, -28, 0, -6);
  cap.addColorStop(0, "#ff8d9a");
  cap.addColorStop(1, "#e23d55");
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.ellipse(0, -12, 22, 14, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(-7, -18, 3, 0, Math.PI * 2);
  ctx.arc(6, -15, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBird(x, y, scale, flap) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,0.15)";
  ctx.beginPath();
  ctx.ellipse(0, 16, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe27a";
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff8df";
  ctx.beginPath();
  ctx.ellipse(-14, -2 - flap, 12, 5, -0.5, 0, Math.PI * 2);
  ctx.ellipse(14, -2 - flap, 12, 5, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff8a3d";
  ctx.beginPath();
  ctx.moveTo(12, 2);
  ctx.lineTo(20, 4);
  ctx.lineTo(12, 6);
  ctx.fill();
  ctx.fillStyle = "#2a2340";
  ctx.beginPath();
  ctx.arc(6, -2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAnimal(point, player) {
  const { x, y, scale } = point;
  const squash = player.duck ? 0.58 : 1;
  const bob = player.jumping ? 0 : Math.sin(player.run * 11) * 2;
  const step = player.jumping ? 0 : Math.sin(player.run * 11);
  const fur = player.index === 0
    ? { light: "#ffc9a2", mid: "#ff7a3c", dark: "#d24e16", inner: "#ffd4de" }
    : { light: "#c9fff4", mid: "#2ec4ae", dark: "#0d7568", inner: "#fff6cf" };
  ctx.save();
  ctx.translate(x, y + bob * scale);
  ctx.scale(scale * 1.35, scale * 1.35 * squash);
  ctx.fillStyle = "rgba(18,36,24,0.22)";
  ctx.beginPath();
  ctx.ellipse(0, 20, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = fur.dark;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-8, 2);
  ctx.lineTo(-11, 14 + step * 5);
  ctx.moveTo(8, 2);
  ctx.lineTo(11, 14 - step * 5);
  ctx.stroke();
  ctx.fillStyle = fur.dark;
  ctx.beginPath();
  ctx.ellipse(-11, 15 + step * 5, 4, 2.4, 0, 0, Math.PI * 2);
  ctx.ellipse(11, 15 - step * 5, 4, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createLinearGradient(0, -30, 0, 12);
  body.addColorStop(0, fur.light);
  body.addColorStop(1, fur.mid);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, -4, 15, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = fur.mid;
  ctx.beginPath();
  ctx.arc(0, -20, 10, 0, Math.PI * 2);
  ctx.fill();
  if (player.index === 0) {
    ctx.fillStyle = fur.light;
    ctx.beginPath();
    ctx.ellipse(-6, -38, 4.2, 13, -0.18, 0, Math.PI * 2);
    ctx.ellipse(6, -38, 4.2, 13, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fur.inner;
    ctx.beginPath();
    ctx.ellipse(-6, -37, 2, 8, -0.18, 0, Math.PI * 2);
    ctx.ellipse(6, -37, 2, 8, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 10, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = fur.dark;
    ctx.beginPath();
    ctx.moveTo(-8, -26);
    ctx.lineTo(-13, -42);
    ctx.lineTo(-1, -24);
    ctx.moveTo(8, -26);
    ctx.lineTo(13, -42);
    ctx.lineTo(1, -24);
    ctx.fill();
    ctx.fillStyle = fur.inner;
    ctx.beginPath();
    ctx.moveTo(-5, -28);
    ctx.lineTo(-8, -38);
    ctx.lineTo(-1, -26);
    ctx.moveTo(5, -28);
    ctx.lineTo(8, -38);
    ctx.lineTo(1, -26);
    ctx.fill();
    ctx.fillStyle = fur.light;
    ctx.beginPath();
    ctx.ellipse(0, 12, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 13, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRoad(frame, player) {
  ctx.save();
  roundRect(frame.x - 8, frame.y - 8, frame.w + 16, frame.h + 16, 28);
  ctx.fillStyle = "#071610";
  ctx.fill();
  ctx.clip();
  const sky = ctx.createLinearGradient(0, frame.y, 0, frame.y + frame.h);
  sky.addColorStop(0, "#79c8ff");
  sky.addColorStop(0.42, "#d9f3ff");
  sky.addColorStop(1, "#b7e7c2");
  ctx.fillStyle = sky;
  ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
  ctx.fillStyle = "#ffe7a3";
  ctx.beginPath();
  ctx.arc(frame.x + frame.w * 0.78, frame.y + frame.h * 0.12, frame.w * 0.08, 0, Math.PI * 2);
  ctx.fill();

  const near = project(frame, 1, 0);
  const far = project(frame, 1, 1);
  ctx.beginPath();
  ctx.moveTo(frame.x, near.y + 30);
  ctx.lineTo(frame.x + frame.w, near.y + 30);
  ctx.lineTo(far.x + far.half * 1.8, far.y);
  ctx.lineTo(far.x - far.half * 1.8, far.y);
  ctx.closePath();
  const grass = ctx.createLinearGradient(0, far.y, 0, near.y);
  grass.addColorStop(0, "#67b85a");
  grass.addColorStop(1, "#3e8d45");
  ctx.fillStyle = grass;
  ctx.fill();

  ctx.beginPath();
  const leftFar = project(frame, 0, 1);
  const rightFar = project(frame, 2, 1);
  const leftNear = project(frame, 0, 0);
  const rightNear = project(frame, 2, 0);
  ctx.moveTo(leftNear.x - leftNear.half * 0.35, leftNear.y);
  ctx.lineTo(rightNear.x + rightNear.half * 0.35, rightNear.y);
  ctx.lineTo(rightFar.x + rightFar.half * 0.2, rightFar.y);
  ctx.lineTo(leftFar.x - leftFar.half * 0.2, leftFar.y);
  ctx.closePath();
  const dirt = ctx.createLinearGradient(0, far.y, 0, near.y);
  dirt.addColorStop(0, "#e7c98a");
  dirt.addColorStop(1, "#c99555");
  ctx.fillStyle = dirt;
  ctx.fill();

  const laneNow = player.lanePos;
  const nearL = project(frame, laneNow - 0.46, 0.05);
  const nearR = project(frame, laneNow + 0.46, 0.05);
  const farR = project(frame, laneNow + 0.46, 0.82);
  const farL = project(frame, laneNow - 0.46, 0.82);
  ctx.beginPath();
  ctx.moveTo(nearL.x, nearL.y);
  ctx.lineTo(nearR.x, nearR.y);
  ctx.lineTo(farR.x, farR.y);
  ctx.lineTo(farL.x, farL.y);
  ctx.closePath();
  ctx.fillStyle = "rgba(255,246,214,0.34)";
  ctx.fill();

  const dash = player.distance * 0.03;
  for (let i = 0; i < 7; i += 1) {
    const z = ((i / 7) + dash) % 1;
    const mark = project(frame, 1, z);
    ctx.fillStyle = "rgba(255,248,230,0.7)";
    ctx.fillRect(mark.x - 2 * mark.scale, mark.y, 4 * mark.scale, 10 * mark.scale);
  }

  for (let lane = 0; lane < 2; lane += 1) {
    ctx.beginPath();
    for (let step = 0; step <= 8; step += 1) {
      const z = step / 8;
      const edge = project(frame, lane + 0.5, z);
      if (step === 0) ctx.moveTo(edge.x, edge.y);
      else ctx.lineTo(edge.x, edge.y);
    }
    ctx.strokeStyle = "rgba(255,248,230,0.55)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const scroll = player.distance * 0.03;
  const sprites = player.obstacles.map((item) => ({
    kind: item.kind,
    z: item.z,
    lane: item.lane,
    flap: Math.sin(player.run * 14) * 4,
  }));
  for (let i = 0; i < 8; i += 1) {
    sprites.push({
      kind: "tree",
      z: ((i / 8) + scroll) % 1,
      lane: i % 2 === 0 ? -0.55 : 2.55,
      leafy: i % 3 === 0,
    });
  }
  sprites.push({ kind: "hero", z: 0.14, lane: player.lanePos });
  sprites.sort((a, b) => b.z - a.z);
  for (const sprite of sprites) {
    const lift = sprite.kind === "hero" ? Math.max(0, -player.hop) * 0.12 : sprite.kind === "air" ? 78 : 0;
    const point = project(frame, sprite.lane, sprite.z, lift);
    if (sprite.kind === "hero" && player.alive) drawAnimal(point, player);
    else if (sprite.kind === "tree") drawTree(point.x, point.y, point.scale * 1.2, sprite.leafy);
    else if (sprite.kind === "ground") drawMushroom(point.x, point.y, point.scale);
    else if (sprite.kind === "air") drawBird(point.x, point.y, point.scale, sprite.flap);
  }
  if (!player.alive) {
    ctx.fillStyle = "#163024";
    ctx.font = "700 36px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("休息一下", frame.x + frame.w / 2, frame.y + frame.h * 0.5);
    ctx.textAlign = "left";
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(255,246,214,0.85)";
  ctx.lineWidth = 8;
  roundRect(frame.x - 4, frame.y - 4, frame.w + 8, frame.h + 8, 26);
  ctx.stroke();
  ctx.fillStyle = "#163024";
  ctx.font = "700 26px Segoe UI, Microsoft YaHei, sans-serif";
  const hearts = "●".repeat(player.hearts) + "○".repeat(Math.max(0, 3 - player.hearts));
  ctx.fillText(`${NAMES[player.index]}  ${hearts}  ${Math.floor(player.distance)} 米`, frame.x + 18, frame.y + 40);
  ctx.restore();
}

function frameStep(dt) {
  if (!state.playing) return;
  const people = state.demo
    ? [0, 1].slice(0, state.mode).map((index) => ({
      hipX: 0.34 + index * 0.32,
      vis: 1,
      pts: demoPose("jack", performance.now() / 1000 + index, 0.34 + index * 0.32),
    }))
    : matchPlayers(state.people, state.mode);
  state.players.forEach((player, index) => updatePlayer(player, people[index], dt));
  paintBackdrop();
  const boards = frames();
  state.players.forEach((player, index) => {
    drawRoad(boards[index], player);
    const person = people[index];
    if (!person) return;
    const board = boards[index];
    const side = index === 0 ? board.x - 150 : board.x + board.w + 16;
    drawLimbs(ctx, person, player.index === 0 ? "#ff8a3d" : "#19c2b0", {
      x: Math.max(8, side),
      y: board.y + board.h - 230,
      w: 130,
      h: 200,
    });
  });
  if (state.players.every((player) => !player.alive)) {
    state.playing = false;
    const best = Math.max(...state.players.map((player) => player.distance));
    document.getElementById("over-title").textContent = "今天跑到这里";
    document.getElementById("over-body").textContent = `最远 ${Math.floor(best)} 米。蘑菇要跳，飞鸟要蹲，左右就是旁边那条路。`;
    document.getElementById("over").hidden = false;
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
    document.getElementById("see").textContent = `${room.ready ? "摄像头识别好了" : "正在准备"} · ${room.phone ? "手机已连上" : "还没看到手机"}。方向键：左、右换路，上跳，下蹲。`;
  },
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!state.playing) paintBackdrop();
  frameStep(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
