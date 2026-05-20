#!/usr/bin/env node
/**
 * QR Share MCP Server
 * Exposes the browser QR Share extension via MCP tools.
 * Talks to the native-host Unix socket at /tmp/qr-share.sock.
 */
const net = require("net");
const SOCK = "/tmp/qr-share.sock";

// ── Unix-socket RPC to the native host ──────────────────────────
function rpc(msg) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(SOCK, () => {
      socket.write(JSON.stringify(msg));
    });
    let data = "";
    socket.on("data", (chunk) => (data += chunk));
    socket.on("end", () => {
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(new Error("Bad response from native host"));
      }
    });
    socket.on("error", (e) =>
      reject(
        new Error(
          "Cannot connect to QR Share native host. Is Brave running with the extension loaded? (" +
            e.message +
            ")",
        ),
      ),
    );
    socket.setTimeout(5000, () => {
      socket.destroy();
      reject(new Error("Timeout connecting to native host"));
    });
  });
}

// ── Tool definitions ────────────────────────────────────────────
const TOOLS = [
  {
    name: "qr_list",
    description:
      "List all QR code items currently stored in the browser extension.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "qr_add",
    description:
      "Add a new QR code to the browser extension. The QR code will be immediately visible in the popup and scannable from a phone. Use this to share URLs, text, Wi-Fi configs, contact info, or anything else as a QR code.",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Human-readable label for this QR code",
        },
        value: {
          type: "string",
          description: "The content to encode (URL, text, etc.)",
        },
      },
      required: ["name", "value"],
    },
  },
  {
    name: "qr_get",
    description: "Get a specific QR code item by name.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Label of the item to retrieve" },
      },
      required: ["name"],
    },
  },
  {
    name: "qr_remove",
    description: "Remove a QR code item by name.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Label of the item to remove" },
      },
      required: ["name"],
    },
  },
  {
    name: "qr_wifi",
    description:
      "Create a QR code that lets a phone join a Wi-Fi network instantly when scanned. Supports WPA/WPA2/WPA3, WEP, and open networks.",
    inputSchema: {
      type: "object",
      properties: {
        label: {
          type: "string",
          description: "Human-readable label (e.g. 'Home Wi-Fi')",
        },
        ssid: { type: "string", description: "Network name (SSID)" },
        password: {
          type: "string",
          description: "Network password (omit for open networks)",
        },
        security: {
          type: "string",
          enum: ["WPA", "WEP", "nopass"],
          description: "Security type. Default WPA (covers WPA2/WPA3).",
        },
        hidden: {
          type: "boolean",
          description: "True if the network is hidden. Default false.",
        },
      },
      required: ["label", "ssid"],
    },
  },
  {
    name: "qr_contact",
    description:
      "Create a QR code with a vCard contact. When scanned, the phone offers to save the contact directly to the address book.",
    inputSchema: {
      type: "object",
      properties: {
        label: { type: "string", description: "Label for the QR code" },
        firstName: { type: "string" },
        lastName: { type: "string" },
        phone: { type: "string", description: "Phone number" },
        email: { type: "string", description: "Email address" },
        org: { type: "string", description: "Organization/company" },
        title: { type: "string", description: "Job title" },
        url: { type: "string", description: "Website URL" },
      },
      required: ["label", "firstName", "lastName"],
    },
  },
  {
    name: "qr_text",
    description:
      "Quick shorthand: create a QR code from any text or URL. Auto-generates a label from the content.",
    inputSchema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "The text, URL, or any content to encode as a QR code.",
        },
      },
      required: ["text"],
    },
  },
  {
    name: "qr_clear",
    description: "Remove all QR codes from the extension.",
    inputSchema: { type: "object", properties: {} },
  },
];

