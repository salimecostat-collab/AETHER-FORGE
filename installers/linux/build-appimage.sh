#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# AETHER FORGE — Portable Linux AppImage Builder
# Produces: dist-linux/AetherForge-1.0.0-x86_64.AppImage (if appimagetool is installed)
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
APPDIR="${REPO_ROOT}/dist-linux/AetherForge.AppDir"
OUT_APPIMAGE="${REPO_ROOT}/dist-linux/AetherForge-1.0.0-x86_64.AppImage"

echo "Building production web bundle..."
cd "${REPO_ROOT}"
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi
npm run build

echo "Staging AppDir..."
rm -rf "${APPDIR}"
mkdir -p "${APPDIR}/usr/lib/aether-forge" "${APPDIR}/usr/bin"

cp -r "${REPO_ROOT}/dist" "${APPDIR}/usr/lib/aether-forge/dist"
cp -r "${REPO_ROOT}/mcp" "${APPDIR}/usr/lib/aether-forge/mcp"
cp -r "${REPO_ROOT}/aether-forge" "${APPDIR}/usr/lib/aether-forge/aether-forge"
[ -d "${REPO_ROOT}/public" ] && cp -r "${REPO_ROOT}/public" "${APPDIR}/usr/lib/aether-forge/public"
cp "${REPO_ROOT}/server.ts" "${APPDIR}/usr/lib/aether-forge/server.ts"
cp "${REPO_ROOT}/package.json" "${APPDIR}/usr/lib/aether-forge/package.json"
cp "${REPO_ROOT}/.mcp.json" "${APPDIR}/usr/lib/aether-forge/.mcp.json"
cp "${REPO_ROOT}/.env.example" "${APPDIR}/usr/lib/aether-forge/.env.example"
cp -a "${REPO_ROOT}/node_modules" "${APPDIR}/usr/lib/aether-forge/node_modules"

if [ -f "${REPO_ROOT}/src/assets/images/aether_forge_logo_1797966328375.jpg" ]; then
  cp "${REPO_ROOT}/src/assets/images/aether_forge_logo_1797966328375.jpg" "${APPDIR}/aether-forge.jpg"
fi

cat > "${APPDIR}/aether-forge.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=Aether Forge
Comment=AI-Native 3D Game Engine & MCP Studio (Developed by Slimani Salim)
Exec=aether-forge
Icon=aether-forge
Categories=Development;Graphics;3DGraphics;
Terminal=false
DESKTOP

cat > "${APPDIR}/AppRun" <<'APPRUN'
#!/usr/bin/env bash
set -euo pipefail
HERE="$(dirname "$(readlink -f "$0")")"
AETHER_HOME="${HERE}/usr/lib/aether-forge"
PORT="${PORT:-3000}"

if [ "${1:-}" = "--mcp-stdio" ]; then
  cd "${AETHER_HOME}"
  exec npx tsx mcp/stdio-server.ts
fi

cd "${AETHER_HOME}"
export NODE_ENV=production
export PORT="${PORT}"

if command -v xdg-open >/dev/null 2>&1; then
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
APPRUN
chmod +x "${APPDIR}/AppRun"

if command -v appimagetool >/dev/null 2>&1; then
  ARCH=x86_64 appimagetool "${APPDIR}" "${OUT_APPIMAGE}"
  echo "Built AppImage: ${OUT_APPIMAGE}"
else
  echo "AppDir staged at ${APPDIR}."
  echo "Install appimagetool and run: ARCH=x86_64 appimagetool \"${APPDIR}\" \"${OUT_APPIMAGE}\""
fi
