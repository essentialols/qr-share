let port = null;
let baseIcon = null;

async function getBaseIcon() {
  if (baseIcon) return baseIcon;
  const resp = await fetch(chrome.runtime.getURL("icon48.png"));
  const blob = await resp.blob();
  baseIcon = await createImageBitmap(blob);
  return baseIcon;
}

async function setDot(show) {
  const icon = await getBaseIcon();
  // Render at 16px (actual toolbar size) so the dot is proportional
  const sz = 16;
  const canvas = new OffscreenCanvas(sz, sz);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(icon, 0, 0, sz, sz);
  if (show) {
    ctx.fillStyle = "#e74c3c";
    ctx.beginPath();
    ctx.arc(sz - 2.5, 2.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const data = ctx.getImageData(0, 0, sz, sz);
  chrome.action.setIcon({ imageData: { 16: data } });
}

function connect() {
  port = chrome.runtime.connectNative("qr_share");

  port.onMessage.addListener(async (msg) => {
    const response = { id: msg.id };
    try {
      const data = await chrome.storage.local.get(["items"]);
      const items = data.items || [];

      switch (msg.command) {
        case "list":
          response.items = items;
          break;
        case "add":
          items.unshift({ name: msg.name, value: msg.value });
          await chrome.storage.local.set({ items });
          await chrome.storage.local.set({ hasDot: true });
          setDot(true);
          response.ok = true;
          break;
        case "remove": {
          const idx =
            typeof msg.index === "number"
              ? msg.index
              : items.findIndex((i) => i.name === msg.name);
          if (idx >= 0 && idx < items.length) {
            items.splice(idx, 1);
            await chrome.storage.local.set({ items });
            response.ok = true;
          } else {
            response.error = "Item not found";
          }
          break;
        }
        case "get": {
          const item = items.find((i) => i.name === msg.name);
          response.item = item || null;
          break;
        }
        default:
          response.error = "Unknown command";
      }
    } catch (e) {
      response.error = e.message;
    }
    port.postMessage(response);
  });

  port.onDisconnect.addListener(() => {
    port = null;
    setTimeout(connect, 5000);
  });
}

chrome.storage.onChanged.addListener((changes) => {
  if (changes.hasDot && !changes.hasDot.newValue) setDot(false);
});

connect();
