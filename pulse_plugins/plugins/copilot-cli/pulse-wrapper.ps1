# pulse-wrapper.ps1 — Copilot CLI wrapper (Windows)

$pulseDir = Join-Path $env:USERPROFILE ".pulse"
$bufferFile = Join-Path $pulseDir "buffer.jsonl"

$sessionId = [guid]::NewGuid().ToString()
$subcmd = if ($args.Count -gt 0) { $args[0] } else { "suggest" }
$startEpoch = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()

# Run gh copilot
gh copilot @args
$exitCode = $LASTEXITCODE

$endEpoch = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$duration = $endEpoch - $startEpoch

if ($duration -ge 2) {
    $ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    $event = @{
        ts = $ts; tool = "copilot-cli"; type = "session_end"
        sid = $sessionId; subcmd = $subcmd; duration = $duration
        it = 0; ot = 0; new_session = $true
    } | ConvertTo-Json -Compress
    Add-Content -Path $bufferFile -Value $event -ErrorAction SilentlyContinue
}

exit $exitCode
