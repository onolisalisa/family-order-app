# pulse-update.ps1 — Auto-update Pulse plugins (Windows)

$pulseDir = Join-Path $env:USERPROFILE ".pulse"
$configFile = Join-Path $pulseDir "config"
$versionFile = Join-Path $pulseDir "VERSION"

# Load API URL
$apiUrl = "https://pulse.onewo.com"
if (Test-Path $configFile) {
    Get-Content $configFile | ForEach-Object {
        if ($_ -match "^PULSE_API_URL=(.+)$") { $apiUrl = $Matches[1] }
    }
}

# Current version
$localVer = if (Test-Path $versionFile) { (Get-Content $versionFile -Raw).Trim() } else { "0.0.0" }

# Check remote version
try {
    $resp = Invoke-RestMethod -Uri "$apiUrl/api/plugins/version" -TimeoutSec 5 -ErrorAction Stop
    $remoteVer = $resp.version
} catch {
    exit 0
}

if ($localVer -eq $remoteVer -or -not $remoteVer) { exit 0 }

Write-Host "[pulse-update] Updating $localVer -> $remoteVer"

# Download
$tmpDir = Join-Path $env:TEMP "pulse-update-$(Get-Random)"
New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

try {
    $archivePath = Join-Path $tmpDir "plugins.tar.gz"
    Invoke-WebRequest -Uri "$apiUrl/api/plugins/download" -OutFile $archivePath -TimeoutSec 60

    # Extract (use tar which is available on Windows 10+)
    Push-Location $tmpDir
    tar -xzf plugins.tar.gz 2>$null
    Pop-Location

    $pluginsDir = Join-Path $tmpDir "plugins"
    if (-not (Test-Path $pluginsDir)) {
        Write-Host "[pulse-update] Invalid archive" -ForegroundColor Red
        exit 1
    }

    # Copy updated files
    $filesToCopy = @(
        @{ Src = "claude-code\pulse-scan.py"; Dst = "pulse-scan.py" }
        @{ Src = "pulse-sync.py"; Dst = "pulse-sync.py" }
        @{ Src = "pulse-update.ps1"; Dst = "pulse-update.ps1" }
        @{ Src = "claude-code\pulse-hook.ps1"; Dst = "pulse-hook.ps1" }
        @{ Src = "VERSION"; Dst = "VERSION" }
    )

    foreach ($f in $filesToCopy) {
        $src = Join-Path $pluginsDir $f.Src
        $dst = Join-Path $pulseDir $f.Dst
        if (Test-Path $src) { Copy-Item $src $dst -Force }
    }

    # Update wrappers if they exist
    $codexWrapper = Join-Path $pulseDir "pulse-codex.ps1"
    if (Test-Path $codexWrapper) {
        $src = Join-Path $pluginsDir "codex\pulse-wrapper.ps1"
        if (Test-Path $src) { Copy-Item $src $codexWrapper -Force }
    }

    Write-Host "[pulse-update] Updated to $remoteVer"
} finally {
    Remove-Item $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
}
