$ErrorActionPreference = "Stop"

$launcherDir = $PSScriptRoot
$projectRoot = Split-Path -Parent $launcherDir
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path $csc)) {
    throw "No se encontró el compilador C# de .NET Framework en $csc"
}

# 1. Generate custom CV Tailor icon
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $launcherDir "generate-icon.ps1")

$iconPath = Join-Path $launcherDir "cv-tailor.ico"
$sourcePath = Join-Path $launcherDir "CVTailorLauncher.cs"
$outExe = Join-Path $projectRoot "CV Tailor.exe"

# 2. Compile native WinForms executable with embedded icon
& $csc `
    /nologo `
    /target:winexe `
    /optimize+ `
    /out:"$outExe" `
    /win32icon:"$iconPath" `
    /reference:System.dll `
    /reference:System.Drawing.dll `
    /reference:System.Windows.Forms.dll `
    "$sourcePath"

if ($LASTEXITCODE -ne 0) {
    throw "Error al compilar CV Tailor.exe (exit code $LASTEXITCODE)"
}

$info = Get-Item $outExe
Write-Output "Compilado exitosamente: $($info.FullName) ($($info.Length) bytes)"
