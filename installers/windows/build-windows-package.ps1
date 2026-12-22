<#
.SYNOPSIS
  Build portable ZIP bundles and Inno Setup .exe installers for Windows 32-bit (x86) and 64-bit (x64).
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\installers\windows\build-windows-package.ps1 -Arch both
#>
[CmdletBinding()]
param(
    [ValidateSet("both", "x64", "x86")]
    [string]$Arch = "both",
    [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"
$ScriptDir = $PSScriptRoot
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$OutRoot = Join-Path $RepoRoot "dist-windows"

Write-Host "Building AETHER FORGE web & backend assets..." -ForegroundColor Cyan
Push-Location $RepoRoot
try {
    if (Test-Path "package-lock.json") {
        & npm ci --no-audit --no-fund
    } else {
        & npm install --no-audit --no-fund
    }
    if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
    & npm run build
    if ($LASTEXITCODE -ne 0) { throw "Build failed." }
} finally {
    Pop-Location
}

New-Item -ItemType Directory -Path $OutRoot -Force | Out-Null
$TargetArches = if ($Arch -eq "both") { @("x64", "x86") } else { @($Arch) }

foreach ($A in $TargetArches) {
    $StageDir = Join-Path $OutRoot "aether-forge-win-$A"
    $BinDir = Join-Path $StageDir "bin"
    if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
    New-Item -ItemType Directory -Path $StageDir, $BinDir -Force | Out-Null

    foreach ($Folder in @("dist", "mcp", "aether-forge", "public", "node_modules")) {
        $Src = Join-Path $RepoRoot $Folder
        if (Test-Path $Src) { Copy-Item $Src -Destination (Join-Path $StageDir $Folder) -Recurse -Force }
    }
    foreach ($File in @("server.ts", "package.json", ".mcp.json", ".env.example", "README.md")) {
        $Src = Join-Path $RepoRoot $File
        if (Test-Path $Src) { Copy-Item $Src -Destination (Join-Path $StageDir $File) -Force }
    }

    @"
@echo off
setlocal
set "AETHER_HOME=%~dp0.."
if "%PORT%"=="" set "PORT=3000"
set "NODE_ENV=production"

if /I "%~1"=="--mcp-stdio" (
  cd /d "%AETHER_HOME%"
  call npx tsx mcp/stdio-server.ts
  exit /b %ERRORLEVEL%
)

cd /d "%AETHER_HOME%"
start "" /b cmd /c "npx tsx server.ts"
powershell -NoProfile -Command "for (`$i=0; `$i -lt 30; `$i++) { try { `$r = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:%PORT%/api/health -TimeoutSec 1; if (`$r.StatusCode -eq 200) { break } } catch {}; Start-Sleep -Milliseconds 300 }"
where msedge >nul 2>nul && (start "" msedge --app=http://127.0.0.1:%PORT% & exit /b 0)
where chrome >nul 2>nul && (start "" chrome --app=http://127.0.0.1:%PORT% & exit /b 0)
start "" http://127.0.0.1:%PORT%
"@ | Set-Content -Path (Join-Path $BinDir "aether-forge.cmd") -Encoding ASCII

    @"
@echo off
cd /d "%~dp0.."
call npx tsx mcp/stdio-server.ts
"@ | Set-Content -Path (Join-Path $BinDir "aether-forge-mcp.cmd") -Encoding ASCII

    Copy-Item (Join-Path $BinDir "aether-forge.cmd") -Destination (Join-Path $StageDir "Launch Aether Forge ($A).cmd") -Force

    @{ app = "Aether Forge"; version = $Version; arch = $A; portable = $true } |
        ConvertTo-Json | Set-Content -Path (Join-Path $StageDir "win-target.json") -Encoding UTF8

    $ZipPath = Join-Path $OutRoot "AetherForge-Desktop-$Version-win-$A.zip"
    if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
    Compress-Archive -Path "$StageDir\*" -DestinationPath $ZipPath -CompressionLevel Optimal
    Write-Host "Staged portable archive: $ZipPath" -ForegroundColor Green

    $Iscc = Get-Command iscc -ErrorAction SilentlyContinue
    if ($Iscc) {
        & $Iscc.Path "/DArch=$A" (Join-Path $ScriptDir "aether-forge.iss")
    }
}

Write-Host "Windows 32-bit (x86) & 64-bit (x64) packaging complete under $OutRoot" -ForegroundColor Cyan
