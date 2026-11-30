const video = document.getElementById("video");
const overlay = document.getElementById("overlay");
const statusEl = document.getElementById("status");
const camBtn = document.getElementById("cam");
const flipBtn = document.getElementById("flip");
const turn = document.getElementById("turn");

let socket = null;
let generation = 0;
let facing = "environment";
let streaming = false;
let sent = 0;
let sentStamp = performance.now();
const cap = document.createElement("canvas");
const capCtx = cap.getContext("2d", { alpha: false });
const drawCtx = overlay.getContext("2d");

function setStatus(text) {
  statusEl.textContent = text;
}

function connect() {
  const gen = ++generation;
  const protocol = location.protocol === "https:" ? "wss://" : "ws://";
  const ws = new WebSocket(protocol + location.host);
  socket = ws;
  ws.onopen = () => {
    ws.send(JSON.stringify({ type: "hello", role: "phone" }));
    setStatus("已连上笔记本，等待开启摄像头");
  };
  ws.onmessage = (event) => {
    if (typeof event.data !== "string") return;
    const msg = JSON.parse(event.data);
    if (msg.type === "room" && msg.tv < 1) setStatus("笔记本上的游戏页面还没打开");
    if (msg.type === "pose") drawPose(msg.people || []);
  };
  ws.onclose = () => {
    if (gen === generation) {
      setStatus("和笔记本断开了，正在重连");
      setTimeout(connect, 800);
    }
  };
}

function drawPose(people) {
  const w = overlay.width;
  const h = overlay.height;
  drawCtx.clearRect(0, 0, w, h);
  drawCtx.lineWidth = 6;
  drawCtx.strokeStyle = "#ffb15a";
  drawCtx.fillStyle = "#ff5a1f";
  for (const person of people) {
    const pts = person.pts || {};
    const xy = (pt) => [pt[0] * w, pt[1] * h];
    for (const [a, b] of bones) {
      if (!pts[a] || !pts[b]) continue;
      drawCtx.beginPath();
      drawCtx.moveTo(...xy(pts[a]));
      drawCtx.lineTo(...xy(pts[b]));
      drawCtx.stroke();
    }
  }
}

const bones = [
  ["ls", "rs"], ["ls", "le"], ["le", "lw"], ["rs", "re"], ["re", "rw"],
  ["ls", "lh"], ["rs", "rh"], ["lh", "rh"], ["lh", "lk"], ["lk", "la"],
  ["rh", "rk"], ["rk", "ra"], ["nose", "ls"], ["nose", "rs"],
];

async function startCamera() {
  if (!window.isSecureContext) {
    setStatus("摄像头需要加密页面。请回到扫码打开的说明页，按提示信任证书。");
    return;
  }
  streaming = false;
  for (const track of video.srcObject?.getTracks?.() || []) track.stop();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    video.srcObject = stream;
    await video.play();
    streaming = true;
    camBtn.textContent = "摄像头已开";
    pump();
    try { await navigator.wakeLock?.request("screen"); } catch { /* 屏幕可能仍会变暗 */ }
  } catch (error) {
    const denied = error && error.name === "NotAllowedError";
    setStatus(denied ? "没有获得摄像头权限，请在浏览器设置里允许。" : "摄像头没有打开，换后置或前置再试。");
  }
}

async function pump() {
  while (streaming) {
    const began = performance.now();
    if (video.videoWidth) {
      const long = Math.max(video.videoWidth, video.videoHeight);
      const scale = 640 / long;
      cap.width = Math.round(video.videoWidth * scale);
      cap.height = Math.round(video.videoHeight * scale);
      overlay.width = cap.width;
      overlay.height = cap.height;
      capCtx.drawImage(video, 0, 0, cap.width, cap.height);
      const buffer = await new Promise((resolve) => {
        cap.toBlob(async (blob) => resolve(blob ? blob.arrayBuffer() : null), "image/jpeg", 0.55);
      });
      if (buffer && socket?.readyState === 1) {
        socket.send(buffer);
        sent += 1;
        if (performance.now() - sentStamp > 1000) {
          setStatus(`正在送给电视 · 每秒 ${sent} 帧`);
          sent = 0;
          sentStamp = performance.now();
        }
      }
    }
    const wait = 90 - (performance.now() - began);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

camBtn.addEventListener("click", startCamera);
flipBtn.addEventListener("click", () => {
  facing = facing === "environment" ? "user" : "environment";
  flipBtn.textContent = facing === "environment" ? "后置" : "前置";
  if (streaming) startCamera();
});
window.addEventListener("resize", () => {
  turn.hidden = window.innerWidth > window.innerHeight;
});
turn.hidden = window.innerWidth > window.innerHeight;
connect();
