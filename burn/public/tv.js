import { createChooser } from "./pose-menu.js";
import {
  buildPlan,
  createCounter,
  demoPose,
  frameOK,
  kcalPerSec,
  matchPlayers,
  mirrorPerson,
  planSeconds,
  smoothPerson,
  standPose,
  walkMinutes,
} from "./logic.js";

const $ = (id) => document.getElementById(id);
const menu = createChooser();
const params = new URLSearchParams(location.search);
const FAST = params.has("fast");

const state = {
  mode: 1,
  rounds: 2,
  weights: [65, 55],
  sound: true,
  phoneOn: false,
  modelReady: false,
  demo: false,
  manualPause: false,
  finishedAll: false,
  phase: "setup",
  plan: [],
  index: 0,
  left: 0,
  total: 0,
  targets: [],
  filtered: [],
  counters: [],
  lastHit: [],
  lastRep: [],
  praiseUntil: [],
  segReps: [],
  stats: [],
  gotFrame: 0,
  fps: 0,
  frameMarks: [],
  livePeople: [],
};

const BONES = [
  ["ls", "rs"], ["ls", "le"], ["le", "lw"], ["rs", "re"], ["re", "rw"],
  ["ls", "lh"], ["rs", "rh"], ["lh", "rh"], ["lh", "lk"], ["lk", "la"],
  ["rh", "rk"], ["rk", "ra"], ["nose", "ls"], ["nose", "rs"],
];

let audioCtx = null;
let landmarker = null;
let socket = null;
let socketGen = 0;
let lastTick = performance.now();

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem("burn-room") || "{}");
  } catch {
    return {};
  }
}

function saveSettings() {
  localStorage.setItem("burn-room", JSON.stringify({
    mode: state.mode,
    rounds: state.rounds,
    weights: state.weights,
    sound: state.sound,
  }));
}

function show(name) {
  for (const id of ["setup", "play", "done"]) $(`view-${id}`).hidden = id !== name;
  state.phase = name === "play" ? state.phase : name;
}

function minutes(rounds) {
  return Math.max(1, Math.round(planSeconds(rounds) / 60));
}

function renderChoices() {
  const saved = loadSettings();
  state.mode = saved.mode === 2 ? 2 : 1;
  state.rounds = [1, 2, 3].includes(saved.rounds) ? saved.rounds : 2;
  if (Array.isArray(saved.weights) && saved.weights.length) state.weights = saved.weights;
  if (typeof saved.sound === "boolean") state.sound = saved.sound;
  $("rounds").innerHTML = [1, 2, 3].map((rounds) => {
    const label = ["快速", "标准", "加长"][rounds - 1];
    return `<button type="button" data-rounds="${rounds}" class="${rounds === state.rounds ? "on" : ""}">${label} · ${minutes(rounds)} 分钟</button>`;
  }).join("");
  for (const button of $("mode").querySelectorAll("button")) {
    button.classList.toggle("on", Number(button.dataset.mode) === state.mode);
  }
  renderWeights();
  $("sound").textContent = state.sound ? "声音开" : "声音关";
}

function renderWeights() {
  const box = $("weights");
  box.innerHTML = "";
  for (let i = 0; i < state.mode; i++) {
    const wrap = document.createElement("div");
    const who = state.mode === 2 ? (i === 0 ? "左边的人" : "右边的人") : "体重";
    wrap.innerHTML = `<div class="dim">${who}</div><div class="stepper"><button type="button" data-dir="-1">−</button><b>${state.weights[i] || 65}</b><button type="button" data-dir="1">+</button><span>公斤</span></div>`;
    wrap.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", () => {
        const next = Math.max(35, Math.min(180, (state.weights[i] || 65) + Number(button.dataset.dir)));
        state.weights[i] = next;
        wrap.querySelector("b").textContent = String(next);
        saveSettings();
      });
    });
    box.appendChild(wrap);
  }
}

function statusLine() {
  const bits = [state.modelReady ? "识别已就绪" : "正在准备识别模型"];
  bits.push(state.phoneOn ? "手机已连上" : "手机未连上");
  const seen = state.targets.filter((person) => person && frameOK(person)).length;
  if (state.gotFrame) bits.push(`看到 ${seen} 个人`);
  $("see").textContent = bits.join(" · ");
}

