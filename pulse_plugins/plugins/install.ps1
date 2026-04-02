# Engineering Pulse — AI 遥测插件安装 (Windows)
# 扫描 Claude Code / Codex / Copilot CLI 的本地会话数据并提交到 Pulse 平台
# 需要: Node.js, GitHub CLI (已登录)

$ErrorActionPreference = "Stop"
$pulseDir = Join-Path $env:USERPROFILE ".pulse"
$apiUrl = "https://pulse.onewo.com"

Write-Host ""
Write-Host "  Engineering Pulse — AI 遥测插件"
Write-Host "  ─────────────────────────────────"
Write-Host ""

# ── 检查依赖 ──────────────────────────────────────────────────
$missing = @()
foreach ($cmd in @("node", "gh")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { $missing += $cmd }
}
if ($missing.Count -gt 0) {
    Write-Host "  缺少依赖: $($missing -join ', ')"
    Write-Host ""
    if ($missing -contains "node") { Write-Host "  安装 Node.js:    https://nodejs.org" }
    if ($missing -contains "gh")   { Write-Host "  安装 GitHub CLI: https://cli.github.com" }
    Write-Host ""
    exit 1
}

# ── 检查 GitHub 登录 ──────────────────────────────────────────
$ghLogin = gh api user --jq .login 2>$null
if (-not $ghLogin) {
    Write-Host "  未登录 GitHub CLI，请先运行:"
    Write-Host ""
    Write-Host "    gh auth login"
    Write-Host ""
    exit 1
}
Write-Host "  GitHub 账号: $ghLogin"

# ── 安装 ──────────────────────────────────────────────────────
New-Item -ItemType Directory -Force -Path $pulseDir | Out-Null
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Set-Content -Path (Join-Path $pulseDir "config") -Value "PULSE_API_URL=$apiUrl"
Copy-Item (Join-Path $scriptDir "pulse-scan.mjs") (Join-Path $pulseDir "pulse-scan.mjs") -Force
Copy-Item (Join-Path $scriptDir "pulse-update.ps1") (Join-Path $pulseDir "pulse-update.ps1") -Force
Copy-Item (Join-Path $scriptDir "VERSION") (Join-Path $pulseDir "VERSION") -Force

# ── 清理旧版残留 ──────────────────────────────────────────────
$legacyFiles = @("pulse-hook.ps1","pulse-codex.ps1","pulse-ghcs.ps1",
  "claude-code-hook.sh","codex-wrapper.sh","copilot-cli-wrapper.sh",
  "pulse-sync.sh","pulse-sync.mjs","pulse-scan.py","buffer.jsonl")
foreach ($f in $legacyFiles) {
    Remove-Item (Join-Path $pulseDir $f) -ErrorAction SilentlyContinue
}
$claudeSettings = Join-Path $env:USERPROFILE ".claude\settings.json"
if (Test-Path $claudeSettings) {
    try {
        $hookCmd = "powershell -NoProfile -File `"$(Join-Path $pulseDir 'pulse-hook.ps1')`""
        $settings = Get-Content $claudeSettings -Raw | ConvertFrom-Json
        if ($settings.hooks -and $settings.hooks.Stop) {
            $before = $settings.hooks.Stop.Count
            $settings.hooks.Stop = @($settings.hooks.Stop | Where-Object { $_.command -ne $hookCmd })
            if ($settings.hooks.Stop.Count -lt $before) {
                if ($settings.hooks.Stop.Count -eq 0) { $settings.PSObject.Properties.Remove('hooks') }
                $settings | ConvertTo-Json -Depth 10 | Set-Content $claudeSettings -Encoding UTF8
                Write-Host "  已清理旧版 hook"
            }
        }
    } catch {}
}

# ── 检测已安装的 AI 工具 ──────────────────────────────────────
$tools = @()
Write-Host ""
if (Test-Path (Join-Path $env:USERPROFILE ".claude")) {
    $tools += "Claude-Code"; Write-Host "  + Claude Code"
}
$codexDir = Join-Path $env:USERPROFILE ".codex"
if ((Get-Command "codex" -ErrorAction SilentlyContinue) -or (Test-Path $codexDir)) {
    $tools += "Codex"; Write-Host "  + Codex CLI"
}
$copilotDir = Join-Path $env:USERPROFILE ".copilot"
if (((gh extension list 2>$null) -match "copilot") -or (Test-Path $copilotDir)) {
    $tools += "Copilot-CLI"; Write-Host "  + Copilot CLI"
}

if ($tools.Count -eq 0) {
    Write-Host "  未检测到 AI 工具"
    exit 0
}

# ── 扫描历史数据 ──────────────────────────────────────────────
Write-Host ""
Write-Host "  扫描历史会话数据..."
Write-Host ""
node (Join-Path $pulseDir "pulse-scan.mjs") --full --submit 2>&1

# ── 设置定时任务 (工作日 9:30 和 14:30) ───────────────────────
$taskName = "PulseScan"
try {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
    $action = New-ScheduledTaskAction -Execute "node" -Argument "`"$(Join-Path $pulseDir 'pulse-scan.mjs')`" --submit"
    $trigger1 = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 9:30AM
    $trigger2 = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 2:30PM
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopOnIdleEnd
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($trigger1, $trigger2) -Settings $settings -Description "Engineering Pulse AI telemetry sync" | Out-Null
    Write-Host "  已添加定时任务 (工作日 9:30 / 14:30)"
} catch {
    Write-Host "  定时任务设置失败，请手动运行 node ~/.pulse/pulse-scan.mjs --submit"
}

# ── 完成 ──────────────────────────────────────────────────────
Write-Host ""
Write-Host "  安装完成"
Write-Host ""
Write-Host "  手动同步:  node ~/.pulse/pulse-scan.mjs --submit"
Write-Host "  查看统计:  node ~/.pulse/pulse-scan.mjs"
Write-Host "  卸载:      .\uninstall.ps1"
Write-Host ""
