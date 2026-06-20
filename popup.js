chrome.storage.local.set({ hasDot: false });
const MAX_ITEMS = 5;

const FIRST_RUN_ITEMS = [
  {
    name: "Steep Ravine ntfy",
    value: "ntfy://push.alenaingmar.dedyn.io/steep-ravine",
  },
];

async function loadItems() {
  const data = await chrome.storage.local.get(["items", "initialized"]);
  if (!data.initialized) {
    await chrome.storage.local.set({
      items: FIRST_RUN_ITEMS,
      initialized: true,
    });
    return FIRST_RUN_ITEMS;
  }
  return data.items || [];
}

async function saveItems(items) {
  await chrome.storage.local.set({ items });
}

function makeQRImage(text, cellSize) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  // Build the image element safely from the QR module's data URI.
  // qrcode-generator's createDataURL returns "data:image/gif;base64,..."
  // which is a self-contained bitmap with no script vectors.
  const img = document.createElement("img");
  img.src = qr.createDataURL(cellSize, 0);
  img.alt = "QR code";
  return img;
}

function createItemEl(item, index, onDelete) {
  const div = document.createElement("div");
  div.className = "item";

  const header = document.createElement("div");
  header.className = "item-header";

  const name = document.createElement("span");
  name.className = "item-name";
  name.textContent = item.name;
  header.appendChild(name);

  const del = document.createElement("span");
  del.className = "item-delete";
  del.textContent = "remove";
  del.addEventListener("click", (e) => {
    e.stopPropagation();
    onDelete(index);
  });
  header.appendChild(del);

  div.appendChild(header);

  const body = document.createElement("div");
  body.className = "item-body";

  const qrContainer = document.createElement("div");
  qrContainer.className = "qr-container";
  qrContainer.appendChild(makeQRImage(item.value, 4));
  body.appendChild(qrContainer);

  const hint = document.createElement("div");
  hint.className = "qr-hint";
  hint.textContent = "Scan with your phone camera";
  body.appendChild(hint);

  const value = document.createElement("div");
  value.className = "item-value";
  value.textContent = item.value;
  body.appendChild(value);

  div.appendChild(body);

  header.addEventListener("click", () => {
    body.classList.toggle("open");
  });

  return div;
}

async function render() {
  const items = await loadItems();
  const container = document.getElementById("items");
  container.replaceChildren();

  if (items.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No QR codes yet. Add one below.";
    container.appendChild(empty);
  } else {
    for (let i = 0; i < items.length; i++) {
      container.appendChild(
        createItemEl(items[i], i, async (idx) => {
          const current = await loadItems();
          current.splice(idx, 1);
          await saveItems(current);
          render();
        }),
      );
    }
  }

  document.getElementById("addBtn").style.display =
    items.length >= MAX_ITEMS ? "none" : "";
}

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
  const value = document.getElementById("newValue").value.trim();

  if (!name || !value) return;

  const items = await loadItems();
  if (items.length >= MAX_ITEMS) return;

  items.unshift({ name, value });
  await saveItems(items);

  document.getElementById("addForm").classList.remove("open");
  document.getElementById("newName").value = "";
  document.getElementById("newValue").value = "";
  render();
});

render();

// ── QR paste decoder ────────────────────────────────────────────
function decodeQRFromImage(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(imageData.data, canvas.width, canvas.height);
}

let lastDecodedText = "";

async function showPasteResult(text) {
  lastDecodedText = text;
  const el = document.getElementById("pasteContent");
  const container = document.getElementById("pasteResult");
  el.textContent = "";
  try {
    const url = new URL(text);
    const a = document.createElement("a");
    a.href = url.href;
    a.textContent = url.href;
    a.target = "_blank";
    el.appendChild(a);
  } catch {
    el.textContent = text;
  }
  document.getElementById("pasteCopy").textContent = "copy";
  container.style.display = "block";
  document.getElementById("pasteZone").style.display = "none";

  // Save to history as a scanned item
  const items = await loadItems();
  let label;
  try {
    const u = new URL(text);
    label = "Scanned: " + u.hostname.replace(/^www\./, "");
  } catch {
    label = "Scanned: " + (text.length > 25 ? text.slice(0, 25) + "…" : text);
  }
  items.unshift({ name: label, value: text });
  await saveItems(items);
  render();
}

document.getElementById("pasteClose").addEventListener("click", () => {
  document.getElementById("pasteResult").style.display = "none";
  document.getElementById("pasteZone").style.display = "";
});

document.getElementById("pasteCopy").addEventListener("click", () => {
  navigator.clipboard.writeText(lastDecodedText).then(() => {
    document.getElementById("pasteCopy").textContent = "copied!";
  });
});

// ── Quick QR generator ──────────────────────────────────────────
let quickDebounce = null;
const quickInput = document.getElementById("quickInput");
const quickOutput = document.getElementById("quickOutput");
const quickContainer = document.getElementById("quickQRContainer");

quickInput.addEventListener("input", () => {
  clearTimeout(quickDebounce);
  const text = quickInput.value.trim();
  if (!text) {
    quickOutput.classList.remove("visible");
    quickContainer.replaceChildren();
    return;
  }
  quickDebounce = setTimeout(() => {
    quickContainer.replaceChildren();
    quickContainer.appendChild(makeQRImage(text, 4));
    quickOutput.classList.add("visible");
  }, 150);
});

document.getElementById("quickSaveBtn").addEventListener("click", async () => {
  const text = quickInput.value.trim();
  if (!text) return;
  const items = await loadItems();
  let label;
  try {
    const u = new URL(text);
    label = u.hostname.replace(/^www\./, "");
  } catch {
    label = text.length > 30 ? text.slice(0, 30) + "…" : text;
  }
  items.unshift({ name: label, value: text });
  await saveItems(items);
  quickInput.value = "";
  quickOutput.classList.remove("visible");
  quickContainer.replaceChildren();
  render();
});

document.getElementById("quickClearBtn").addEventListener("click", () => {
  quickInput.value = "";
  quickOutput.classList.remove("visible");
  quickContainer.replaceChildren();
  quickInput.focus();
});

document.addEventListener("paste", (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      e.preventDefault();
      const blob = item.getAsFile();
      const img = new Image();
      img.onload = () => {
        const result = decodeQRFromImage(img);
        if (result) {
          showPasteResult(result.data);
        } else {
          showPasteResult("(could not decode QR code)");
        }
      };
      img.src = URL.createObjectURL(blob);
      return;
    }
  }
});