function connect() {
  const gen = ++socketGen;
  const protocol = location.protocol === "https:" ? "wss://" : "ws://";
  const ws = new WebSocket(protocol + location.host);
  socket = ws;
  ws.binaryType = "arraybuffer";
  ws.onopen = () => ws.send(JSON.stringify({ type: "hello", role: "tv" }));
  ws.onmessage = (event) => {
    if (typeof event.data !== "string") {
      onFrame(event.data);
      return;
    }
    const msg = JSON.parse(event.data);
    if (msg.type === "room") {
      state.phoneOn = msg.phones > 0;
      statusLine();
    }
  };
  ws.onclose = () => {
    state.phoneOn = false;
    statusLine();
    if (gen === socketGen) setTimeout(connect, 800);
  };
}

async function loadModel() {
  let vision;
  for (const href of ["/mediapipe/vision_bundle.mjs", "/mediapipe/vision_bundle.js"]) {
    try {
      vision = await import(href);
      break;
    } catch {
      vision = null;
    }
  }
  if (!vision) {
    $("see").textContent = "识别组件没有加载。确认已运行 npm start。";
    return;
  }
  const files = await vision.FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const create = (delegate) => vision.PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/models/pose_landmarker_lite.task", delegate },
    runningMode: "IMAGE",
    numPoses: 2,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  });
  try {
    landmarker = await create("GPU");
  } catch {
    landmarker = await create("CPU");
  }
  state.modelReady = true;
  statusLine();
}

function toPeople(result) {
  return (result?.landmarks || []).map((landmarks) => {
    const get = (index) => {
      const point = landmarks[index];
      return [point.x, point.y, point.visibility ?? 1];
    };
    const pts = {
      nose: get(0),
      ls: get(11), rs: get(12),
      le: get(13), re: get(14),
      lw: get(15), rw: get(16),
      lh: get(23), rh: get(24),
      lk: get(25), rk: get(26),
      la: get(27), ra: get(28),
    };
    const hipX = (pts.lh[0] + pts.rh[0]) / 2;
    const vis = ["ls", "rs", "lh", "rh", "lk", "rk", "la", "ra"].reduce((sum, key) => sum + (pts[key][2] || 0), 0) / 8;
    return mirrorPerson({ hipX, vis, pts });
  });
}

let busy = false;
let pending = null;
function onFrame(buffer) {
  pending = buffer;
  pumpFrames();
}

async function pumpFrames() {
  if (busy || !pending || !landmarker || state.demo) return;
  const frame = pending;
  pending = null;
  busy = true;
  const started = performance.now();
  try {
    const bitmap = await createImageBitmap(new Blob([frame]));
    const people = toPeople(landmarker.detect(bitmap));
    bitmap.close();
    state.livePeople = people;
    acceptPeople(people, performance.now());
    if (socket?.readyState === 1) socket.send(JSON.stringify({ type: "pose", people }));
    state.frameMarks.push(started);
    state.frameMarks = state.frameMarks.filter((mark) => started - mark < 1000);
    state.fps = state.frameMarks.length;
  } catch {
    /* 跳过一帧坏画面 */
  } finally {
    busy = false;
    if (pending) pumpFrames();
  }
}

function burnChoices() {
  const items = [];
  const add = (el, key) => { if (el) items.push({ key, el }); };
  if (!$("view-setup").hidden) {
    add(document.querySelector("#view-setup .back"), "back");
    $("mode").querySelectorAll("button").forEach((el) => add(el, `mode-${el.dataset.mode}`));
    $("rounds").querySelectorAll("button").forEach((el) => add(el, `rounds-${el.dataset.rounds}`));
    $("weights").querySelectorAll("button").forEach((el, i) => add(el, `weight-${i}-${el.dataset.dir}`));
    add($("start"), "start");
    add($("demo"), "demo");
    add($("full"), "full");
  } else if (!$("view-done").hidden) {
    add($("again"), "again");
    add($("home"), "home");
  } else if (!$("view-play").hidden && state.manualPause) {
    add($("sound"), "sound");
    add($("pause"), "pause");
    add($("skip"), "skip");
    add($("end"), "end");
  }
  return items;
}

