<#
.SYNOPSIS
  AETHER FORGE — Windows Desktop Installer (32-bit x86 & 64-bit x64)
  Developed by Slimani Salim
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\installers\windows\install-aether-forge.ps1 -Arch x64
  powershell -ExecutionPolicy Bypass -File .\installers\windows\install-aether-forge.ps1 -Arch x86
#>
[CmdletBinding()]
param(
    [ValidateSet("auto", "x64", "x86")]
    [string]$Arch = "auto",

    [ValidateSet("User", "Machine")]
    [string]$Scope = "User",

    [switch]$SkipBuild,
    [switch]$NoDesktopShortcut
)

$ErrorActionPreference = "Stop"
$AppName = "Aether Forge"
$ExeSlug = "aether-forge"
$Version = "1.0.0"

if ($Arch -eq "auto") {
    if ([Environment]::Is64BitOperatingSystem) {
        $Arch = "x64"
    } else {
        $Arch = "x86"
    }
}

$ScriptDir = $PSScriptRoot
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  AETHER FORGE v$Version — Windows Desktop Installer ($Arch)" -ForegroundColor Cyan
Write-Host "  Developed by Slimani Salim" -ForegroundColor Gray
Write-Host "==================================================================" -ForegroundColor Cyan

# Check Node.js >= 20
$NodeCmd = Get-Command node -ErrorAction SilentlyContinue
$NpmCmd = Get-Command npm -ErrorAction SilentlyContinue
if (-not $NodeCmd -or -not $NpmCmd) {
    throw "Node.js v20+ and npm are required. Install Node.js ($Arch) from https://nodejs.org/"
}
$NodeMajor = [int](& node -p "process.versions.node.split('.')[0]")
if ($NodeMajor -lt 20) {
    throw "Detected Node.js v$(& node -v). Node.js v20+ is required."
}

if ($Scope -eq "Machine") {
    $Principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $Principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw "-Scope Machine requires running PowerShell as Administrator."
    }
    $BaseProgramDir = if ($Arch -eq "x86" -and [Environment]::Is64BitOperatingSystem) {
        ${env:ProgramFiles(x86)}
    } else {
        $env:ProgramFiles
    }
    $InstallDir = Join-Path $BaseProgramDir "Aether Forge"
    $StartMenuDir = Join-Path $env:ProgramData "Microsoft\Windows\Start Menu\Programs\Aether Forge"
    $RegRoot = "HKLM:\Software"
} else {
    $InstallDir = Join-Path $env:LOCALAPPDATA "AetherForge"
    $StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Aether Forge"
    $RegRoot = "HKCU:\Software"
}

$BinDir = Join-Path $InstallDir "bin"
New-Item -ItemType Directory -Path $InstallDir, $BinDir, $StartMenuDir -Force | Out-Null

if (-not $SkipBuild) {
    Write-Host "[1/5] Installing dependencies and compiling production studio..." -ForegroundColor Green
    Push-Location $RepoRoot
    try {
        & npm ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { & npm install --no-audit --no-fund }
        & npm run build
        if ($LASTEXITCODE -ne 0) { throw "Vite production build failed." }
    } finally {
        Pop-Location
    }
} else {
    Write-Host "[1/5] Skipping npm build (-SkipBuild)..." -ForegroundColor Yellow
}

Write-Host "[2/5] Copying AETHER FORGE Desktop files ($Arch) to $InstallDir..." -ForegroundColor Green
foreach ($Folder in @("dist", "mcp", "aether-forge", "public", "node_modules")) {
    $Src = Join-Path $RepoRoot $Folder
    $Dst = Join-Path $InstallDir $Folder
    if (Test-Path $Dst) { Remove-Item $Dst -Recurse -Force }
    if (Test-Path $Src) { Copy-Item $Src -Destination $Dst -Recurse -Force }
}
foreach ($File in @("server.ts", "package.json", ".mcp.json", ".env.example", "README.md")) {
    $Src = Join-Path $RepoRoot $File
    if (Test-Path $Src) { Copy-Item $Src -Destination (Join-Path $InstallDir $File) -Force }
}
$EnvFile = Join-Path $InstallDir ".env"
if (-not (Test-Path $EnvFile)) {
    Copy-Item (Join-Path $RepoRoot ".env.example") -Destination $EnvFile
}

# Generate desktop app icon (.ico or .jpg fallback)
$LogoSrc = Join-Path $RepoRoot "src\assets\images\aether_forge_logo_1797966328375.jpg"
$IconDest = Join-Path $InstallDir "aether-forge.jpg"
if (Test-Path $LogoSrc) {
    Copy-Item $LogoSrc -Destination $IconDest -Force
}

