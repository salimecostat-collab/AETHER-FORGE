#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# AETHER FORGE — Native Linux Installer (User-space & System-wide)
# Developed by Slimani Salim
# Supports: Ubuntu / Debian / Mint / Pop!_OS / Fedora / Arch / generic Linux
# ==============================================================================

APP_NAME="aether-forge"
DISPLAY_NAME="AETHER FORGE"
VERSION="1.0.0"
MIN_NODE_MAJOR=20

MODE="user" # "user" (~/.local) or "system" (/opt + /usr/local/bin)
WITH_SYSTEMD=0
SKIP_BUILD=0

for arg in "$@"; do
  case "$arg" in
    --system) MODE="system" ;;
    --user) MODE="user" ;;
    --systemd) WITH_SYSTEMD=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    --help|-h)
      cat <<'USAGE'
AETHER FORGE Linux Installer

Usage:
  ./installers/linux/install-aether-forge.sh [OPTIONS]

Options:
  --user         Install into ~/.local/share/aether-forge (default, no sudo needed)
  --system       Install into /opt/aether-forge & /usr/local/bin (requires root/sudo)
  --systemd      Enable a systemd user service (aether-forge.service)
  --skip-build   Skip npm ci / npm run build if dist/ is already compiled
  -h, --help     Show this help message
USAGE
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

echo "=================================================================="
echo "  ${DISPLAY_NAME} v${VERSION} — Linux Installer"
echo "  Developed by Slimani Salim"
echo "=================================================================="

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] Node.js (>= v${MIN_NODE_MAJOR}) and npm are required." >&2
  echo "Install Node.js LTS from https://nodejs.org or your distribution package manager." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "${NODE_MAJOR}" -lt "${MIN_NODE_MAJOR}" ]; then
  echo "[ERROR] Detected Node.js v$(node -v). Requires Node.js v${MIN_NODE_MAJOR}+." >&2
  exit 1
fi

if [ "${MODE}" = "system" ]; then
  if [ "$(id -u)" -ne 0 ]; then
    echo "[ERROR] --system mode requires root privileges. Run with sudo." >&2
    exit 1
  fi
  INSTALL_DIR="/opt/${APP_NAME}"
  BIN_DIR="/usr/local/bin"
  APPLICATIONS_DIR="/usr/share/applications"
  ICON_DIR="/usr/share/icons/hicolor/256x256/apps"
  MIME_DIR="/usr/share/mime/packages"
else
  INSTALL_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/${APP_NAME}"
  BIN_DIR="$HOME/.local/bin"
  APPLICATIONS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  ICON_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/256x256/apps"
  MIME_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/mime/packages"
fi

echo "[1/5] Preparing install directories..."
mkdir -p "${INSTALL_DIR}" "${BIN_DIR}" "${APPLICATIONS_DIR}" "${ICON_DIR}" "${MIME_DIR}"

if [ "${SKIP_BUILD}" -eq 0 ]; then
  echo "[2/5] Installing dependencies and building production bundle..."
  cd "${REPO_ROOT}"
  npm ci --no-audit --no-fund || npm install --no-audit --no-fund
  npm run build
else
  echo "[2/5] Skipping npm build (--skip-build)..."
fi

echo "[3/5] Copying AETHER FORGE runtime files to ${INSTALL_DIR}..."
rm -rf "${INSTALL_DIR}/dist" "${INSTALL_DIR}/mcp" "${INSTALL_DIR}/aether-forge" "${INSTALL_DIR}/public"
cp -r "${REPO_ROOT}/dist" "${INSTALL_DIR}/dist"
cp -r "${REPO_ROOT}/mcp" "${INSTALL_DIR}/mcp"
cp -r "${REPO_ROOT}/aether-forge" "${INSTALL_DIR}/aether-forge"
if [ -d "${REPO_ROOT}/public" ]; then
  cp -r "${REPO_ROOT}/public" "${INSTALL_DIR}/public"
fi
cp "${REPO_ROOT}/server.ts" "${INSTALL_DIR}/server.ts"
cp "${REPO_ROOT}/package.json" "${INSTALL_DIR}/package.json"
cp "${REPO_ROOT}/.mcp.json" "${INSTALL_DIR}/.mcp.json"
cp "${REPO_ROOT}/.env.example" "${INSTALL_DIR}/.env.example"
cp "${REPO_ROOT}/README.md" "${INSTALL_DIR}/README.md"

if [ ! -f "${INSTALL_DIR}/.env" ]; then
  cp "${REPO_ROOT}/.env.example" "${INSTALL_DIR}/.env"
  chmod 600 "${INSTALL_DIR}/.env"
fi

# Install runtime dependencies inside INSTALL_DIR cleanly (includes tsx for server.ts / mcp stdio)
if [ -d "${REPO_ROOT}/node_modules" ]; then
  rm -rf "${INSTALL_DIR}/node_modules"
  cp -a "${REPO_ROOT}/node_modules" "${INSTALL_DIR}/node_modules"