function acceptPeople(list, now) {
  menu.feed(list);
  const matched = matchPlayers(list, state.mode);
  state.raw = matched;
  state.filtered = matched.map((person, index) => smoothPerson(state.filtered[index], person, 0.5));
  state.targets = state.filtered;
  state.gotFrame = now;
  if (state.phase === "work") consumeReps(now, matched);
  if ($("view-setup").hidden === false) statusLine();
}

function freshBodies(now) {
  if (state.demo) return state.mode;
  if (now - state.gotFrame > 1000) return 0;
  return state.targets.filter((person) => person && frameOK(person)).length;
}

function segment() {
  return state.plan[state.index];
}

function enter(phase, seconds, move) {
  state.phase = phase;
  state.left = seconds;
  state.total = Math.max(0.001, seconds);
  state.manualPause = false;
  $("pause").textContent = "暂停";
  $("view-play").dataset.phase = move?.cooldown ? "cooldown" : phase === "work" ? "work" : phase;
  const names = { countdown: "准备", rest: "休息", work: move?.warmup ? "热身" : move?.cooldown ? "放松" : "训练" };
  $("kicker").textContent = names[phase] || "";
  $("move-name").textContent = move?.name || "";
  $("move-hint").textContent = move?.hint || "";
  if (phase === "work") {
    state.counters = Array.from({ length: state.mode }, () => createCounter(move.id));
    state.segReps = Array.from({ length: state.mode }, () => 0);
    state.lastHit = Array.from({ length: state.mode }, () => ({ cue: "准备动作" }));
    buildBoards();
    say(move.name);
    beep(520, 0.12, "triangle");
  } else if (phase === "rest") {
    say(`休息。下一段，${move.name}`);
    beep(440, 0.16, "sine");
  } else if (phase === "countdown") {
    say(`准备。${move.name}`);
  }
  renderPlay(performance.now());
}

function startSession(demo) {
  if (!demo && !state.phoneOn) {
    $("see").textContent = "先用手机扫码，打开摄像头";
    return;
  }
  if (!demo && !state.modelReady) {
    $("see").textContent = "识别模型还没准备好";
    return;
  }
  state.demo = demo;
  state.finishedAll = false;
  state.plan = buildPlan(state.rounds).map((item) => FAST ? { ...item, sec: 3, rest: item.rest ? 1 : 0 } : item);
  state.index = 0;
  state.stats = Array.from({ length: state.mode }, () => ({
    reps: 0, score: 0, kcal: 0, combo: 0, bestCombo: 0, byMove: {},
  }));
  state.lastRep = Array.from({ length: state.mode }, () => 0);
  state.praiseUntil = Array.from({ length: state.mode }, () => 0);
  state.filtered = [];
  unlockAudio();
  show("play");
  document.documentElement.requestFullscreen?.().catch(() => {});
  enter("countdown", FAST ? 1 : 4, segment());
}

function advance() {
  const move = segment();
  if (!move) return finish(true);
  if (state.phase === "countdown") return enter("work", move.sec, move);
  if (state.phase === "work") {
    awardZone();
    if (move.rest > 0 && state.plan[state.index + 1]) {
      return enter("rest", move.rest, state.plan[state.index + 1]);
    }
    state.index += 1;
    if (!segment()) return finish(true);
    return enter("work", segment().sec, segment());
  }
  if (state.phase === "rest") {
    state.index += 1;
    if (!segment()) return finish(true);
    return enter("work", segment().sec, segment());
  }
}

function awardZone() {
  const move = segment();
  if (!move || move.lo <= 0) return;
  state.segReps.forEach((reps, index) => {
    if (reps >= move.lo && reps <= move.hi + 2) state.stats[index].score += 200;
  });
}

function finish(all) {
  state.finishedAll = all;
  state.phase = "done";
  say(all ? "这一轮做完了" : "先做到这里");
  renderDone();
  show("done");
}

function consumeReps(now, people) {
  const move = segment();
  people.forEach((person, index) => {
    const hit = state.counters[index].push(person, now);
    state.lastHit[index] = hit;
    if (!hit.rep) return;
    const stats = state.stats[index];
    if (now - state.lastRep[index] > 3500) stats.combo = 1;
    else stats.combo = Math.min(8, stats.combo + 1);
    state.lastRep[index] = now;
    state.praiseUntil[index] = now + 700;
    stats.bestCombo = Math.max(stats.bestCombo, stats.combo);
    stats.reps += 1;
    stats.score += 50 * stats.combo;
    stats.byMove[move.name] = (stats.byMove[move.name] || 0) + 1;
    state.segReps[index] += 1;
    beep(620 + stats.combo * 30, 0.045, "square", 0.02);
  });
}

