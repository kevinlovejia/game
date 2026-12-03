import { matchPlayers, metrics } from "./logic.js";

const CLASS = "pose-pick";

function visible(el) {
  return !!el && el.isConnected && !el.closest("[hidden]");
}

export function createChooser() {
  let items = [];
  let index = 0;
  let people = [];
  let fresh = false;
  let baseX = null;
  let prevHip = null;
  let lastPose = 0;
  let vote = 0;
  let votes = 0;
  let lean = 0;
  let jumpLock = 0;
  let enabled = false;
  let lastKey = 0;

  function paint() {
    document.querySelectorAll(`.${CLASS}`).forEach((node) => node.classList.remove(CLASS));
    if (enabled) items[index]?.el?.classList.add(CLASS);
  }

  function setEnabled(next) {
    if (enabled === next) {
      paint();
      return;
    }
    enabled = next;
    baseX = null;
    lean = 0;
    vote = 0;
    votes = 0;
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
    if (!enabled || !items.length || !dir) return;
    index = (index + (dir > 0 ? 1 : -1) + items.length) % items.length;
    paint();
    items[index].focus?.();
  }

  function activate() {
    if (!enabled || !items.length) return;
    const item = items[index];
    if (item.activate) item.activate();
    else item.el.click();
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
    if (!enabled) {
      fresh = false;
      return;
    }
    const person = matchPlayers(people, 1)[0];
    if (!person?.pts || !metrics(person.pts)) {
      fresh = false;
      baseX = null;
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
    if (baseX == null) {
      baseX = hipX;
      prevHip = hipY;
      return;
    }
    const dx = hipX - baseX;
    let nextVote = 0;
    if (dx < -0.06) nextVote = -1;
    else if (dx > 0.06) nextVote = 1;
    if (nextVote === vote) votes += 1;
    else {
      vote = nextVote;
      votes = 1;
    }
    if (votes >= 3 && vote !== lean) {
      if (vote !== 0) move(vote);
      lean = vote;
    }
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
