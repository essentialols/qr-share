# AGENTS.md

## What this is

QR Share is a Manifest V3 browser extension: a popup that stores labelled URLs and texts in `chrome.storage.local`, draws each as a QR code, and decodes QR images pasted from the clipboard. Optional Node scripts (a native messaging host, a command line client, an MCP server over HTTP and a stdio proxy for it) let programs outside the browser list, add and remove items. Everything is plain JavaScript with no build.

## Commands

There is no setup, build, test or lint command. The repository has no `package.json`, no lockfile, no Makefile and no CI.

- Load the extension: the repository root is the unpacked extension directory.
- Register the native host (writes into the user's home directory, see below): `native-host/install.sh <chrome-extension-id>`
- Command line client: `native-host/qr-share-cli.js list | get <name> | add <name> <value> | remove <name>`
- MCP server: `./mcp-server.js` (HTTP, `127.0.0.1:18248`, path `/mcp`)
- Stdio proxy for the MCP server: `./mcp-stdio-proxy.js`

## Layout

- `manifest.json`: name, version (1.1), permissions `storage` and `nativeMessaging`, popup and service worker.
- `popup.html`: markup and all CSS, inline in one `<style>` block. Loads `qrcode.min.js`, `jsqr.min.js`, then `popup.js`.
- `popup.js`: first-run seeding, the saved list, the add form, the quick QR field, paste decoding.
- `background.js`: service worker. Connects to the native host `qr_share`, answers `list`, `add`, `remove` and `get`, and draws a red dot on the toolbar icon after a native `add`.
- `native-host/host.js`: started by the browser. Bridges the Unix socket `/tmp/qr-share.sock` to native messaging on stdin and stdout, and drains `/tmp/qr-share-pending.json` when it starts.
- `native-host/qr-share-cli.js`: socket client. Queues `add` into the pending file when the socket is missing.
- `native-host/install.sh`: writes the native messaging manifest for Chrome on macOS.
- `mcp-server.js`: tool definitions (`qr_list`, `qr_add`, `qr_get`, `qr_remove`, `qr_wifi`, `qr_contact`, `qr_text`, `qr_clear`), their handlers, and the HTTP transport.
- `mcp-stdio-proxy.js`: forwards newline-delimited JSON-RPC from stdin to the HTTP endpoint.

## Conventions the code follows

- Extension scripts are classic scripts sharing globals (`qrcode`, `jsQR`); there are no ES modules and no bundler.
- The popup builds its DOM with `createElement`, `textContent` and `replaceChildren`. It never assigns HTML strings; keep it that way, since item names and values come from outside (pasted codes, the native host).
- Node scripts are CommonJS and use only built-in modules (`net`, `fs`, `http`).
- An item is `{ name, value }`. New items go to the front of the list (`unshift`).
- Storage keys: `items`, `initialized`, `hasDot`.

## Values that must stay in step

- Native host name `qr_share`: `background.js` and `native-host/install.sh`.
- Socket path `/tmp/qr-share.sock`: `native-host/host.js`, `native-host/qr-share-cli.js`, `mcp-server.js`.
- Pending file `/tmp/qr-share-pending.json`: `native-host/host.js`, `native-host/qr-share-cli.js`.
- Port 18248 and path `/mcp`: `mcp-server.js`, `mcp-stdio-proxy.js`.
- The command set (`list`, `add`, `remove`, `get`) is implemented in `background.js`; the CLI and the MCP server only send these.

## Do not hand-edit

- `qrcode.min.js`: qrcode-generator 1.4.4 as minified by jsDelivr (its header says so). Replace the whole file to upgrade.
- `jsqr.min.js`: a jsQR bundle. Despite the name it is not minified (about 10,000 lines). Replace the whole file to upgrade.

## Data and things not to commit or print

- Every new install is seeded with whatever is in `FIRST_RUN_ITEMS` in `popup.js`. Do not copy its values into docs, issues or logs, and do not add personal endpoints to the source: the repository is public.
- Stored values can be sensitive (the `qr_wifi` tool puts a Wi-Fi password into the item value). Do not paste the output of `list` or the contents of `/tmp/qr-share-pending.json` anywhere.
- The repository has no license file. Do not add one or state a license without the owner.

## Gotchas found by reading

- `MAX_ITEMS = 5` is enforced only by the add form. Quick save, paste decoding and native `add` ignore it.
- `showPasteResult` always saves what it is given, so a failed decode saves "(could not decode QR code)" as an item.
- `loadItems` in `popup.js` overwrites `items` with the default when `initialized` is not set. The native `add` in `background.js` does not set `initialized`, so items added before the popup's first opening are lost.
- `sendToChrome` in `host.js` writes `json.length` as the length prefix. That is the UTF-16 length, not the byte length, so any non-ASCII character in a name or value breaks the framing. `qr_text` in `mcp-server.js` appends "…" to truncated labels and triggers this.
- `host.js` parses the socket buffer as soon as it is valid JSON and treats a parse error as "wait for more"; there is no delimiter and no size limit.
- `remove` by name deletes the first item with that name; names are not unique. `qr_clear` removes by index, last to first.
- `native-host/host.js` and `mcp-stdio-proxy.js` have the shebang `#!/opt/homebrew/bin/node`; the other two Node scripts use `#!/usr/bin/env node`.
- `install.sh` handles only Google Chrome on macOS, and the manifest it writes holds the absolute path of this checkout, so moving the checkout breaks the host until the script is run again. Error texts in `mcp-server.js` refer to Brave.
- `mcp-server.js` reports `serverInfo.version` 1.0.0 and protocol version `2024-11-05`; neither is tied to `manifest.json`.

## Not without the owner

- Running `native-host/install.sh`: it writes into `~/Library/Application Support/Google/Chrome/NativeMessagingHosts/` and changes file modes.
- Starting `mcp-server.js` on a machine where the extension holds real items, or calling `qr_clear` or `remove` against it.
- Changing `manifest.json` permissions or version, or packaging and publishing the extension.
- Pushing to `master`.