function tick(dt, now) {
  if (state.demo && (state.phase === "work" || state.phase === "countdown")) {
    const id = segment()?.id;
    if (id) {
      const centers = state.mode === 2 ? [0.36, 0.64] : [0.5];
      acceptPeople(centers.map((cx, index) => ({
        hipX: cx,
        vis: 1,
        pts: demoPose(id, now / 1000 + index * 0.35, cx),
      })), now);
    }
  }
  if (state.phase !== "work" && state.phase !== "rest" && state.phase !== "countdown") return;
  const move = segment();
  const hold = state.phase === "work" && !state.demo && freshBodies(now) < state.mode;
  const running = !state.manualPause && !hold;
  if (running) state.left -= dt;
  if (state.phase === "work" && running) {
    state.stats.forEach((stats, index) => {
      const recent = now - state.lastRep[index] < 2500;
      const holding = state.lastHit[index]?.holding;
      let met = 0;
      if (move.cooldown) met = holding ? move.met : 1.6;
      else if (recent) met = move.met;
      else if (freshBodies(now) > index) met = 2.3;
      stats.kcal += kcalPerSec(met, state.weights[index] || 65) * dt;
    });
  }
  if (state.left <= 0) advance();
  else renderPlay(now, hold);
}

function buildBoards() {
  const move = segment();
  $("boards").innerHTML = state.stats.map((_, index) => {
    const who = state.mode === 2 ? (index === 0 ? "左边" : "右边") : "";
    return `<div class="board"><div class="who">${who}</div><div class="reps"><b>0</b><span>次</span></div><div class="sub"><span class="combo"></span> <span class="zone"></span></div><div class="meter"${move.hi ? "" : " hidden"}><em></em><i></i></div></div>`;
  }).join("");
  updateMeters();
}

function updateMeters() {
  const move = segment();
  if (!move) return;
  const cap = Math.max(move.hi * 1.25, move.lo, 1);
  $("boards").querySelectorAll(".board").forEach((board, index) => {
    const reps = state.segReps[index] || 0;
    board.querySelector("b").textContent = String(reps);
    const combo = state.stats[index]?.combo || 0;
    board.querySelector(".combo").textContent = combo >= 2 ? `${combo} 连击` : "";
    board.querySelector(".zone").textContent = move.lo > 0 ? `目标 ${move.lo}–${move.hi}` : "放松";
    const meter = board.querySelector(".meter");
    if (!move.hi) return;
    meter.hidden = false;
    const mark = meter.querySelector("em");
    mark.style.left = `${(move.lo / cap) * 100}%`;
    mark.style.width = `${((move.hi - move.lo) / cap) * 100}%`;
    const bar = meter.querySelector("i");
    bar.style.width = `${Math.min(100, (reps / cap) * 100)}%`;
    bar.className = reps < move.lo ? "" : reps <= move.hi + 2 ? "in" : "over";
  });
}

function renderPlay(now, hold = false) {
  const move = segment();
  const portion = state.plan.length ? (state.index + (1 - state.left / state.total)) / state.plan.length : 0;
  $("progress").style.width = `${Math.max(0, Math.min(1, portion)) * 100}%`;
  $("seg-label").textContent = move?.round ? `第 ${move.round}/${move.rounds} 轮 · ${state.index + 1}/${state.plan.length}` : `${state.index + 1}/${state.plan.length}`;
  const kcal = state.stats.reduce((sum, item) => sum + item.kcal, 0);
  $("kcal-live").textContent = `${kcal.toFixed(1)} 千卡`;
  $("timer-num").textContent = String(Math.max(0, Math.ceil(state.left)));
  $("ring").style.strokeDashoffset = String(100 * (1 - Math.max(0, state.left / state.total)));
  if (state.phase === "work") updateMeters();
  const cues = state.lastHit.map((hit, index) => {
    if (now < state.praiseUntil[index]) return "很好";
    return hit?.cue || "";
  }).filter(Boolean);
  if (state.phase === "rest") $("cue").textContent = "喝口水，看下一个动作";
  else if (state.phase === "countdown") $("cue").textContent = "站好，头到脚都留在画面里";
  else $("cue").textContent = cues[0] || "";
  const banner = $("banner");
  if (state.manualPause) {
    banner.hidden = false;
    banner.textContent = "已暂停";
  } else if (hold) {
    banner.hidden = false;
    banner.textContent = state.mode === 2 ? "两个人都站进画面后继续" : "走进画面后计时才开始";
  } else banner.hidden = true;
  const caption = state.demo ? "演示骨骼" : `识别 ${state.fps} 帧/秒`;
  $("figure-caption").textContent = caption;
  const showMove = state.phase === "rest" ? state.plan[state.index + 1] : move;
  const figures = state.phase === "rest"
    ? [0.5].map((cx) => ({ pts: demoPose(showMove?.id || "jack", now / 1000, cx) }))
    : state.targets;
  drawScene($("live"), figures, state.phase === "rest");
  if (!$("view-setup").hidden) drawScene($("preview"), state.targets, false);
}