fi

echo "[4/5] Creating CLI launcher (${BIN_DIR}/${APP_NAME}) & Desktop integration..."
cat > "${BIN_DIR}/${APP_NAME}" <<LAUNCHER
#!/usr/bin/env bash
set -euo pipefail

AETHER_HOME="${INSTALL_DIR}"
PORT="\${PORT:-3000}"

case "\${1:-}" in
  --mcp-stdio)
    cd "\${AETHER_HOME}"
    exec npx tsx mcp/stdio-server.ts
    ;;
  --dev)
    cd "\${AETHER_HOME}"
    exec npx tsx server.ts
    ;;
  --status)
    curl -fsS "http://127.0.0.1:\${PORT}/api/health" && echo "" || { echo "AETHER FORGE is not running on port \${PORT}"; exit 1; }
    ;;
  --help|-h)
    echo "AETHER FORGE CLI Launcher"
    echo "Usage: aether-forge [--mcp-stdio | --dev | --status | --no-browser]"
    exit 0
    ;;
esac

cd "\${AETHER_HOME}"
export NODE_ENV=production
export PORT="\${PORT}"

if [ "\${1:-}" != "--no-browser" ] && command -v xdg-open >/dev/null 2>&1; then
  (
    for _ in \$(seq 1 25); do
      if curl -fsS "http://127.0.0.1:\${PORT}/api/health" >/dev/null 2>&1; then
        xdg-open "http://127.0.0.1:\${PORT}" >/dev/null 2>&1 || true
        break
      fi
      sleep 0.3
    done
  ) &
fi

exec npx tsx server.ts
LAUNCHER
chmod +x "${BIN_DIR}/${APP_NAME}"

# Install emblem icon
if [ -f "${REPO_ROOT}/src/assets/images/aether_forge_logo_1797966328375.jpg" ]; then
  cp "${REPO_ROOT}/src/assets/images/aether_forge_logo_1797966328375.jpg" "${ICON_DIR}/aether-forge.jpg"
fi

# Desktop entry
cat > "${APPLICATIONS_DIR}/aether-forge.desktop" <<DESKTOP
[Desktop Entry]
Version=1.0
Type=Application
Name=Aether Forge
GenericName=3D & 2D AI-Native Game Engine
Comment=Forge Worlds Beyond Limits — ACES PBR 3D Engine & MCP Studio (Developed by Slimani Salim)
Exec=${BIN_DIR}/${APP_NAME} %f
Icon=${ICON_DIR}/aether-forge.jpg
Terminal=false
Categories=Development;Graphics;3DGraphics;IDE;
Keywords=3D;Game Engine;Rust;WebGL;Shader;MCP;
MimeType=application/x-aether-project;
StartupNotify=true
DESKTOP
chmod 644 "${APPLICATIONS_DIR}/aether-forge.desktop"

# Custom MIME type for .aether projects
cat > "${MIME_DIR}/aether-forge.xml" <<'MIME'
<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/x-aether-project">
    <comment>AETHER FORGE Project File</comment>
    <glob pattern="*.aether"/>
  </mime-type>
</mime-info>
MIME

command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "${APPLICATIONS_DIR}" >/dev/null 2>&1 || true
command -v update-mime-database >/dev/null 2>&1 && update-mime-database "$(dirname "${MIME_DIR}")" >/dev/null 2>&1 || true

if [ "${WITH_SYSTEMD}" -eq 1 ] && [ "${MODE}" = "user" ] && command -v systemctl >/dev/null 2>&1; then
  echo "[5/5] Installing systemd user service..."
  SYSTEMD_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
  mkdir -p "${SYSTEMD_DIR}"
  cat > "${SYSTEMD_DIR}/aether-forge.service" <<UNIT
[Unit]
Description=AETHER FORGE 3D Game Engine & MCP Server
After=network.target

[Service]
Type=simple
WorkingDirectory=${INSTALL_DIR}
Environment=NODE_ENV=production
Environment=PORT=3000
ExecStart=${BIN_DIR}/${APP_NAME} --no-browser
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
UNIT
  systemctl --user daemon-reload >/dev/null 2>&1 || true
  systemctl --user enable --now aether-forge.service >/dev/null 2>&1 || true
else
  echo "[5/5] Finalizing installation..."
fi

echo ""
echo "Installation complete!"
echo "  Binary:      ${BIN_DIR}/${APP_NAME}"
echo "  App Home:    ${INSTALL_DIR}"
echo "  Desktop:     ${APPLICATIONS_DIR}/aether-forge.desktop"
echo ""
if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
  echo "Note: Add ${BIN_DIR} to your PATH:"
  echo "  export PATH=\"${BIN_DIR}:\$PATH\""
  echo ""
fi
echo "Run now:  ${APP_NAME}"
echo "MCP CLI:  ${APP_NAME} --mcp-stdio"
