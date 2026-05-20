#!/opt/homebrew/bin/node
/**
 * Thin stdio proxy that forwards MCP JSON-RPC to the HTTP server.
 * This lets mcp-lazy (which only speaks stdio) talk to the qr-share HTTP MCP.
 */
const http = require("http");
const URL = "http://127.0.0.1:18248/mcp";

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buf += chunk;
  let nl;
  while ((nl = buf.indexOf("\n")) !== -1) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (line) forward(line);
  }
});

function forward(line) {
  const body = Buffer.from(line);
  const req = http.request(
    URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": body.length,
      },
    },
    (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        if (data) process.stdout.write(data + "\n");
      });
    },
  );
  req.on("error", (e) => {
    // Return error for requests that have an id
    try {
      const msg = JSON.parse(line);
      if (msg.id !== undefined) {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: msg.id,
            result: {
              content: [
                {
                  type: "text",
                  text: "QR Share HTTP server not reachable: " + e.message,
                },
              ],
              isError: true,
            },
          }) + "\n",
        );
      }
    } catch {}
  });
  req.end(body);
}
