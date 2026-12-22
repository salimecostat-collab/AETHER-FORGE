# AETHER FORGE 1.0 — Windows Native Rust Release Packaging (32-bit x86 & 64-bit x64)
# Requires Rust stable MSVC toolchain with x86_64-pc-windows-msvc & i686-pc-windows-msvc targets.
param(
    [ValidateSet("x64", "x86", "both")]
    [string]$Arch = "both"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

$TargetList = switch ($Arch) {
    "x64"  { @(@{ Name = "windows-x64"; Triple = "x86_64-pc-windows-msvc" }) }
    "x86"  { @(@{ Name = "windows-x86"; Triple = "i686-pc-windows-msvc" }) }
    "both" { @(
        @{ Name = "windows-x64"; Triple = "x86_64-pc-windows-msvc" },
        @{ Name = "windows-x86"; Triple = "i686-pc-windows-msvc" }
    ) }
}

Push-Location $RootDir
try {
    cargo test --workspace

    foreach ($T in $TargetList) {
        $Triple = $T.Triple
        $DistDir = Join-Path $RootDir "dist\$($T.Name)"
        Write-Host "Building AETHER FORGE Rust binary for $Triple..."
        cargo build --release -p aether_forge_editor --target $Triple

        if (Test-Path $DistDir) { Remove-Item $DistDir -Recurse -Force }
        New-Item -ItemType Directory -Path $DistDir -Force | Out-Null

        Copy-Item "target\$Triple\release\aether_forge_editor.exe" -Destination $DistDir
        Copy-Item "LICENSE", "THIRD_PARTY_LICENSES.md", "README.md" -Destination $DistDir
        Copy-Item "templates", "plugins", "schemas" -Destination $DistDir -Recurse
        Write-Host "Staged $Triple package at $DistDir"
    }
}
finally {
    Pop-Location
}
