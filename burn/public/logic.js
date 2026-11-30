export const MOVES = {
  jack: { name: "开合跳", hint: "手脚同时打开，再轻轻收回", met: 8, lo: 12, hi: 24 },
  squat: { name: "深蹲", hint: "屈膝下蹲，脚跟踩实，再站直", met: 5.5, lo: 8, hi: 16 },
  highknee: { name: "高抬腿", hint: "左右交替，膝盖抬向髋部", met: 8.5, lo: 20, hi: 40 },
  lunge: { name: "侧弓步", hint: "向侧边迈一大步，一侧下沉后回到中间", met: 5, lo: 8, hi: 14 },
  slam: { name: "挥臂下砸", hint: "双手举过头顶，再干脆地砸向髋部", met: 6, lo: 10, hi: 20 },
  reach: { name: "举手拉伸", hint: "双手举过头顶，肩膀放松，慢慢呼吸", met: 2.2, lo: 0, hi: 0 },
  breathe: { name: "站立呼吸", hint: "站直，肋骨放松，慢慢吸气再呼气", met: 1.8, lo: 0, hi: 0 },
  shift: { name: "重心轻移", hint: "腰不要拧，身体慢慢移向一侧，再回到中间", met: 2.4, lo: 6, hi: 14 },
  halfsquat: { name: "浅蹲即起", hint: "只坐下一小截，觉得大腿发紧就立刻起来", met: 3.0, lo: 6, hi: 12 },
  march: { name: "低抬腿", hint: "换腿轻抬，膝盖不用靠近胸口", met: 2.8, lo: 10, hi: 22 },
  sidestep: { name: "小侧步", hint: "向旁边迈一小步就收回，不要做成弓步", met: 2.6, lo: 6, hi: 12 },
};

export function buildPlan(rounds) {
  const work = (id, sec, rest, extra = {}) => ({ id, sec, rest, ...MOVES[id], ...extra });
  const circuit = [
    work("jack", 40, 20),
    work("squat", 40, 20),
    work("highknee", 40, 20),
    work("lunge", 40, 20),
    work("slam", 40, 20),
    work("highknee", 40, 15, { hint: "保持高度，左右交替" }),
  ];
  const plan = [
    work("jack", 30, 10, {
      name: "热身开合",
      hint: "幅度做开，先把肩和髋活动开",
      met: 6,
      lo: 8,
      hi: 18,
      warmup: true,
    }),
  ];
  for (let i = 0; i < rounds; i++) {
    for (const segment of circuit) plan.push({ ...segment, round: i + 1, rounds });
  }
  plan.push(work("reach", 24, 0, { cooldown: true }));
  return plan;
}

export function planSeconds(rounds) {
  return buildPlan(rounds).reduce((sum, segment) => sum + segment.sec + segment.rest, 0);
}

export function buildCarePlan() {
  const work = (id, sec, rest, extra = {}) => ({ id, sec, rest, ...MOVES[id], ...extra });
  const circuit = [
    work("shift", 35, 15),
    work("halfsquat", 35, 15),
    work("march", 35, 15),
    work("sidestep", 35, 15),
  ];
  const plan = [work("breathe", 20, 10, { warmup: true })];
  for (let round = 0; round < 2; round += 1) {
    for (const segment of circuit) plan.push({ ...segment, round: round + 1, rounds: 2 });
  }
  plan.push(work("breathe", 24, 0, { name: "站立放松", hint: "站直，让呼吸慢下来", cooldown: true }));
  return plan;
}

