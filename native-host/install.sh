#!/bin/bash
set -e

HOST_NAME="qr_share"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HOST_PATH="$SCRIPT_DIR/host.js"

# Prompt for extension ID
if [ -z "$1" ]; then
  echo "Usage: ./install.sh <chrome-extension-id>"
  echo ""
  echo "Find your extension ID at chrome://extensions (enable Developer mode)"
  exit 1
fi

EXT_ID="$1"
MANIFEST_DIR="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"

mkdir -p "$MANIFEST_DIR"

cat > "$MANIFEST_DIR/$HOST_NAME.json" <<EOF
{
  "name": "$HOST_NAME",
  "description": "QR Share native messaging host",
  "path": "$HOST_PATH",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$EXT_ID/"
  ]
}
EOF

chmod +x "$HOST_PATH"

echo "Installed native messaging host manifest to:"
echo "  $MANIFEST_DIR/$HOST_NAME.json"
echo ""
echo "The host script is at: $HOST_PATH"
echo "Extension ID: $EXT_ID"