function drawScene(canvas, people, coach) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = canvas.clientWidth || 640;
  const height = canvas.clientHeight || 360;
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const list = people?.filter(Boolean).length ? people : [null];
  const paneW = width / list.length;
  const panes = list.map((_, index) => ({ x: paneW * index, w: paneW, h: height }));
  const fits = list.map((person, index) => figureFit(person?.pts, panes[index]));
  const shared = Math.min(...fits.map((fit) => fit?.px || Infinity));
  list.forEach((person, index) => {
    drawFigure(ctx, person?.pts, panes[index], coach ? "#8fd0ff" : ["#ff8a4a", "#ffe08a"][index] || "#ff8a4a", Number.isFinite(shared) ? shared : null);
    if (!person?.pts) {
      ctx.fillStyle = "#a89084";
      ctx.font = "22px Segoe UI, Microsoft YaHei, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("等待全身进入镜头", paneW * index + paneW / 2, height / 2);
    }
  });
}

function figureFit(pts, pane) {
  if (!pts?.lh || !pts?.rh || !pts?.ls || !pts?.rs) return null;
  const hip = [(pts.lh[0] + pts.rh[0]) / 2, (pts.lh[1] + pts.rh[1]) / 2];
  const shoulder = [(pts.ls[0] + pts.rs[0]) / 2, (pts.ls[1] + pts.rs[1]) / 2];
  const torso = Math.max(0.08, Math.hypot((shoulder[0] - hip[0]) * (4 / 3), shoulder[1] - hip[1]));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of Object.values(pts)) {
    if (!pt) continue;
    const x = (pt[0] - hip[0]) * (4 / 3);
    const y = pt[1] - hip[1];
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  let px = (pane.h * 0.62) / Math.max(0.2, maxY - minY);
  const spanX = Math.max(0.2, maxX - minX);
  if (spanX * px > pane.w - 28) px = (pane.w - 28) / spanX;
  px = Math.min(px, (pane.h * 0.34) / torso);
  return { px, hip, minX, maxX, minY, maxY };
}

