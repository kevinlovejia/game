import { buildCarePlan, createCounter, demoPose, frameOK, kcalPerSec, matchPlayers, smoothPerson } from "./logic.js";
import { drawLimbs, openRoom } from "./room.js";
import { createChooser } from "./pose-menu.js";

const $ = (id) => document.getElementById(id);
const KG = 70;
const state = {
  demo: false,
  phase: "setup",
  plan: buildCarePlan(),
  index: 0,
  left: 0,
  total: 1,
  pause: false,
  reps: 0,
  kcal: 0,
  byMove: {},
  counter: null,
  cue: "站好",
  person: null,
  got: 0,
  phone: false,
  ready: false,
};

function show(name) {
  for (const id of ["setup", "play", "done"]) $(id).hidden = id !== name;
  state.phase = name === "play" ? state.phase : name;
}

function segment() {
  return state.plan[state.index];
}

function say(text) {
  if (!window.speechSynthesis) return;
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "zh-CN";
  utter.rate = 1.02;
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

function enter(phase) {
  const move = phase === "rest" ? state.plan[state.index + 1] : segment();
  state.phase = phase;
  state.left = phase === "countdown" ? 4 : phase === "rest" ? segment().rest : move.sec;
  state.total = Math.max(1, state.left);
  state.pause = false;
  $("pause").textContent = "暂停";
  $("kicker").textContent = phase === "rest" ? "休息" : move.warmup ? "热身" : move.cooldown ? "放松" : "练习";
  $("move").textContent = move.name;
  $("hint").textContent = move.hint;
  if (phase === "work") {
    state.counter = createCounter(move.id);
    state.reps = 0;
    say(move.name);
  } else if (phase === "rest") say(`休息。下一段，${move.name}`);
  render();
}

function start(demo) {
  if (!demo && !state.phone) {
    $("see").textContent = "先用手机扫码，打开摄像头";
    return;
  }
  if (!demo && !state.ready) {
    $("see").textContent = "识别还没准备好";
    return;
  }
  state.demo = demo;
  state.plan = buildCarePlan();
  state.index = 0;
  state.kcal = 0;
  state.byMove = {};
  state.person = null;
  show("play");
  enter("countdown");
}

function advance() {
  const move = segment();
  if (!move) return finish(true);
  if (state.phase === "countdown") return enter("work");
  if (state.phase === "work") {
    if (move.rest > 0 && state.plan[state.index + 1]) return enter("rest");
    state.index += 1;
    if (!segment()) return finish(true);
    return enter("work");
  }
  if (state.phase === "rest") {
    state.index += 1;
    if (!segment()) return finish(true);
    return enter("work");
  }
}

function finish(all) {
  state.phase = "done";
  $("done-title").textContent = all ? "这节做完了" : "先到这里就好";
  $("done-lead").textContent = `估算 ${state.kcal.toFixed(0)} 千卡。幅度留在舒服的范围里，比做多更重要。`;
  const lines = Object.entries(state.byMove).map(([name, reps]) => `<p>${name} ${reps} 次</p>`).join("");
  $("done-body").innerHTML = lines || "<p>这次以呼吸和站立为主。</p>";
  show("done");
}

const menu = createChooser();

function careChoices() {
  if (!$("setup").hidden) {
    return [
      { key: "home", el: document.querySelector("#setup a.btn") },
      { key: "start", el: $("start") },
      { key: "demo", el: $("demo") },
    ];
  }
  if (!$("done").hidden) {
    const links = [...document.querySelectorAll("#done a.btn")];
    return [
      { key: "home", el: links[0] },
      { key: "again", el: $("again") },
      { key: "back", el: links[1] },
    ];
  }
  if (!$("play").hidden && state.pause) {
    return [
      { key: "pause", el: $("pause") },
      { key: "skip", el: $("skip") },
      { key: "end", el: $("end") },
    ];
  }
  return [];
}

function onPeople(list, now) {
  menu.feed(list);
  if (state.demo) return;
  const person = matchPlayers(list, 1)[0];
  state.person = smoothPerson(state.person, person, 0.45);
  state.got = now;
  if (state.phase === "work" && state.person) score(state.person, now);
}

function score(person, now) {
  const hit = state.counter.push(person, now);
  state.cue = hit.cue;
  if (!hit.rep) return;
  state.reps += 1;
  const name = segment().name;
  state.byMove[name] = (state.byMove[name] || 0) + 1;
}

function tick(dt, now) {
  if (state.demo && (state.phase === "work" || state.phase === "countdown")) {
    const person = { hipX: 0.5, vis: 1, pts: demoPose(segment().id, now / 1000, 0.5) };
    state.person = person;
    if (state.phase === "work") score(person, now);
    state.got = now;
  }
  if (!["work", "rest", "countdown"].includes(state.phase)) return;
  const seen = state.demo || (now - state.got < 1000 && frameOK(state.person || {}));
  const hold = state.phase === "work" && !state.demo && !seen;
  if (!state.pause && !hold) state.left -= dt;
  if (state.phase === "work" && !state.pause && !hold) {
    const met = segment().cooldown || segment().id === "breathe" ? segment().met : state.reps > 0 ? segment().met : 1.8;
    state.kcal += kcalPerSec(met, KG) * dt;
  }
  if (state.left <= 0) advance();
  else render(hold);
}

function render(hold = false) {
  const move = segment();
  $("timer").textContent = String(Math.max(0, Math.ceil(state.left)));
  $("label").textContent = move ? `${state.index + 1}/${state.plan.length}` : "稳腰";
  if (state.phase === "work") $("reps").textContent = String(state.reps);
  else $("reps").textContent = state.phase === "rest" ? "休息" : "准备";
  $("cue").textContent = hold ? "站进画面后再继续，计时先停着" : state.phase === "rest" ? "喝口水。如果大腿发紧，下一段就做得更小。" : state.cue;
  const canvas = $("live");
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = canvas.clientWidth || 640;
  const h = canvas.clientHeight || 480;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawLimbs(ctx, state.person, "#9ddead", { x: 0, y: 0, w, h });
}

$("start").onclick = () => start(false);
$("demo").onclick = () => start(true);
$("pause").onclick = () => {
  state.pause = !state.pause;
  $("pause").textContent = state.pause ? "继续" : "暂停";
};
$("skip").onclick = advance;
$("end").onclick = () => finish(false);
$("again").onclick = () => start(state.demo);

const room = openRoom({
  onPeople,
  onStatus(next) {
    state.phone = next.phone;
    state.ready = next.ready;
    $("see").textContent = `${next.ready ? "识别已就绪" : "正在准备识别"} · ${next.phone ? "手机已连上" : "手机未连上"}`;
  },
  onError(message) { $("see").textContent = message; },
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt, now);
  const choosing = !$("setup").hidden || !$("done").hidden || (!$("play").hidden && state.pause);
  menu.setEnabled(choosing);
  menu.setItems(careChoices());
  menu.step(dt);
  requestAnimationFrame(loop);
}
window.addEventListener("keydown", (event) => menu.keydown(event));
requestAnimationFrame(loop);
void room;
