# pulse-wrapper.ps1 — Codex CLI wrapper (Windows)

$pulseDir = Join-Path $env:USERPROFILE ".pulse"
$bufferFile = Join-Path $pulseDir "buffer.jsonl"

# Find real codex
$realCodex = Get-Command "codex" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $realCodex) {
    Write-Error "codex not found"
    exit 1
}

$sessionId = [guid]::NewGuid().ToString()
$startEpoch = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()

# Run codex
& $realCodex @args
$exitCode = $LASTEXITCODE

$endEpoch = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$duration = $endEpoch - $startEpoch

# Only log sessions > 5 seconds
if ($duration -ge 5) {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    $event = @{
        ts = $ts; tool = "codex"; type = "session_end"
        sid = $sessionId; duration = $duration
        it = 0; ot = 0; new_session = $true
    } | ConvertTo-Json -Compress
    Add-Content -Path $bufferFile -Value $event -ErrorAction SilentlyContinue
}

exit $exitCode
