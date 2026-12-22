; ==============================================================================
; AETHER FORGE 1.0 — Inno Setup Installer Script (Windows 32-bit x86 & 64-bit x64)
; Compile with Inno Setup 6+:
;   iscc /DArch=x64 installers\windows\aether-forge.iss
;   iscc /DArch=x86 installers\windows\aether-forge.iss
; ==============================================================================

#ifndef Arch
  #define Arch "x64"
#endif

#define MyAppName "Aether Forge"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "Slimani Salim"
#define MyAppExeName "bin\aether-forge.cmd"

[Setup]
AppId={{8F9B3C42-1F4A-4B08-A9C7-2201AETHER01}
AppName={#MyAppName} ({#Arch})
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\Aether Forge
DefaultGroupName=Aether Forge
AllowNoIcons=yes
OutputDir=..\..\dist-windows
OutputBaseFilename=AetherForge-Desktop-Setup-{#MyAppVersion}-win-{#Arch}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequiredOverridesAllowed=dialog
ChangesAssociations=yes
#if Arch == "x64"
ArchitecturesInstallIn64BitMode=x64compatible
ArchitecturesAllowed=x64compatible
#else
ArchitecturesAllowed=x86 x64compatible
#endif

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "addpath"; Description: "Add AETHER FORGE CLI and MCP launcher to PATH"; GroupDescription: "Developer Integration"

[Files]
Source: "..\..\dist-windows\aether-forge-win-{#Arch}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Aether Forge"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{group}\Aether Forge MCP (Stdio)"; Filename: "{app}\bin\aether-forge-mcp.cmd"; WorkingDir: "{app}"
Name: "{group}\{cm:UninstallProgram,{#MyAppName}}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Aether Forge"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Registry]
Root: HKCR; Subkey: ".aether"; ValueType: string; ValueName: ""; ValueData: "AetherForgeProject"; Flags: uninsdeletevalue
Root: HKCR; Subkey: "AetherForgeProject"; ValueType: string; ValueName: ""; ValueData: "AETHER FORGE Project"; Flags: uninsdeletekey
Root: HKCR; Subkey: "AetherForgeProject\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#MyAppExeName}"" ""%1"""
Root: HKCU; Subkey: "Environment"; ValueType: expandsz; ValueName: "Path"; ValueData: "{olddata};{app}\bin"; Tasks: addpath

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent
