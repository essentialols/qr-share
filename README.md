# QR Share

A Manifest V3 browser extension that keeps a short list of labelled URLs and texts and shows each one as a QR code, so that something on the computer can be picked up by a phone camera. It also decodes a QR code image pasted from the clipboard. A set of optional Node scripts lets a terminal or an MCP client read and add items through a native messaging host.

## Status

`manifest.json` declares version 1.1. The repository has a single branch, `master`. There is no build step, no package manifest, no test suite and no license file.

## What the popup does

- **Saved items.** Each item is a label and a value. Clicking a label opens its QR code with the value printed below it; "remove" deletes the item.
- **Add QR code.** A form with a label and a value. The button is hidden once the list holds 5 items.
- **Quick QR code.** Typing in the field draws a QR code as you type. "save" stores it, with a label taken from the URL's host name or from the first 30 characters of the text.
- **Paste to decode.** Pasting an image into the popup decodes the QR code in it, shows the text (as a link when it is a URL) with a copy button, and saves it to the list as a "Scanned: ..." item.

Items live in `chrome.storage.local`. The extension asks for two permissions, `storage` and `nativeMessaging`, and its code sends nothing to any server.

On first use the list is seeded with one default item, defined in `FIRST_RUN_ITEMS` at the top of `popup.js`. Change or empty that array if you do not want it.

## Install

There is nothing to build. The repository root is the extension directory (`manifest.json` is at the top level), so it is loaded as an unpacked extension from `chrome://extensions` with Developer mode switched on.

## Optional: native host, command line and MCP

These parts are only needed to reach the list from outside the browser. They are written for macOS with Node installed: `native-host/host.js` and `mcp-stdio-proxy.js` start with `#!/opt/homebrew/bin/node`, and the install script writes into Chrome's macOS configuration directory. None of the scripts needs an npm package.

### Native messaging host

```
native-host/install.sh <chrome-extension-id>
```

The extension ID is shown at `chrome://extensions`. The script writes `qr_share.json` to `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/`, pointing at the absolute path of `native-host/host.js` in this checkout and allowing only that extension ID, and marks `host.js` executable.

How the pieces talk:

1. `background.js` calls `chrome.runtime.connectNative("qr_share")` when the service worker starts, and tries again 5 seconds after a disconnect.
2. The browser starts `host.js`, which listens on the Unix socket `/tmp/qr-share.sock` (mode 600).
3. A client writes one JSON command to the socket. The host forwards it to the extension and returns the extension's answer.

The commands are `list`, `get`, `add` and `remove`. An item added this way puts a red dot on the toolbar icon until the popup is next opened.

### Command line

```
native-host/qr-share-cli.js list
native-host/qr-share-cli.js get <name>
native-host/qr-share-cli.js add <name> <value>
native-host/qr-share-cli.js remove <name>
```

If the socket is not there when `add` runs, the item is written to `/tmp/qr-share-pending.json`, and the host sends it to the extension the next time it starts.

### MCP server

```
./mcp-server.js
```

Serves JSON-RPC over HTTP POST at `http://127.0.0.1:18248/mcp` and talks to the same Unix socket. Tools:

| Tool | What it does |
|------|--------------|
| `qr_list` | List the stored items |
| `qr_add` | Add an item with a name and a value |
| `qr_get` | Get an item by name |
| `qr_remove` | Remove an item by name |
| `qr_text` | Add an item from a text or URL, with a generated label |
| `qr_wifi` | Add a Wi-Fi join code (`WIFI:` format) from SSID, password, security type and hidden flag |
| `qr_contact` | Add a vCard 3.0 contact code |
| `qr_clear` | Remove every item |

`mcp-stdio-proxy.js` reads newline-delimited JSON-RPC on stdin and forwards each line to that HTTP endpoint, for clients that only speak stdio.

## Layout

| Path | Purpose |
|------|---------|
| `manifest.json` | Extension manifest (Manifest V3) |
| `popup.html`, `popup.js` | Popup interface and all list logic |
| `background.js` | Service worker: native messaging bridge and the toolbar dot |
| `qrcode.min.js` | Vendored qrcode-generator 1.4.4, used to draw QR codes |
| `jsqr.min.js` | Vendored jsQR bundle, used to decode pasted images |
| `icon48.png`, `icon128.png` | Icons |
| `native-host/host.js` | Native messaging host and Unix socket server |
| `native-host/install.sh` | Registers the host for Chrome on macOS |
| `native-host/qr-share-cli.js` | Command line client for the socket |
| `mcp-server.js` | MCP server over HTTP |
| `mcp-stdio-proxy.js` | Stdio-to-HTTP proxy for the MCP server |

## Known gaps

These come from reading the code.

- The 5-item limit applies only to the "Add QR code" form. Quick save, pasted codes and items added through the native host are not limited.
- When a pasted image cannot be decoded, the message "(could not decode QR code)" is itself saved as an item.
- The first time the popup is opened it replaces the stored list with the default item, so anything added through the native host before that is lost.
- `host.js` frames its messages to the browser with the string length, not the byte length, so a name or value with non-ASCII characters is framed wrongly. `qr_text` adds an ellipsis character to labels cut at 30 characters, which runs into this.
- `install.sh` registers the host for Google Chrome on macOS only. The error texts in `mcp-server.js` mention Brave, but the script does not write to any other browser's directory.
- The MCP endpoint has no authentication. It is bound to 127.0.0.1, so any local process can list, add and remove items. Values, including a Wi-Fi password given to `qr_wifi`, are stored as plain text in the extension's local storage.
- The MCP server reports its own version as 1.0.0; the extension is 1.1.