export function careSeconds() {
  return buildCarePlan().reduce((sum, segment) => sum + segment.sec + segment.rest, 0);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function mid(a, b) {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function metrics(pts) {
  if (!pts) return null;
  const need = ["nose", "ls", "rs", "lw", "rw", "lh", "rh", "lk", "rk", "la", "ra"];
  for (const key of need) if (!pts[key]) return null;
  const shoulder = mid(pts.ls, pts.rs);
  const hip = mid(pts.lh, pts.rh);
  const scale = Math.max(0.04, dist(shoulder, hip));
  const shoulderW = Math.max(0.02, Math.abs(pts.ls[0] - pts.rs[0]));
  const hipW = Math.max(0.02, Math.abs(pts.lh[0] - pts.rh[0]));
  const thighL = (pts.lk[1] - pts.lh[1]) / scale;
  const thighR = (pts.rk[1] - pts.rh[1]) / scale;
  const avgThigh = (thighL + thighR) / 2;
  return {
    scale,
    shoulder,
    hip,
    shoulderW,
    hipW,
    thighL,
    thighR,
    depth: clamp(1 - avgThigh / 1.15, 0, 1),
    kneeLiftL: (pts.lh[1] - pts.lk[1]) / scale,
    kneeLiftR: (pts.rh[1] - pts.rk[1]) / scale,
    wristSpread: Math.abs(pts.lw[0] - pts.rw[0]) / shoulderW,
    footSpread: Math.abs(pts.la[0] - pts.ra[0]) / hipW,
    wristY: (pts.lw[1] + pts.rw[1]) / 2,
    wristsHigh: pts.lw[1] < shoulder[1] && pts.rw[1] < shoulder[1],
    wristsAboveNose: pts.lw[1] < pts.nose[1] - 0.01 && pts.rw[1] < pts.nose[1] - 0.01,
    wristsBelowHip: pts.lw[1] > hip[1] + 0.02 && pts.rw[1] > hip[1] + 0.02,
    hipShift: (hip[0] - (pts.la[0] + pts.ra[0]) / 2) / shoulderW,
  };
}

export function frameOK(person) {
  const pts = person?.pts;
  if (!pts) return false;
  const keys = ["nose", "ls", "rs", "lh", "rh", "lk", "rk", "la", "ra"];
  for (const key of keys) {
    const pt = pts[key];
    if (!pt || (pt[2] ?? 1) < 0.35) return false;
    if (pt[0] < -0.02 || pt[0] > 1.02 || pt[1] < -0.02 || pt[1] > 1.02) return false;
  }
  if (pts.nose[1] < 0.02 || pts.la[1] > 0.985 || pts.ra[1] > 0.985) return false;
  return true;
}

function result(partial) {
  return { rep: false, cue: "", quality: 0, holding: false, ...partial };
}

const FACTORIES = {
  jack() {
    let open = false;
    return (m) => {
      const isOpen = m.wristSpread > 2.05 && m.footSpread > 1.75 && m.wristsHigh;
      const isClosed = m.wristSpread < 1.45 && m.footSpread < 1.45;
      if (isOpen) {
        open = true;
        return result({ cue: "收回来", quality: 1 });
      }
      if (open && isClosed) {
        open = false;
        return result({ rep: true, cue: "很好", quality: 1 });
      }
      if (m.wristSpread > 1.7 && m.footSpread < 1.6) return result({ cue: "脚再分开一点" });
      if (m.footSpread > 1.6 && !m.wristsHigh) return result({ cue: "手臂再举高一点" });
      return result({ cue: "手脚一起打开" });
    };
  },
  squat() {
    let down = false;
    let peak = 0;
    return (m) => {
      if (!down && m.depth > 0.58) {
        down = true;
        peak = m.depth;
        return result({ cue: "站起来", quality: peak });
      }
      if (down) {
        peak = Math.max(peak, m.depth);
        if (m.depth < 0.32) {
          down = false;
          const ok = peak >= 0.58;
          peak = 0;
          return result({ rep: ok, cue: ok ? "很好" : "再蹲低一点", quality: ok ? 1 : 0 });
        }
        return result({ cue: "站起来", quality: peak });
      }
      if (m.depth > 0.4) return result({ cue: "再蹲低一点", quality: m.depth });
      return result({ cue: "屈膝下蹲，再站直" });
    };
  },
  highknee() {
    let upL = false;
    let upR = false;
    return (m) => {
      const liftL = m.kneeLiftL > -0.05;
      const liftR = m.kneeLiftR > -0.05;
      let rep = false;
      if (liftL && !upL) {
        upL = true;
        rep = true;
      }
      if (!liftL && m.kneeLiftL < -0.45) upL = false;
      if (liftR && !upR) {
        upR = true;
        rep = true;
      }
      if (!liftR && m.kneeLiftR < -0.45) upR = false;
      if (liftL && liftR) return result({ rep, cue: "左右交替抬", quality: rep ? 1 : 0 });
      if (rep) return result({ rep: true, cue: "很好", quality: 1 });
      return result({ cue: "膝盖再抬高一些" });
    };
  },
  lunge() {
    let wide = false;
    let peak = 0;
    return (m) => {
      const asym = Math.abs(m.thighL - m.thighR);
      const isWide = m.footSpread > 2.05 && asym > 0.25;
      const isHome = m.footSpread < 1.5 && asym < 0.22;
      if (isWide) {
        wide = true;
        peak = Math.max(peak, asym);
        return result({ cue: "回到中间", quality: peak });
      }
      if (wide && isHome) {
        wide = false;
        const ok = peak > 0.25;
        peak = 0;
        return result({ rep: ok, cue: ok ? "很好" : "屈膝的一侧再坐低一点", quality: ok ? 1 : 0 });
      }
      if (m.footSpread > 1.85 && asym <= 0.25) return result({ cue: "一侧屈膝下沉" });
      return result({ cue: "向侧边迈一大步" });
    };
  },
  slam() {
    let armed = false;
    let prevY = null;
    let prevT = null;
    return (m, now) => {
      const y = m.wristY;
      let speed = 0;
      if (prevT != null) {
        const dt = Math.max(0.016, (now - prevT) / 1000);
        speed = (y - prevY) / dt;
      }
      prevY = y;
      prevT = now;
      if (m.wristsAboveNose) {
        armed = true;
        return result({ cue: "用力向下砸", quality: 1 });
      }
      if (armed && m.wristsBelowHip && speed > 0.8) {
        armed = false;
        return result({ rep: true, cue: "很好", quality: 1 });
      }
      if (armed && m.wristsBelowHip) {
        armed = false;
        return result({ cue: "砸得再干脆一点" });
      }
      if (armed) return result({ cue: "砸到髋部以下" });
      return result({ cue: "双手先举过头顶" });
    };
  },
  reach() {
    return (m) => {
      if (m.wristsAboveNose) return result({ cue: "保持住，慢慢呼吸", quality: 1, holding: true });
      if (m.wristsHigh) return result({ cue: "再举高一点，超过头顶" });
      return result({ cue: "双手举过头顶，身体拉长" });
    };
  },
  breathe() {
    return (m) => {
      if (m.depth < 0.3 && !m.wristsAboveNose) {
        return result({ cue: "站直，慢慢吸气再呼气", holding: true, quality: 1 });
      }
      return result({ cue: "先站直，肩膀放松" });
    };
  },
  shift() {
    let side = 0;
    return (m) => {
      if (m.depth > 0.45) return result({ cue: "站直了挪，不要蹲下去" });
      const atLeft = m.hipShift < -0.32;
      const atRight = m.hipShift > 0.32;
      const home = Math.abs(m.hipShift) < 0.14;
      if ((atLeft || atRight) && side === 0) {
        side = atLeft ? -1 : 1;
        return result({ cue: "再慢慢回到中间" });
      }
      if (side !== 0 && home) {
        side = 0;
        return result({ rep: true, cue: "很好，腰保持住", quality: 1 });
      }
      if (side !== 0) return result({ cue: "回到中间" });
      return result({ cue: "身体轻轻移向一侧" });
    };
  },
  halfsquat() {
    let down = false;
    let peak = 0;
    return (m) => {
      if (m.depth > 0.55) {
        down = true;
        peak = Math.max(peak, m.depth);
        return result({ cue: "够了，起来，不要再往下" });
      }
      if (!down && m.depth > 0.36) {
        down = true;
        peak = m.depth;
        return result({ cue: "到这里就可以起来" });
      }
      if (down) {
        peak = Math.max(peak, m.depth);
        if (m.depth < 0.22) {
          const tooDeep = peak > 0.55;
          const ok = peak >= 0.36 && !tooDeep;
          down = false;
          peak = 0;
          if (tooDeep) return result({ cue: "这次有点深，下次早点起" });
          return result({ rep: ok, cue: ok ? "很好，腰保持住" : "再浅浅坐一点", quality: ok ? 1 : 0 });
        }
        return result({ cue: "慢慢站直" });
      }
      return result({ cue: "只坐下一小截，觉得紧就起来" });
    };
  },
  march() {
    let upL = false;
    let upR = false;
    return (m) => {
      const modest = (lift) => lift > -0.62 && lift < -0.18;
      const tooHigh = m.kneeLiftL >= -0.18 || m.kneeLiftR >= -0.18;
      let rep = false;
      if (modest(m.kneeLiftL) && !upL) {
        upL = true;
        rep = true;
      }
      if (m.kneeLiftL < -0.82) upL = false;
      if (modest(m.kneeLiftR) && !upR) {
        upR = true;
        rep = true;
      }
      if (m.kneeLiftR < -0.82) upR = false;
      if (tooHigh) return result({ cue: "不用抬那么高", quality: 0 });
      if (rep) return result({ rep: true, cue: "很好", quality: 1 });
      return result({ cue: "小幅度换腿，抬到舒服就放下" });
    };
  },
  sidestep() {
    let wide = false;
    return (m) => {
      if (m.depth > 0.42 || m.footSpread > 2.05) {
        wide = false;
        return result({ cue: "步子收回来一点，站直" });
      }
      const isWide = m.footSpread > 1.5 && m.depth < 0.35;
      const home = m.footSpread < 1.28;
      if (isWide) {
        wide = true;
        return result({ cue: "再回到中间" });
      }
      if (wide && home) {
        wide = false;
        return result({ rep: true, cue: "很好", quality: 1 });
      }
      return result({ cue: "向侧边迈一小步" });
    };
  },
};

export function createCounter(id) {
  const step = (FACTORIES[id] || FACTORIES.jack)();
  return {
    push(person, now = 0) {
      if (!person?.pts || !frameOK(person)) {
        return result({ cue: "往后退一点，让头和脚都进入画面" });
      }
      const m = metrics(person.pts);
      if (!m) return result({ cue: "再站正一点" });
      if (m.scale < 0.11) return result({ cue: "再向前一些，让身体更大" });
      if (m.scale > 0.5) return result({ cue: "再后退一些，留出全身" });
      return step(m, now);
    },
  };
}

export function matchPlayers(people, mode) {
  const list = (people || [])
    .filter((person) => person?.pts && (person.vis ?? 1) >= 0.4)
    .slice()
    .sort((a, b) => a.hipX - b.hipX);
  if (mode === 1) {
    if (!list.length) return [null];
    list.sort((a, b) => (b.vis ?? 1) - (a.vis ?? 1));
    return [list[0]];
  }
  if (!list.length) return [null, null];
  if (list.length === 1) return list[0].hipX < 0.5 ? [list[0], null] : [null, list[0]];
  return [list[0], list[list.length - 1]];
}

export function smoothPerson(prev, next, alpha = 0.45) {
  if (!next?.pts) return null;
  if (!prev?.pts) return next;
  const pts = {};
  for (const key of Object.keys(next.pts)) {
    const a = prev.pts[key];
    const b = next.pts[key];
    if (!b) continue;
    pts[key] = a
      ? [a[0] + (b[0] - a[0]) * alpha, a[1] + (b[1] - a[1]) * alpha, b[2] ?? 1]
      : b;
  }
  return {
    ...next,
    hipX: prev.hipX + (next.hipX - prev.hipX) * alpha,
    pts,
  };
}

export function mirrorPerson(person) {
  if (!person?.pts) return person;
  const pts = {};
  for (const [key, pt] of Object.entries(person.pts)) {
    pts[key] = [1 - pt[0], pt[1], pt[2] ?? 1];
  }
  return { ...person, hipX: 1 - (person.hipX ?? 0), pts };
}

export function kcalPerSec(met, kg) {
  return (met * 3.5 * kg) / 200 / 60;
}

export function walkMinutes(kcal, kg) {
  const perMin = (3.5 * 3.5 * kg) / 200;
  return perMin > 0 ? kcal / perMin : 0;
}

function point(x, y, vis = 0.98) {
  return [x, y, vis];
}

function skeleton(opts) {
  const cx = opts.cx ?? 0.5;
  const shoY = opts.shoY ?? 0.26;
  const hipY = opts.hipY ?? 0.48;
  const kneeY = opts.kneeY ?? 0.68;
  const ankleY = opts.ankleY ?? 0.88;
  const shoW = opts.shoW ?? 0.16;
  const hipW = opts.hipW ?? 0.1;
  const footW = opts.footW ?? 0.12;
  const armSpread = opts.armSpread ?? 0.07;
  const armY = opts.armY ?? 0.5;
  const noseY = opts.noseY ?? shoY - 0.08;
  const hipLy = opts.hipLy ?? hipY;
  const hipRy = opts.hipRy ?? hipY;
  const kneeLy = opts.kneeLy ?? kneeY;
  const kneeRy = opts.kneeRy ?? kneeY;
  const ankleLy = opts.ankleLy ?? ankleY;
  const ankleRy = opts.ankleRy ?? ankleY;
  const ls = [cx - shoW / 2, shoY];
  const rs = [cx + shoW / 2, shoY];
  const lh = [cx - hipW / 2, hipLy];
  const rh = [cx + hipW / 2, hipRy];
  const lw = opts.lw ?? [cx - armSpread, armY];
  const rw = opts.rw ?? [cx + armSpread, armY];
  return {
    nose: point(cx, noseY),
    ls: point(...ls),
    rs: point(...rs),
    le: point((ls[0] + lw[0]) / 2, (ls[1] + lw[1]) / 2),
    re: point((rs[0] + rw[0]) / 2, (rs[1] + rw[1]) / 2),
    lw: point(...lw),
    rw: point(...rw),
    lh: point(...lh),
    rh: point(...rh),
    lk: point(cx - footW / 2 + 0.01, kneeLy),
    rk: point(cx + footW / 2 - 0.01, kneeRy),
    la: point(cx - footW / 2, ankleLy),
    ra: point(cx + footW / 2, ankleRy),
  };
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

export function standPose(cx = 0.5) {
  return skeleton({ cx });
}

export function demoPose(id, time, cx = 0.5) {
  if (id === "jack") {
    const open = Math.sin(((time % 1.2) / 1.2) * Math.PI);
    const shoY = 0.26;
    return skeleton({
      cx,
      shoY,
      armSpread: mix(0.05, 0.3, open),
      armY: mix(0.42, 0.12, open),
      footW: mix(0.1, 0.3, open),
      hipW: 0.09,
      shoW: 0.14,
    });
  }
  if (id === "squat") {
    const depth = Math.sin(((time % 2.2) / 2.2) * Math.PI);
    const shoY = mix(0.26, 0.4, depth);
    const hipY = mix(0.48, 0.64, depth);
    return skeleton({
      cx,
      shoY,
      hipY,
      kneeY: mix(0.68, 0.72, depth),
      noseY: shoY - 0.08,
      ankleY: 0.9,
    });
  }
  if (id === "highknee") {
    const phase = time % 1;
    const left = phase < 0.5;
    const lift = Math.sin(((phase % 0.5) / 0.5) * Math.PI);
    const raised = mix(0.7, 0.46, lift);
    return skeleton({
      cx,
      kneeLy: left ? raised : 0.7,
      kneeRy: left ? 0.7 : raised,
      ankleLy: left ? mix(0.88, 0.64, lift) : 0.88,
      ankleRy: left ? 0.88 : mix(0.88, 0.64, lift),
    });
  }
  if (id === "lunge") {
    const side = Math.sin(((time % 2.6) / 2.6) * Math.PI);
    const shoY = mix(0.26, 0.32, side);
    return skeleton({
      cx,
      shoY,
      noseY: shoY - 0.08,
      hipW: 0.1,
      footW: mix(0.11, 0.34, side),
      hipLy: mix(0.48, 0.66, side),
      hipRy: 0.48,
      kneeLy: mix(0.68, 0.78, side),
      kneeRy: 0.7,
      ankleY: 0.9,
    });
  }
  if (id === "slam") {
    const u = (time % 1.5) / 1.5;
    let wristY;
    if (u < 0.35) wristY = mix(0.58, 0.1, u / 0.35);
    else if (u < 0.55) wristY = mix(0.1, 0.64, (u - 0.35) / 0.2);
    else wristY = 0.58;
    return skeleton({
      cx,
      lw: [cx - 0.1, wristY],
      rw: [cx + 0.1, wristY],
    });
  }
  if (id === "reach") {
    return skeleton({
      cx,
      lw: [cx - 0.08, 0.1],
      rw: [cx + 0.08, 0.1],
    });
  }
  if (id === "halfsquat") {
    const depth = Math.sin(((time % 2.8) / 2.8) * Math.PI);
    const shoY = mix(0.26, 0.32, depth);
    return skeleton({
      cx,
      shoY,
      hipY: mix(0.48, 0.545, depth),
      kneeY: 0.68,
      noseY: shoY - 0.08,
      ankleY: 0.9,
    });
  }
  if (id === "shift") {
    const pose = skeleton({ cx });
    const lean = Math.sin((time / 2.2) * Math.PI * 2) * 0.09;
    for (const key of ["nose", "ls", "rs", "le", "re", "lw", "rw", "lh", "rh"]) pose[key][0] += lean;
    return pose;
  }
  if (id === "march") {
    const phase = time % 1.2;
    const left = phase < 0.6;
    const lift = Math.sin(((phase % 0.6) / 0.6) * Math.PI);
    const raised = mix(0.7, 0.575, lift);
    return skeleton({
      cx,
      kneeLy: left ? raised : 0.7,
      kneeRy: left ? 0.7 : raised,
      ankleLy: left ? mix(0.88, 0.78, lift) : 0.88,
      ankleRy: left ? 0.88 : mix(0.88, 0.78, lift),
    });
  }
  if (id === "sidestep") {
    const side = Math.sin(((time % 2.4) / 2.4) * Math.PI);
    return skeleton({ cx, footW: mix(0.11, 0.175, side), hipW: 0.1, shoW: 0.16 });
  }
  if (id === "breathe") return standPose(cx);
  return standPose(cx);
}

export function simulate(id, seconds = 8, fps = 30, cx = 0.5) {
  const counter = createCounter(id);
  let reps = 0;
  const step = 1 / fps;
  for (let time = 0; time <= seconds; time += step) {
    const person = { hipX: cx, vis: 1, pts: demoPose(id, time, cx) };
    if (counter.push(person, time * 1000).rep) reps += 1;
  }
  return reps;
}
