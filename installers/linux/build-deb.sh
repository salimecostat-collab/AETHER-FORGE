#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# AETHER FORGE — Debian/Ubuntu (.deb) Package Builder
# Produces: dist-linux/aether-forge_1.0.0_amd64.deb
# ==============================================================================

PKG_NAME="aether-forge"
VERSION="1.0.0"
ARCH="$(dpkg --print-architecture 2>/dev/null || echo 'amd64')"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
STAGE_DIR="${REPO_ROOT}/dist-linux/deb-stage"
OUT_DEB="${REPO_ROOT}/dist-linux/${PKG_NAME}_${VERSION}_${ARCH}.deb"

if ! command -v dpkg-deb >/dev/null 2>&1; then
  echo "[ERROR] dpkg-deb is required to build a .deb package (Ubuntu/Debian)." >&2
  exit 1
fi

echo "Building production web bundle..."
cd "${REPO_ROOT}"
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi
npm run build

echo "Staging .deb package tree..."
rm -rf "${STAGE_DIR}"
mkdir -p "${STAGE_DIR}/DEBIAN" \
  "${STAGE_DIR}/opt/${PKG_NAME}" \
  "${STAGE_DIR}/usr/bin" \
  "${STAGE_DIR}/usr/share/applications" \
  "${STAGE_DIR}/usr/share/icons/hicolor/256x256/apps" \
  "${STAGE_DIR}/usr/share/mime/packages"

cp -r "${REPO_ROOT}/dist" "${STAGE_DIR}/opt/${PKG_NAME}/dist"
cp -r "${REPO_ROOT}/mcp" "${STAGE_DIR}/opt/${PKG_NAME}/mcp"
cp -r "${REPO_ROOT}/aether-forge" "${STAGE_DIR}/opt/${PKG_NAME}/aether-forge"
[ -d "${REPO_ROOT}/public" ] && cp -r "${REPO_ROOT}/public" "${STAGE_DIR}/opt/${PKG_NAME}/public"
cp "${REPO_ROOT}/server.ts" "${STAGE_DIR}/opt/${PKG_NAME}/server.ts"
cp "${REPO_ROOT}/package.json" "${STAGE_DIR}/opt/${PKG_NAME}/package.json"
cp "${REPO_ROOT}/.mcp.json" "${STAGE_DIR}/opt/${PKG_NAME}/.mcp.json"
cp "${REPO_ROOT}/.env.example" "${STAGE_DIR}/opt/${PKG_NAME}/.env.example"
cp "${REPO_ROOT}/README.md" "${STAGE_DIR}/opt/${PKG_NAME}/README.md"
cp -a "${REPO_ROOT}/node_modules" "${STAGE_DIR}/opt/${PKG_NAME}/node_modules"

if [ -f "${REPO_ROOT}/src/assets/images/aether_forge_logo_1797966328375.jpg" ]; then
  cp "${REPO_ROOT}/src/assets/images/aether_forge_logo_1797966328375.jpg" \
    "${STAGE_DIR}/usr/share/icons/hicolor/256x256/apps/aether-forge.jpg"
fi

cat > "${STAGE_DIR}/usr/bin/${PKG_NAME}" <<'LAUNCHER'
#!/usr/bin/env bash
set -euo pipefail
AETHER_HOME="/opt/aether-forge"
PORT="${PORT:-3000}"

if [ "${1:-}" = "--mcp-stdio" ]; then
  cd "${AETHER_HOME}"
  exec npx tsx mcp/stdio-server.ts
fi

cd "${AETHER_HOME}"
export NODE_ENV=production
export PORT="${PORT}"

if [ "${1:-}" != "--no-browser" ] && command -v xdg-open >/dev/null 2>&1; then
  (
    for _ in $(seq 1 25); do
      if curl -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
        xdg-open "http://127.0.0.1:${PORT}" >/dev/null 2>&1 || true
        break
      fi
      sleep 0.3
    done
  ) &
fi

exec npx tsx server.ts
LAUNCHER
chmod 0755 "${STAGE_DIR}/usr/bin/${PKG_NAME}"

cat > "${STAGE_DIR}/usr/share/applications/aether-forge.desktop" <<'DESKTOP'
[Desktop Entry]
Version=1.0
Type=Application
Name=Aether Forge
GenericName=3D & 2D AI-Native Game Engine
Comment=Forge Worlds Beyond Limits — ACES PBR 3D Engine & MCP Studio (Developed by Slimani Salim)
Exec=/usr/bin/aether-forge %f
Icon=aether-forge
Terminal=false
Categories=Development;Graphics;3DGraphics;IDE;
MimeType=application/x-aether-project;
StartupNotify=true
DESKTOP

cat > "${STAGE_DIR}/usr/share/mime/packages/aether-forge.xml" <<'MIME'
<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/x-aether-project">
    <comment>AETHER FORGE Project File</comment>
    <glob pattern="*.aether"/>
  </mime-type>
</mime-info>
MIME

cat > "${STAGE_DIR}/DEBIAN/control" <<CONTROL
Package: ${PKG_NAME}
Version: ${VERSION}
Section: devel
Priority: optional
Architecture: ${ARCH}
Maintainer: Slimani Salim <salim@aetherforge.dev>
Depends: nodejs (>= 20.0.0), bash, curl
Description: AETHER FORGE AI-Native 3D & 2D Game Engine with MCP Server
 Next-generation ACES PBR 3D engine, live GLSL/WGSL shader lab, visual
 blueprints to Rust crates, 22 AI agents, and dual-transport MCP server.
CONTROL

cat > "${STAGE_DIR}/DEBIAN/postinst" <<'POSTINST'
#!/usr/bin/env bash
set -e
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database /usr/share/applications || true
command -v update-mime-database >/dev/null 2>&1 && update-mime-database /usr/share/mime || true
exit 0
POSTINST
chmod 0755 "${STAGE_DIR}/DEBIAN/postinst"

mkdir -p "$(dirname "${OUT_DEB}")"
dpkg-deb --build --root-owner-group "${STAGE_DIR}" "${OUT_DEB}"

echo ""
echo "Built Debian package: ${OUT_DEB}"
echo "Install with: sudo apt install -y \"${OUT_DEB}\""
