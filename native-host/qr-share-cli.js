#!/usr/bin/env node
const net = require("net");
const fs = require("fs");
const SOCK = "/tmp/qr-share.sock";
const PENDING_FILE = "/tmp/qr-share-pending.json";
const args = process.argv.slice(2);
const cmd = args[0];

function usage() {
  console.log("Usage: qr-share-cli <command> [args]");
  console.log("  list                  List all items");
  console.log("  get <name>            Get item by name");
  console.log("  add <name> <value>    Add an item");
  console.log("  remove <name>         Remove item by name");
  process.exit(1);
}

if (!cmd) usage();

let msg;
switch (cmd) {
  case "list":
    msg = { command: "list" };
    break;
  case "get":
    msg = { command: "get", name: args[1] };
    break;
  case "add":
    msg = { command: "add", name: args[1], value: args[2] };
    break;
  case "remove":
    msg = { command: "remove", name: args[1] };
    break;
  default:
    usage();
}

function socketExists() {
  try {
    return fs.statSync(SOCK).isSocket();
  } catch {
    return false;
  }
}

function pendingAdd(name, value) {
  let items = [];
  try {
    items = JSON.parse(fs.readFileSync(PENDING_FILE, "utf8"));
  } catch {}
  items.unshift({ name, value });
  fs.writeFileSync(PENDING_FILE, JSON.stringify(items), "utf8");
}

if (!socketExists() && cmd === "add") {
  pendingAdd(args[1], args[2]);
  console.log("Done (queued — will sync when extension wakes)");
  process.exit(0);
}

const socket = net.connect(SOCK, () => {
  socket.write(JSON.stringify(msg));
});

let data = "";
socket.on("data", (chunk) => {
  data += chunk;
});
socket.on("end", () => {
  try {
    const res = JSON.parse(data);
    if (res.error) {
      console.error("Error:", res.error);
      process.exit(1);
    }
    if (res.items) {
      res.items.forEach((item, i) => {
        console.log(`${i}: ${item.name} = ${item.value}`);
      });
    } else if (res.item) {
      console.log(res.item.value);
    } else if (res.ok) {
      console.log("Done");
    } else {
      console.log(JSON.stringify(res, null, 2));
    }
  } catch (e) {
    console.error("Failed to parse response");
    process.exit(1);
  }
});
socket.on("error", (e) => {
  if (cmd === "add") {
    pendingAdd(args[1], args[2]);
    console.log("Done (queued — will sync when extension wakes)");
  } else {
    console.error(
      "Cannot connect. Is the native host running? (" + e.message + ")",
    );
    process.exit(1);
  }
});
