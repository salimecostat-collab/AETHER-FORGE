# AETHER FORGE 1.0 — Windows Release Packaging Script (Starter)
# Requires Rust stable (MSVC toolchain) and PowerShell 5.1+.

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$DistDir = Join-Path $RootDir "dist\windows-x64"

Write-Host "Building AETHER FORGE release binaries for Windows..."
Push-Location $RootDir
try {
    cargo test --workspace
    cargo build --release -p aether_forge_editor

    if (Test-Path $DistDir) { Remove-Item $DistDir -Recurse -Force }
    New-Item -ItemType Directory -Path $DistDir -Force | Out-Null

    Copy-Item "target\release\aether_forge_editor.exe" -Destination $DistDir
    Copy-Item "LICENSE", "THIRD_PARTY_LICENSES.md", "README.md" -Destination $DistDir
    Copy-Item "templates", "plugins", "schemas" -Destination $DistDir -Recurse

    Write-Host "Windows portable package staged at $DistDir"
    Write-Host "Next: wrap with WiX Toolset or Inno Setup to associate .aether files and generate installer."
}
finally {
    Pop-Location
}
