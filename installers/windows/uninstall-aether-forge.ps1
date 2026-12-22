<#
.SYNOPSIS
  AETHER FORGE — Clean Windows Desktop Uninstaller
#>
[CmdletBinding()]
param(
    [ValidateSet("User", "Machine")]
    [string]$Scope = "User"
)

$ErrorActionPreference = "Continue"

if ($Scope -eq "Machine") {
    foreach ($Dir in @(
        (Join-Path $env:ProgramFiles "Aether Forge"),
        (Join-Path ${env:ProgramFiles(x86)} "Aether Forge")
    )) {
        if ($Dir -and (Test-Path $Dir)) { Remove-Item $Dir -Recurse -Force }
    }
    $StartDir = Join-Path $env:ProgramData "Microsoft\Windows\Start Menu\Programs\Aether Forge"
    if (Test-Path $StartDir) { Remove-Item $StartDir -Recurse -Force }
    Remove-Item "HKLM:\Software\Classes\.aether" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item "HKLM:\Software\Classes\AetherForge.Project" -Recurse -Force -ErrorAction SilentlyContinue
} else {
    $InstallDir = Join-Path $env:LOCALAPPDATA "AetherForge"
    $BinDir = Join-Path $InstallDir "bin"
    if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
    $StartDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Aether Forge"
    if (Test-Path $StartDir) { Remove-Item $StartDir -Recurse -Force }
    $DesktopLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "Aether Forge.lnk"
    if (Test-Path $DesktopLnk) { Remove-Item $DesktopLnk -Force }
    Remove-Item "HKCU:\Software\Classes\.aether" -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item "HKCU:\Software\Classes\AetherForge.Project" -Recurse -Force -ErrorAction SilentlyContinue

    $CurrentPath = [Environment]::GetEnvironmentVariable("Path", "User")
    if ($CurrentPath -and $CurrentPath -like "*$BinDir*") {
        $Cleaned = ($CurrentPath -split ";" | Where-Object { $_ -and $_ -ne $BinDir }) -join ";"
        [Environment]::SetEnvironmentVariable("Path", $Cleaned, "User")
    }
}

Write-Host "AETHER FORGE Desktop ($Scope) removed cleanly." -ForegroundColor Green
