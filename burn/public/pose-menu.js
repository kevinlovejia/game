import { matchPlayers, metrics } from "./logic.js";

const CLASS = "pose-pick";

function visible(el) {
  return !!el && el.isConnected && !el.closest("[hidden]");
}

let sharedAudio = null;

function audio() {
  if (!sharedAudio) sharedAudio = new AudioContext();
  if (sharedAudio.state === "suspended") sharedAudio.resume();
  return sharedAudio;
}

function soundOff() {
  return ["mute", "sound"].some((id) => (document.getElementById(id)?.textContent || "").includes("关"));
}

function swoosh() {
  if (soundOff()) return;
  const ctx = audio();
  const duration = 0.16;
  const count = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, count, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < count; i += 1) {
    const t = i / count;
    data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * t);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.85;
  filter.frequency.setValueAtTime(2400, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.28, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  source.stop(ctx.currentTime + duration);
}

function dingdong() {
  if (soundOff()) return;
  const ctx = audio();
  [880, 659].forEach((freq, index) => {
    const start = ctx.currentTime + index * 0.13;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.2, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.28);
  });
}

export function createChooser() {
  let items = [];
  let index = 0;
  let people = [];
  let fresh = false;
  let prevHip = null;
  let prevHipX = null;
  let prevHands = { lw: null, rw: null };
  let lastPose = 0;
  let jumpLock = 0;
  let swipeLock = 0;
  let enabled = false;
  let lastKey = 0;

  function paint() {
    document.querySelectorAll(`.${CLASS}`).forEach((node) => node.classList.remove(CLASS));
    if (enabled) items[index]?.el?.classList.add(CLASS);
  }

  function resetHands() {
    prevHip = null;
    prevHipX = null;
    prevHands = { lw: null, rw: null };
  }

  function setEnabled(next) {
    if (enabled === next) {
      paint();
      return;
    }
    enabled = next;
    resetHands();
    swipeLock = 0;
    paint();
  }

  function setItems(next, preferKey = "") {
    const visibleItems = next.filter((item) => visible(item?.el));
    const prevKey = items[index]?.key;
    const same = visibleItems.length === items.length && visibleItems.every((item, i) => item.key === items[i]?.key);
    items = visibleItems;
    if (!items.length) {
      index = 0;
      paint();
      return;
    }
    if (!same) {
      const wanted = preferKey || prevKey;
      const keep = items.findIndex((item) => item.key === wanted);
      index = keep >= 0 ? keep : 0;
      paint();
      if (enabled) items[index].focus?.();
    } else {
      paint();
    }
  }

  function move(dir) {
    if (!enabled || items.length < 2 || !dir) return false;
    index = (index + (dir > 0 ? 1 : -1) + items.length) % items.length;
    paint();
    items[index].focus?.();
    swoosh();
    return true;
  }

  function activate() {
    if (!enabled || !items.length) return;
    dingdong();
    const item = items[index];
    const go = () => {
      if (item.activate) item.activate();
      else if (item.el.tagName === "A") location.href = item.el.href;
      else item.el.click();
    };
    if (item.el.tagName === "A" && !item.activate) setTimeout(go, 170);
    else go();
  }

  function selectKey(key) {
    const found = items.findIndex((item) => item.key === key);
    if (found >= 0) index = found;
    paint();
  }

  function feed(list) {
    people = list || [];
    fresh = true;
  }

  function step(dt) {
    jumpLock = Math.max(0, jumpLock - dt);
    swipeLock = Math.max(0, swipeLock - dt);
    if (!enabled) {
      fresh = false;
      return;
    }
    const person = matchPlayers(people, 1)[0];
    if (!person?.pts || !metrics(person.pts)) {
      fresh = false;
      resetHands();
      return;
    }
    if (!fresh) return;
    fresh = false;
    const pts = person.pts;
    const body = metrics(pts);
    const hipX = (pts.lh[0] + pts.rh[0]) / 2;
    const hipY = (pts.lh[1] + pts.rh[1]) / 2;
    const now = performance.now();
    const poseDt = Math.max(0.05, lastPose ? (now - lastPose) / 1000 : 0.1);
    lastPose = now;
    if (prevHipX == null || prevHands.lw == null) {
      prevHipX = hipX;
      prevHip = hipY;
      prevHands = { lw: pts.lw[0], rw: pts.rw[0] };
      return;
    }
    const hipDx = hipX - prevHipX;
    const shoulderW = Math.max(0.04, body.shoulderW);
    if (swipeLock <= 0) {
      for (const key of ["lw", "rw"]) {
        const travel = (pts[key][0] - prevHands[key]) / shoulderW;
        const bodyTravel = hipDx / shoulderW;
        if (Math.abs(travel) > 0.55 && Math.abs(travel) > Math.abs(bodyTravel) + 0.35) {
          if (move(travel > 0 ? 1 : -1)) swipeLock = 0.42;
          break;
        }
      }
    }
    prevHipX = hipX;
    prevHands = { lw: pts.lw[0], rw: pts.rw[0] };
    const rise = (prevHip - hipY) / poseDt;
    prevHip = hipY;
    if (rise > 0.62 && body.depth < 0.4 && jumpLock <= 0) {
      jumpLock = 0.7;
      activate();
    }
  }

  function keydown(event) {
    if (!enabled) return false;
    const dir = event.code === "ArrowLeft" || event.code === "KeyA" ? -1
      : event.code === "ArrowRight" || event.code === "KeyD" ? 1 : 0;
    const click = event.code === "Space" || event.code === "Enter";
    if (!dir && !click) return false;
    event.preventDefault();
    const now = performance.now();
    if (event.repeat || now - lastKey < 260) return true;
    lastKey = now;
    if (dir) move(dir);
    else activate();
    return true;
  }

  return { setItems, setEnabled, feed, step, keydown, selectKey };
}
