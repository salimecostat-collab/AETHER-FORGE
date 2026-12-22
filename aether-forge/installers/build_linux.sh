#!/usr/bin/env bash
set -euo pipefail

# AETHER FORGE 1.0 — Linux Release Packaging Script (Starter)
# Requires Rust stable toolchain + Linux windowing/GPU dev libraries.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="${ROOT_DIR}/dist/linux-x64"

echo "Building AETHER FORGE release binaries for Linux..."
cd "${ROOT_DIR}"
cargo test --workspace
cargo build --release -p aether_forge_editor

rm -rf "${DIST_DIR}"
mkdir -p "${DIST_DIR}"
cp target/release/aether_forge_editor "${DIST_DIR}/aether-forge-editor"
cp LICENSE THIRD_PARTY_LICENSES.md README.md "${DIST_DIR}/"
cp -r templates plugins schemas "${DIST_DIR}/"

cat > "${DIST_DIR}/aether-forge.desktop" <<EOF
[Desktop Entry]
Name=Aether Forge
Comment=AI-Native 3D Game Development Ecosystem
Exec=aether-forge-editor %f
Type=Application
Categories=Development;Graphics;3DGraphics;
MimeType=application/x-aether-project;
EOF

echo "Linux package staged at ${DIST_DIR}"
echo "Next: wrap with AppImageTool or dpkg-deb for distribution."