// ── Tool handlers ───────────────────────────────────────────────
async function handleTool(name, args) {
  switch (name) {
    case "qr_list": {
      const res = await rpc({ command: "list" });
      if (res.error) throw new Error(res.error);
      const items = res.items || [];
      if (items.length === 0) return "No QR codes stored.";
      return items.map((it, i) => `${i}: ${it.name} → ${it.value}`).join("\n");
    }
    case "qr_add": {
      const res = await rpc({
        command: "add",
        name: args.name,
        value: args.value,
      });
      if (res.error) throw new Error(res.error);
      return `Added QR code "${args.name}" — open the extension popup in Brave to scan it.`;
    }
    case "qr_get": {
      const res = await rpc({ command: "get", name: args.name });
      if (res.error) throw new Error(res.error);
      if (!res.item) return `No item found with name "${args.name}".`;
      return `${res.item.name}: ${res.item.value}`;
    }
    case "qr_remove": {
      const res = await rpc({ command: "remove", name: args.name });
      if (res.error) throw new Error(res.error);
      return `Removed "${args.name}".`;
    }
    case "qr_wifi": {
      const sec = args.security || "WPA";
      const hidden = args.hidden ? "H:true" : "";
      const esc = (s) => s.replace(/([\\;,:"])/g, "\\$1");
      const pw = args.password ? `P:${esc(args.password)}` : "";
      const value = `WIFI:T:${sec};S:${esc(args.ssid)};${pw};${hidden};`;
      const res = await rpc({ command: "add", name: args.label, value });
      if (res.error) throw new Error(res.error);
      return `Added Wi-Fi QR "${args.label}" — scan to join "${args.ssid}".`;
    }
    case "qr_contact": {
      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${args.lastName};${args.firstName}`,
        `FN:${args.firstName} ${args.lastName}`,
      ];
      if (args.phone) lines.push(`TEL:${args.phone}`);
      if (args.email) lines.push(`EMAIL:${args.email}`);
      if (args.org) lines.push(`ORG:${args.org}`);
      if (args.title) lines.push(`TITLE:${args.title}`);
      if (args.url) lines.push(`URL:${args.url}`);
      lines.push("END:VCARD");
      const value = lines.join("\n");
      const res = await rpc({ command: "add", name: args.label, value });
      if (res.error) throw new Error(res.error);
      return `Added contact QR "${args.label}" for ${args.firstName} ${args.lastName}.`;
    }
    case "qr_text": {
      const text = args.text;
      let label;
      try {
        const u = new URL(text);
        label = u.hostname.replace(/^www\./, "");
      } catch {
        label = text.length > 30 ? text.slice(0, 30) + "…" : text;
      }
      const res = await rpc({ command: "add", name: label, value: text });
      if (res.error) throw new Error(res.error);
      return `Added QR "${label}" — scan to open/view.`;
    }
    case "qr_clear": {
      const list = await rpc({ command: "list" });
      if (list.error) throw new Error(list.error);
      const items = list.items || [];
      if (items.length === 0) return "Already empty.";
      for (let i = items.length - 1; i >= 0; i--) {
        await rpc({ command: "remove", index: i });
      }
      return `Cleared ${items.length} QR code(s).`;
    }
    default:
      throw new Error("Unknown tool: " + name);
  }
}

// ── MCP HTTP transport ──────────────────────────────────────────
const http = require("http");
const PORT = 18248;

async function handleMessage(msg) {
  const { id, method, params } = msg;

  if (id === undefined) return null;

  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "qr-share", version: "1.0.0" },
        },
      };

    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };

    case "tools/call": {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      try {
        const text = await handleTool(toolName, toolArgs);
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text }] },
        };
      } catch (e) {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: e.message }],
            isError: true,
          },
        };
      }
    }

    default:
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: "Method not found: " + method },
      };
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/mcp") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      try {
        const msg = JSON.parse(body);
        const result = await handleMessage(msg);
        if (result) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(result));
        } else {
          res.writeHead(202).end();
        }
      } catch {
        res.writeHead(400).end("Bad JSON");
      }
    });
  } else {
    res.writeHead(404).end();
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`QR Share MCP server listening on http://127.0.0.1:${PORT}/mcp`);
});
