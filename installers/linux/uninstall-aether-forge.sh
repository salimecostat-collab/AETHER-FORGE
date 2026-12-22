#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# AETHER FORGE — Clean Linux Uninstaller
# ==============================================================================

APP_NAME="aether-forge"
MODE="user"

if [ "${1:-}" = "--system" ]; then
  MODE="system"
fi

if [ "${MODE}" = "system" ]; then
  if [ "$(id -u)" -ne 0 ]; then
    echo "[ERROR] --system uninstall requires sudo/root." >&2
    exit 1
  fi
  rm -rf "/opt/${APP_NAME}"
  rm -f "/usr/local/bin/${APP_NAME}"
  rm -f "/usr/share/applications/aether-forge.desktop"
  rm -f "/usr/share/icons/hicolor/256x256/apps/aether-forge.jpg"
  rm -f "/usr/share/mime/packages/aether-forge.xml"
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
  echo "Removed system-wide AETHER FORGE installation."
else
  if command -v systemctl >/dev/null 2>&1; then
    systemctl --user disable --now aether-forge.service >/dev/null 2>&1 || true
    rm -f "${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/aether-forge.service"
    systemctl --user daemon-reload >/dev/null 2>&1 || true
  fi
  rm -rf "${XDG_DATA_HOME:-$HOME/.local/share}/${APP_NAME}"
  rm -f "$HOME/.local/bin/${APP_NAME}"
  rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/applications/aether-forge.desktop"
  rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/256x256/apps/aether-forge.jpg"
  rm -f "${XDG_DATA_HOME:-$HOME/.local/share}/mime/packages/aether-forge.xml"
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "${XDG_DATA_HOME:-$HOME/.local/share}/applications" >/dev/null 2>&1 || true
  echo "Removed user-space AETHER FORGE installation."
fi
