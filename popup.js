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

  items.push({ name, value });
  await saveItems(items);

  document.getElementById("addForm").classList.remove("open");
  document.getElementById("newName").value = "";
  document.getElementById("newValue").value = "";
  render();
});

render();
