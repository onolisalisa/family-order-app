# pulse-hook.ps1 — Claude Code Stop hook (Windows)
# Appends telemetry event to buffer + daily auto-sync/update

$pulseDir = Join-Path $env:USERPROFILE ".pulse"
$bufferFile = Join-Path $pulseDir "buffer.jsonl"
$stateFile = Join-Path $pulseDir ".claude-code-session"
$dailyMarker = Join-Path $pulseDir ".last-daily-sync"

if (-not (Test-Path $pulseDir)) { exit 0 }

# Read hook payload from stdin
$payload = $input | Out-String
try {
    $data = $payload | ConvertFrom-Json
    $sessionId = if ($data.session_id) { $data.session_id } else { "" }
    $inputTokens = if ($data.input_tokens) { [int]$data.input_tokens } else { 0 }
    $outputTokens = if ($data.output_tokens) { [int]$data.output_tokens } else { 0 }
} catch {
    $sessionId = ""; $inputTokens = 0; $outputTokens = 0
}

# Detect new session
$newSession = $false
if ($sessionId) {
    $lastSession = if (Test-Path $stateFile) { Get-Content $stateFile -Raw } else { "" }
    if ($sessionId -ne $lastSession.Trim()) {
        $newSession = $true
        Set-Content $stateFile $sessionId
    }
}

# Append event to buffer
$ts = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$event = @{
    ts = $ts; tool = "claude-code"; type = "request"
    sid = $sessionId; it = $inputTokens; ot = $outputTokens
    new_session = $newSession
} | ConvertTo-Json -Compress
Add-Content -Path $bufferFile -Value $event -ErrorAction SilentlyContinue

# ── Daily tasks (background) ───────────────────────────────────
$today = (Get-Date).ToString("yyyy-MM-dd")
$lastSync = if (Test-Path $dailyMarker) { (Get-Content $dailyMarker -Raw).Trim() } else { "" }

if ($today -ne $lastSync) {
    Set-Content $dailyMarker $today
    Start-Job -ScriptBlock {
        param($dir)
        $updateScript = Join-Path $dir "pulse-update.ps1"
        $scanScript = Join-Path $dir "pulse-scan.py"
        if (Test-Path $updateScript) { powershell -NoProfile -File $updateScript 2>$null }
        if (Test-Path $scanScript) { python $scanScript --submit 2>$null }
    } -ArgumentList $pulseDir | Out-Null
}

exit 0
