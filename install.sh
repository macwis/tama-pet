#!/bin/sh
# Install tama-pet for the current user (Ubuntu 26.04 / GNOME 50 / Wayland).
set -e
SRC="$(cd "$(dirname "$0")" && pwd)/extension"
DEST="$HOME/.local/share/gnome-shell/extensions/tama-pet@local"
mkdir -p "$DEST"
cp "$SRC/extension.js" "$SRC/sprites.js" "$SRC/metadata.json" "$DEST/"
echo "Installed to: $DEST"
echo
echo "Next steps:"
echo "  1. (Optional, for a brand-new egg) rm -f ~/.local/share/tama-pet/state.json"
echo "  2. Enable it:   gnome-extensions enable tama-pet@local"
echo "     (takes effect immediately; no logout needed."
echo "      Log out/in only if the extension was already running.)"
echo
echo "Done. An egg will appear on your desktop - it hatches after a few minutes."