Write-Host "[3/5] Creating Desktop Window Launcher & CLI commands..." -ForegroundColor Green
$LauncherCmd = Join-Path $BinDir "$ExeSlug.cmd"
@"
@echo off
setlocal
set "AETHER_HOME=$InstallDir"
if "%PORT%"=="" set "PORT=3000"
set "NODE_ENV=production"

if /I "%~1"=="--mcp-stdio" (
  cd /d "%AETHER_HOME%"
  call npx tsx mcp/stdio-server.ts
  exit /b %ERRORLEVEL%
)

if /I "%~1"=="--server-only" (
  cd /d "%AETHER_HOME%"
  call npx tsx server.ts
  exit /b %ERRORLEVEL%
)

cd /d "%AETHER_HOME%"
start "" /b cmd /c "npx tsx server.ts"

powershell -NoProfile -Command "for (`$i=0; `$i -lt 30; `$i++) { try { `$r = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:%PORT%/api/health -TimeoutSec 1; if (`$r.StatusCode -eq 200) { break } } catch {}; Start-Sleep -Milliseconds 300 }"

where msedge >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  start "" msedge --app=http://127.0.0.1:%PORT%
  exit /b 0
)

where chrome >nul 2>nul
if %ERRORLEVEL% EQU 0 (
  start "" chrome --app=http://127.0.0.1:%PORT%
  exit /b 0
)

start "" http://127.0.0.1:%PORT%
"@ | Set-Content -Path $LauncherCmd -Encoding ASCII

$McpCmd = Join-Path $BinDir "aether-forge-mcp.cmd"
@"
@echo off
cd /d "$InstallDir"
call npx tsx mcp/stdio-server.ts
"@ | Set-Content -Path $McpCmd -Encoding ASCII

# Add InstallDir\bin to PATH cleanly
$PathScope = if ($Scope -eq "Machine") { "Machine" } else { "User" }
$CurrentPath = [Environment]::GetEnvironmentVariable("Path", $PathScope)
if ($CurrentPath -notlike "*$BinDir*") {
    $NewPath = if ([string]::IsNullOrWhiteSpace($CurrentPath)) { $BinDir } else { "$CurrentPath;$BinDir" }
    [Environment]::SetEnvironmentVariable("Path", $NewPath, $PathScope)
}

Write-Host "[4/5] Registering Start Menu, Desktop Shortcut, and .aether files..." -ForegroundColor Green
$WshShell = New-Object -ComObject WScript.Shell

$StartShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuDir "Aether Forge ($Arch).lnk"))
$StartShortcut.TargetPath = $LauncherCmd
$StartShortcut.WorkingDirectory = $InstallDir
$StartShortcut.WindowStyle = 7
$StartShortcut.Description = "AETHER FORGE 3D & 2D Game Engine ($Arch)"
$StartShortcut.Save()

if (-not $NoDesktopShortcut) {
    $DesktopDir = [Environment]::GetFolderPath("Desktop")
    $DeskShortcut = $WshShell.CreateShortcut((Join-Path $DesktopDir "Aether Forge.lnk"))
    $DeskShortcut.TargetPath = $LauncherCmd
    $DeskShortcut.WorkingDirectory = $InstallDir
    $DeskShortcut.WindowStyle = 7
    $DeskShortcut.Description = "Launch AETHER FORGE Desktop ($Arch)"
    $DeskShortcut.Save()
}

# Register .aether project file association
New-Item -Path "$RegRoot\Classes\.aether" -Force | Out-Null
Set-ItemProperty -Path "$RegRoot\Classes\.aether" -Name "(Default)" -Value "AetherForge.Project"
New-Item -Path "$RegRoot\Classes\AetherForge.Project\shell\open\command" -Force | Out-Null
Set-ItemProperty -Path "$RegRoot\Classes\AetherForge.Project" -Name "(Default)" -Value "AETHER FORGE Project"
Set-ItemProperty -Path "$RegRoot\Classes\AetherForge.Project\shell\open\command" -Name "(Default)" -Value "`"$LauncherCmd`" `"%1`""

# Add architecture marker metadata
@{
    appName = $AppName
    version = $Version
    architecture = $Arch
    scope = $Scope
    installedAt = (Get-Date).ToString("o")
} | ConvertTo-Json | Set-Content -Path (Join-Path $InstallDir "install-manifest.json") -Encoding UTF8

Write-Host "[5/5] Done!" -ForegroundColor Green
Write-Host ""
Write-Host "AETHER FORGE Desktop ($Arch) installed to: $InstallDir" -ForegroundColor Cyan
Write-Host "  Desktop App:   Launch 'Aether Forge' from Desktop / Start Menu"
Write-Host "  CLI Command:   aether-forge"
Write-Host "  MCP Stdio CLI: aether-forge --mcp-stdio"
