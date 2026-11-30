import { mirrorPerson } from "./logic.js";

export function openRoom(handlers) {
  const room = { phone: false, ready: false, fps: 0, people: [] };
  let socket = null;
  let generation = 0;
  let landmarker = null;
  let busy = false;
  let pending = null;
  const marks = [];

  function tell() {
    handlers.onStatus?.(room);
  }

  function connect() {
    const gen = ++generation;
    const protocol = location.protocol === "https:" ? "wss://" : "ws://";
    const ws = new WebSocket(protocol + location.host);
    socket = ws;
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(JSON.stringify({ type: "hello", role: "tv" }));
    ws.onmessage = (event) => {
      if (typeof event.data !== "string") {
        pending = event.data;
        pump();
        return;
      }
      const msg = JSON.parse(event.data);
      if (msg.type === "room") {
        room.phone = msg.phones > 0;
        tell();
      }
    };
    ws.onclose = () => {
      room.phone = false;
      tell();
      if (gen === generation) setTimeout(connect, 800);
    };
  }

  function toPeople(result) {
    return (result?.landmarks || []).map((landmarks) => {
      const get = (index) => {
        const point = landmarks[index];
        return [point.x, point.y, point.visibility ?? 1];
      };
      const pts = {
        nose: get(0), ls: get(11), rs: get(12), le: get(13), re: get(14),
        lw: get(15), rw: get(16), lh: get(23), rh: get(24),
        lk: get(25), rk: get(26), la: get(27), ra: get(28),
      };
      const hipX = (pts.lh[0] + pts.rh[0]) / 2;
      const vis = ["ls", "rs", "lh", "rh", "lk", "rk", "la", "ra"].reduce((sum, key) => sum + (pts[key][2] || 0), 0) / 8;
      return mirrorPerson({ hipX, vis, pts });
    });
  }

  async function pump() {
    if (busy || !pending || !landmarker) return;
    const frame = pending;
    pending = null;
    busy = true;
    const started = performance.now();
    try {
      const bitmap = await createImageBitmap(new Blob([frame]));
      const people = toPeople(landmarker.detect(bitmap));
      bitmap.close();
      room.people = people;
      marks.push(started);
      while (marks.length && started - marks[0] > 1000) marks.shift();
      room.fps = marks.length;
      handlers.onPeople?.(people, performance.now());
      if (socket?.readyState === 1) socket.send(JSON.stringify({ type: "pose", people }));
    } catch {
      /* 跳过坏帧 */
    } finally {
      busy = false;
      if (pending) pump();
    }
  }

  async function loadModel() {
    let vision = null;
    for (const href of ["/mediapipe/vision_bundle.mjs", "/mediapipe/vision_bundle.js"]) {
      try {
        vision = await import(href);
        break;
      } catch {
        vision = null;
      }
    }
    if (!vision) {
      handlers.onError?.("识别组件没有加载");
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
    room.ready = true;
    tell();
  }

  connect();
  loadModel().catch((error) => handlers.onError?.(error.message || "模型没有启动"));
  return room;
}

export const LIMB_BONES = [
  ["ls", "le"], ["le", "lw"], ["rs", "re"], ["re", "rw"],
  ["lh", "lk"], ["lk", "la"], ["rh", "rk"], ["rk", "ra"],
];

export function drawLimbs(ctx, person, color, box) {
  const pts = person?.pts;
  if (!pts?.lh || !pts?.nose) return;
  const hip = [(pts.lh[0] + pts.rh[0]) / 2, (pts.lh[1] + pts.rh[1]) / 2];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of Object.values(pts)) {
    if (!pt) continue;
    minX = Math.min(minX, pt[0]);
    maxX = Math.max(maxX, pt[0]);
    minY = Math.min(minY, pt[1]);
    maxY = Math.max(maxY, pt[1]);
  }
  const scale = Math.min((box.w - 20) / Math.max(0.12, maxX - minX), (box.h - 20) / Math.max(0.2, maxY - minY));
  const map = (pt) => [
    box.x + box.w / 2 + (pt[0] - (minX + maxX) / 2) * scale,
    box.y + box.h / 2 + (pt[1] - (minY + maxY) / 2) * scale,
  ];
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  for (const [a, b] of LIMB_BONES) {
    if (!pts[a] || !pts[b]) continue;
    ctx.beginPath();
    ctx.moveTo(...map(pts[a]));
    ctx.lineTo(...map(pts[b]));
    ctx.stroke();
  }
  const nose = map(pts.nose);
  ctx.beginPath();
  ctx.arc(nose[0], nose[1], 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void hip;
}
