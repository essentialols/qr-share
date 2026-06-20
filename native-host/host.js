#!/opt/homebrew/bin/node
const net = require("net");
const fs = require("fs");

const SOCK = "/tmp/qr-share.sock";
const PENDING_FILE = "/tmp/qr-share-pending.json";

// Native messaging: length-prefixed JSON over stdin/stdout
function sendToChrome(msg) {
  const json = JSON.stringify(msg);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(json.length, 0);
  process.stdout.write(len);
  process.stdout.write(json);
}

const pendingCallbacks = new Map();
let nextId = 1;

// Read length-prefixed JSON from Chrome on stdin
let inputBuffer = Buffer.alloc(0);
process.stdin.on("data", (chunk) => {
  inputBuffer = Buffer.concat([inputBuffer, chunk]);
  while (inputBuffer.length >= 4) {
    const msgLen = inputBuffer.readUInt32LE(0);
    if (inputBuffer.length < 4 + msgLen) break;
    const json = inputBuffer.slice(4, 4 + msgLen).toString("utf8");
    inputBuffer = inputBuffer.slice(4 + msgLen);
    try {
      const msg = JSON.parse(json);
      const cb = pendingCallbacks.get(msg.id);
      if (cb) {
        pendingCallbacks.delete(msg.id);
        cb(msg);
      }
    } catch (e) {}
  }
});

// Clean up old socket
try {
  fs.unlinkSync(SOCK);
} catch (e) {}

const server = net.createServer((socket) => {
  let buf = "";
  socket.on("data", (data) => {
    buf += data.toString();
    try {
      const msg = JSON.parse(buf);
      buf = "";
      const id = nextId++;
      msg.id = id;
      pendingCallbacks.set(id, (response) => {
        socket.end(JSON.stringify(response) + "\n");
      });
      sendToChrome(msg);
    } catch (e) {
      // incomplete JSON, wait for more data
    }
  });
});

server.listen(SOCK, () => {
  fs.chmodSync(SOCK, 0o600);
  drainPending();
});

function drainPending() {
  let items;
  try {
    items = JSON.parse(fs.readFileSync(PENDING_FILE, "utf8"));
  } catch {
    return;
  }
  if (!items || !items.length) return;
  fs.unlinkSync(PENDING_FILE);
  for (const item of items) {
    const id = nextId++;
    pendingCallbacks.set(id, () => {});
    sendToChrome({ id, command: "add", name: item.name, value: item.value });
  }
}

function cleanup() {
  try {
    fs.unlinkSync(SOCK);
  } catch (e) {}
  process.exit();
}
process.on("SIGTERM", cleanup);
process.on("SIGINT", cleanup);
