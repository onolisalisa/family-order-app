# Engineering Pulse — 卸载遥测插件 (Windows)

$pulseDir = Join-Path $env:USERPROFILE ".pulse"

Write-Host ""
Write-Host "  卸载 Engineering Pulse 遥测插件..."
Write-Host ""

# 移除 Claude Code hook
$claudeSettings = Join-Path $env:USERPROFILE ".claude\settings.json"
if (Test-Path $claudeSettings) {
    try {
        $hookCmd = "powershell -NoProfile -File `"$(Join-Path $pulseDir 'pulse-hook.ps1')`""
        $settings = Get-Content $claudeSettings -Raw | ConvertFrom-Json
        if ($settings.hooks -and $settings.hooks.Stop) {
            $settings.hooks.Stop = @($settings.hooks.Stop | Where-Object { $_.command -ne $hookCmd })
            if ($settings.hooks.Stop.Count -eq 0) { $settings.PSObject.Properties.Remove('hooks') }
            $settings | ConvertTo-Json -Depth 10 | Set-Content $claudeSettings -Encoding UTF8
            Write-Host "  + 已移除 Claude Code hook"
        }
    } catch {}
}

# 移除定时任务
try {
    Unregister-ScheduledTask -TaskName "PulseScan" -Confirm:$false -ErrorAction Stop
    Write-Host "  + 已移除定时任务"
} catch {}

# 删除文件
Remove-Item $pulseDir -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "  + 已删除 $pulseDir"

Write-Host ""
Write-Host "  卸载完成"
Write-Host ""
