import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import selfsigned from "selfsigned";
import { WebSocketServer } from "ws";

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, "public");
const modelDir = path.join(root, "models");
const certDir = path.join(root, "certs");
const visionDir = path.join(root, "node_modules", "@mediapipe", "tasks-vision");
const threeDir = path.join(root, "node_modules", "three");
const modelFile = path.join(modelDir, "pose_landmarker_lite.task");
const modelUrl =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const HTTP_PORT = 8080;
const HTTPS_PORT = 8443;

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".pem": "application/x-pem-file",
};

function lanIPs() {
  const skip = /vmware|virtualbox|hyper-v|vethernet|wsl|loopback|bluetooth|npcap|tunnel|tap|vpn|pseudo/i;
  const ips = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (skip.test(name)) continue;
    for (const item of list || []) {
      if (item.family === "IPv4" && !item.internal && !item.address.startsWith("169.254.")) {
        ips.push(item.address);
      }
    }
  }
  const rank = (ip) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);
  return [...new Set(ips)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function sameIPs(a, b) {
  return a.length === b.length && a.every((ip, index) => ip === b[index]);
}

function pemBody(pem) {
  return pem.replace(/-----BEGIN CERTIFICATE-----/, "").replace(/-----END CERTIFICATE-----/, "").replace(/\s+/g, "");
}

function wrap64(value) {
  return value.replace(/.{1,64}/g, "$&\n");
}

async function loadCert(ips) {
  fs.mkdirSync(certDir, { recursive: true });
  const metaPath = path.join(certDir, "meta.json");
  const keyPath = path.join(certDir, "key.pem");
  const certPath = path.join(certDir, "cert.pem");
  if (fs.existsSync(metaPath) && fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    if (sameIPs(meta.ips || [], ips)) {
      return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath, "utf8") };
    }
    console.log("局域网地址变了，重新签发手机证书。若 iPhone 打不开页面，需要重新安装并信任证书。");
  }
  const altNames = [
    { type: 2, value: "localhost" },
    { type: 2, value: "burn.local" },
    { type: 7, ip: "127.0.0.1" },
    ...ips.map((ip) => ({ type: 7, ip })),
  ];
  const generated = await selfsigned.generate([{ name: "commonName", value: "burn.local" }], {
    days: 800,
    keySize: 2048,
    algorithm: "sha256",
    extensions: [
      { name: "basicConstraints", cA: true },
      { name: "keyUsage", keyCertSign: true, digitalSignature: true, keyEncipherment: true },
      { name: "extKeyUsage", serverAuth: true },
      { name: "subjectAltName", altNames },
    ],
  });
  fs.writeFileSync(keyPath, generated.private);
  fs.writeFileSync(certPath, generated.cert);
  fs.writeFileSync(metaPath, JSON.stringify({ ips, created: new Date().toISOString() }, null, 2));
  return { key: generated.private, cert: generated.cert };
}

function mobileconfig(certPem) {
  const uuid = () => crypto.randomUUID().toUpperCase();
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadCertificateFileName</key>
      <string>burn.cer</string>
      <key>PayloadContent</key>
      <data>${wrap64(pemBody(certPem))}</data>
      <key>PayloadDescription</key>
      <string>用于客厅摄像头页面</string>
      <key>PayloadDisplayName</key>
      <string>燃间</string>
      <key>PayloadIdentifier</key>
      <string>local.burn.cert</string>
      <key>PayloadType</key>
      <string>com.apple.security.root</string>
      <key>PayloadUUID</key>
      <string>${uuid()}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>燃间摄像头证书</string>
  <key>PayloadIdentifier</key>
  <string>local.burn.profile</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${uuid()}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>`;
}

async function ensureModel() {
  if (fs.existsSync(modelFile) && fs.statSync(modelFile).size > 1_000_000) return true;
  fs.mkdirSync(modelDir, { recursive: true });
  console.log("第一次使用，正在下载骨骼识别模型（约 6MB）…");
  const response = await fetch(modelUrl);
  if (!response.ok) throw new Error(`模型下载失败 ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(modelFile));
  return fs.statSync(modelFile).size > 1_000_000;
}

function contentType(file) {
  return types[path.extname(file).toLowerCase()] || "application/octet-stream";
}

