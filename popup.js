const DEFAULT_CHANNELS = [];

const MAX_CHANNELS = 5;
const MAX_MESSAGES = 10;

async function loadChannels() {
  const data = await chrome.storage.local.get("channels");
  return data.channels || DEFAULT_CHANNELS;
}

async function saveChannels(channels) {
  await chrome.storage.local.set({ channels });
}

function makeQR(text, size) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  // qrcode-generator's createImgTag returns a safe self-contained data URI img tag.
  // The input (text) is controlled by us (channel URLs from extension storage),
  // not user-supplied web content. This is safe from XSS.
  return qr.createImgTag(size, 0);
}

function timeAgo(ts) {
  const diff = (Date.now() / 1000 - ts) | 0;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${(diff / 60) | 0}m ago`;
  if (diff < 86400) return `${(diff / 3600) | 0}h ago`;
  return `${(diff / 86400) | 0}d ago`;
}

async function fetchMessages(server, topic) {
  try {
    const url = `${server}/${topic}/json?poll=1&since=24h`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const text = await resp.text();
    return text
      .trim()
      .split("\n")
      .filter((l) => l)
      .map((l) => JSON.parse(l))
      .filter((m) => m.event === "message")
      .slice(-MAX_MESSAGES)
      .reverse();
  } catch {
    return [];
  }
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.textContent;
}

function createMessageEl(m) {
  const div = document.createElement("div");
  div.className = "msg";

  const time = document.createElement("span");
  time.className = "msg-time";
  time.textContent = timeAgo(m.time);
  div.appendChild(time);

  const title = document.createElement("div");
  title.className = "msg-title";
  title.textContent = m.title || m.topic;
  div.appendChild(title);

  if (m.message) {
    const body = document.createElement("div");
    body.className = "msg-body";
    body.textContent = m.message.substring(0, 200);
    div.appendChild(body);
  }

  return div;
}

function createChannelEl(ch, messages) {
  const subUrl = `${ch.server}/${ch.topic}`;
  const appUrl = `ntfy://${ch.server.replace(/^https?:\/\//, "")}/${ch.topic}`;
  const statusText =
    messages.length > 0 ? `${messages.length} recent` : "no recent messages";

  const div = document.createElement("div");
  div.className = "channel";

  // Header
  const header = document.createElement("div");
  header.className = "channel-header";

  const nameSpan = document.createElement("span");
  nameSpan.className = "channel-name";
  nameSpan.textContent = ch.name;
  header.appendChild(nameSpan);

  const statusSpan = document.createElement("span");
  statusSpan.className = "channel-status";
  statusSpan.textContent = statusText;
  header.appendChild(statusSpan);

  div.appendChild(header);

  // Body (hidden by default)
  const body = document.createElement("div");
  body.className = "channel-body";

  const qrLabel = document.createElement("div");
  qrLabel.className = "qr-label";
  qrLabel.textContent = "Scan to subscribe on phone";
  body.appendChild(qrLabel);

  const qrContainer = document.createElement("div");
  qrContainer.className = "qr-container";
  // QR code generates a data-URI img tag from controlled input (our own URLs)
  const qrImg = makeQR(appUrl, 4);
  const temp = document.createElement("div");
  temp.innerHTML = qrImg; // Safe: qrcode-generator outputs a data:image/gif src only
  qrContainer.appendChild(temp.firstChild);
  body.appendChild(qrContainer);

  const urlDiv = document.createElement("div");
  urlDiv.className = "channel-url";
  urlDiv.textContent = subUrl;
  body.appendChild(urlDiv);

  // Messages
  const msgContainer = document.createElement("div");
  msgContainer.className = "messages";
  for (const m of messages) {
    msgContainer.appendChild(createMessageEl(m));
  }
  body.appendChild(msgContainer);

  div.appendChild(body);

  // Toggle
  header.addEventListener("click", () => {
    body.classList.toggle("open");
  });

  return div;
}

async function render() {
  const channels = await loadChannels();
  const container = document.getElementById("channels");
  container.replaceChildren();

  if (channels.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No channels. Add one below.";
    container.appendChild(empty);
    return;
  }

  for (const ch of channels) {
    const messages = await fetchMessages(ch.server, ch.topic);
    container.appendChild(createChannelEl(ch, messages));
  }

  document.getElementById("addBtn").style.display =
    channels.length >= MAX_CHANNELS ? "none" : "";
}

// Add channel form
document.getElementById("addBtn").addEventListener("click", () => {
  document.getElementById("addForm").classList.add("open");
  document.getElementById("addBtn").style.display = "none";
  document.getElementById("newName").focus();
});

document.getElementById("cancelBtn").addEventListener("click", () => {
  document.getElementById("addForm").classList.remove("open");
  document.getElementById("addBtn").style.display = "";
});

document.getElementById("saveBtn").addEventListener("click", async () => {
  const name = document.getElementById("newName").value.trim();
  const server = document.getElementById("newServer").value.trim();
  const topic = document.getElementById("newTopic").value.trim();

  if (!name || !server || !topic) return;

  const channels = await loadChannels();
  if (channels.length >= MAX_CHANNELS) return;

  channels.push({ name, server, topic });
  await saveChannels(channels);

  document.getElementById("addForm").classList.remove("open");
  document.getElementById("newName").value = "";
  document.getElementById("newServer").value = "";
  document.getElementById("newTopic").value = "";
  render();
});

render();