function drawFigure(ctx, pts, pane, color, sharedPx) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(pane.x, 0, pane.w, pane.h);
  ctx.clip();
  const fit = figureFit(pts, pane);
  if (!fit) {
    ctx.restore();
    return;
  }
  const px = sharedPx || fit.px;
  const { hip, minX, maxX, minY, maxY } = fit;
  const originX = pane.x + pane.w / 2 - ((minX + maxX) / 2) * px;
  const originY = pane.h / 2 - ((minY + maxY) / 2) * px;
  const map = (pt) => [originX + (pt[0] - hip[0]) * (4 / 3) * px, originY + (pt[1] - hip[1]) * px];
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(6, Math.min(12, px * 0.045));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [a, b] of BONES) {
    if (!pts[a] || !pts[b]) continue;
    ctx.beginPath();
    ctx.moveTo(...map(pts[a]));
    ctx.lineTo(...map(pts[b]));
    ctx.stroke();
  }
  const nose = map(pts.nose);
  ctx.beginPath();
  ctx.arc(nose[0], nose[1] - px * 0.03, Math.max(8, px * 0.055), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderDone() {
  const kcal = state.stats.reduce((sum, item) => sum + item.kcal, 0);
  $("done-title").textContent = state.finishedAll ? "这一轮做完了" : "先做到这里也算数";
  $("done-kcal").textContent = `${kcal.toFixed(0)} 千卡`;
  $("done-lead").textContent = "这是按体重估算的消耗，用来看着趋势就好。";
  $("done-cols").innerHTML = state.stats.map((stats, index) => {
    const who = state.mode === 2 ? (index === 0 ? "左边" : "右边") : "这次";
    const moves = Object.entries(stats.byMove).map(([name, reps]) => `<li>${name} ${reps} 次</li>`).join("") || "<li>还没有数到完整动作</li>";
    const walk = walkMinutes(stats.kcal, state.weights[index] || 65);
    return `<div class="col"><h2>${who}</h2><div>${stats.kcal.toFixed(0)} 千卡 · 约等于快走 ${Math.round(walk)} 分钟</div><div>燃点 ${stats.score} · ${stats.reps} 次 · 最高 ${stats.bestCombo} 连击</div><ul class="move-list">${moves}</ul></div>`;
  }).join("");
  $("done-note").textContent = "大肌群间歇做完，今天的活动量已经加上了。膝盖不舒服就到这里，够了。";
}

function say(text) {
  if (!state.sound || !window.speechSynthesis) return;
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "zh-CN";
  utter.rate = 1.05;
  const voice = speechSynthesis.getVoices().find((item) => item.lang?.toLowerCase().startsWith("zh"));
  if (voice) utter.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

function unlockAudio() {
  audioCtx = audioCtx || new AudioContext();
  audioCtx.resume();
}

function beep(freq, dur, type = "sine", gain = 0.035) {
  if (!state.sound || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const amp = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.value = gain;
  osc.connect(amp);
  amp.connect(audioCtx.destination);
  osc.start();
  amp.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
  osc.stop(audioCtx.currentTime + dur);
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  if (!$("view-setup").hidden) {
    drawScene($("preview"), state.targets.length ? state.targets : [null], false);
  }
  tick(dt, now);
  const choosing = !$("view-setup").hidden || !$("view-done").hidden || (!$("view-play").hidden && state.manualPause);
  menu.setEnabled(choosing);
  menu.setItems(burnChoices());
  menu.step(dt);
  requestAnimationFrame(loop);
}

$("mode").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  state.mode = Number(button.dataset.mode);
  for (const item of $("mode").querySelectorAll("button")) item.classList.toggle("on", item === button);
  renderWeights();
  saveSettings();
});
$("rounds").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  state.rounds = Number(button.dataset.rounds);
  for (const item of $("rounds").querySelectorAll("button")) item.classList.toggle("on", item === button);
  saveSettings();
});
$("start").addEventListener("click", () => startSession(false));
$("demo").addEventListener("click", () => startSession(true));
$("full").addEventListener("click", () => document.documentElement.requestFullscreen?.().catch(() => {}));
$("sound").addEventListener("click", () => {
  state.sound = !state.sound;
  $("sound").textContent = state.sound ? "声音开" : "声音关";
  saveSettings();
});
$("pause").addEventListener("click", () => {
  state.manualPause = !state.manualPause;
  $("pause").textContent = state.manualPause ? "继续" : "暂停";
});
$("skip").addEventListener("click", advance);
$("end").addEventListener("click", () => finish(false));
$("again").addEventListener("click", () => startSession(state.demo));
$("home").addEventListener("click", () => {
  show("setup");
  statusLine();
});
window.addEventListener("keydown", (event) => {
  if (menu.keydown(event)) return;
  if (event.code === "Space" && !$("view-play").hidden) {
    event.preventDefault();
    $("pause").click();
  }
});

fetch("/api/info").then((res) => res.json()).then((info) => {
  $("qr").src = info.qr;
  $("url").textContent = info.goPage;
  if (!info.modelReady) $("see").textContent = "识别模型没下载成功。确认笔记本能上网，然后重新运行 npm start。演示仍然可以看。";
}).catch(() => {
  $("see").textContent = "没有连上燃间服务。在 burn 目录运行 npm start。";
});

renderChoices();
connect();
loadModel().catch((error) => {
  console.error(error);
  $("see").textContent = "识别模型没有启动。可以先看演示；正式训练需要模型文件。";
});
requestAnimationFrame(loop);