function sendFile(res, file) {
  const stream = fs.createReadStream(file);
  stream.on("error", () => {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  });
  res.writeHead(200, {
    "Content-Type": contentType(file),
    "Cache-Control": file.endsWith(".html") || file.endsWith(".js") ? "no-cache" : "public, max-age=86400",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  stream.pipe(res);
}

function safeFile(base, requestPath) {
  const clean = decodeURIComponent(requestPath.split("?")[0]);
  const full = path.normalize(path.join(base, clean));
  if (!full.startsWith(base)) return null;
  return full;
}

function createHandler(certPem, info) {
  return (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (url.pathname === "/api/info") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-cache" });
      res.end(JSON.stringify({ ...info, modelReady: fs.existsSync(modelFile) }));
      return;
    }
    if (url.pathname === "/cert.pem") {
      res.writeHead(200, { "Content-Type": "application/x-pem-file", "Content-Disposition": "attachment; filename=burn.pem" });
      res.end(certPem);
      return;
    }
    if (url.pathname === "/cert.mobileconfig") {
      res.writeHead(200, {
        "Content-Type": "application/x-apple-aspen-config",
        "Content-Disposition": "attachment; filename=burn.mobileconfig",
      });
      res.end(mobileconfig(certPem));
      return;
    }
    const secure = req.socket.encrypted;
    if (!secure && url.pathname === "/phone") {
      res.writeHead(302, { Location: "/go" });
      res.end();
      return;
    }
    if (url.pathname.startsWith("/models/")) {
      const file = safeFile(modelDir, url.pathname.replace("/models", ""));
      if (file && fs.existsSync(file) && fs.statSync(file).isFile()) return sendFile(res, file);
    } else if (url.pathname.startsWith("/mediapipe/")) {
      const file = safeFile(visionDir, url.pathname.replace("/mediapipe", ""));
      if (file && fs.existsSync(file) && fs.statSync(file).isFile()) return sendFile(res, file);
    } else if (url.pathname.startsWith("/three/")) {
      const file = safeFile(threeDir, url.pathname.slice("/three/".length));
      if (file && fs.existsSync(file) && fs.statSync(file).isFile()) return sendFile(res, file);
    } else {
    const pages = {
      "/": secure ? "/go.html" : "/hub.html",
      "/burn": "/tv.html",
      "/care": "/care.html",
      "/park": "/park.html",
      "/go": "/go.html",
      "/phone": "/phone.html",
    };
    let rel = pages[url.pathname] || url.pathname;
      const file = safeFile(publicDir, rel);
      if (file && fs.existsSync(file) && fs.statSync(file).isFile()) return sendFile(res, file);
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("没有这个页面");
  };
}

function attachSocket(server) {
  const wss = new WebSocketServer({ server, maxPayload: 2 * 1024 * 1024 });
  wss.on("connection", (ws) => {
    ws.role = "";
    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        if (ws.role !== "phone") return;
        for (const tv of tvs) {
          if (tv.readyState === 1 && tv.bufferedAmount < 800_000) tv.send(data, { binary: true });
        }
        return;
      }
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (msg.type === "hello" && (msg.role === "tv" || msg.role === "phone")) {
        ws.role = msg.role;
        (msg.role === "tv" ? tvs : phones).add(ws);
        console.log(msg.role === "tv" ? "游戏页面已连接" : "手机已连接");
        broadcastRoom();
        return;
      }
      if (msg.type === "pose" && ws.role === "tv") {
        const packet = JSON.stringify(msg);
        for (const phone of phones) if (phone.readyState === 1) phone.send(packet);
      }
    });
    ws.on("close", () => {
      const known = ws.role === "tv" || ws.role === "phone";
      tvs.delete(ws);
      phones.delete(ws);
      if (known) {
        console.log(ws.role === "tv" ? "游戏页面已断开" : "手机已断开");
        broadcastRoom();
      }
    });
  });
}

const tvs = new Set();
const phones = new Set();

function broadcastRoom() {
  const packet = JSON.stringify({ type: "room", tv: tvs.size, phones: phones.size });
  for (const socket of [...tvs, ...phones]) if (socket.readyState === 1) socket.send(packet);
}

let modelReady = false;
try {
  modelReady = await ensureModel();
} catch (error) {
  console.error(error.message || error);
  console.error("模型没下下来。确认笔记本能上网，然后重新运行 npm start。演示模式仍可打开。");
}

const ips = lanIPs();
const ip = ips[0] || "127.0.0.1";
const goPage = `http://${ip}:${HTTP_PORT}/go`;
const phonePage = `https://${ip}:${HTTPS_PORT}/phone`;
const { key, cert } = await loadCert(ips.length ? ips : ["127.0.0.1"]);
const info = {
  ip,
  ips,
  goPage,
  phonePage,
  httpOrigin: `http://localhost:${HTTP_PORT}/`,
  qr: await QRCode.toDataURL(goPage, { margin: 1, width: 480, color: { dark: "#1a0d08", light: "#fff6ee" } }),
  modelReady,
};
const handler = createHandler(cert, info);
const httpServer = http.createServer(handler);
const httpsServer = https.createServer({ key, cert }, handler);
attachSocket(httpServer);
attachSocket(httpsServer);

httpServer.listen(HTTP_PORT, "0.0.0.0", () => {
  console.log("");
  console.log("燃间已经开好");
  console.log(`电视页面    http://localhost:${HTTP_PORT}/`);
  console.log(`手机扫码    ${goPage}`);
  console.log("用笔记本 HDMI 接电视，浏览器打开电视页面后全屏。");
  console.log("手机和笔记本连同一个 Wi-Fi。优先用 iPhone 14 Pro Max 当摄像头。");
  console.log("");
});
httpsServer.listen(HTTPS_PORT, "0.0.0.0");
