#!/usr/bin/env bash
# Engineering Pulse — 卸载遥测插件

set -euo pipefail
PULSE_DIR="$HOME/.pulse"

echo ""
echo "  卸载 Engineering Pulse 遥测插件..."
echo ""

# 移除 Claude Code hook (如果有)
CLAUDE_SETTINGS="$HOME/.claude/settings.json"
if [[ -f "$CLAUDE_SETTINGS" ]] && command -v jq >/dev/null 2>&1; then
  HOOK_CMD="$PULSE_DIR/claude-code-hook.sh"
  if jq -e ".hooks.Stop[]? | select(.command == \"$HOOK_CMD\")" "$CLAUDE_SETTINGS" >/dev/null 2>&1; then
    UPDATED=$(jq --arg cmd "$HOOK_CMD" '
      if .hooks?.Stop then
        .hooks.Stop = [.hooks.Stop[] | select(.command != $cmd)] |
        if (.hooks.Stop | length) == 0 then del(.hooks.Stop) else . end |
        if (.hooks | keys | length) == 0 then del(.hooks) else . end
      else . end
    ' "$CLAUDE_SETTINGS")
    echo "$UPDATED" | jq . > "$CLAUDE_SETTINGS"
    echo "  ✓ 已移除 Claude Code hook"
  fi
fi

# 移除定时任务
if command -v crontab >/dev/null 2>&1; then
  EXISTING=$(crontab -l 2>/dev/null || true)
  if echo "$EXISTING" | grep -q "pulse-scan"; then
    echo "$EXISTING" | grep -v "pulse-scan" | crontab -
    echo "  ✓ 已移除定时任务"
  fi
fi

# 删除文件
rm -rf "$PULSE_DIR"
echo "  ✓ 已删除 $PULSE_DIR"

echo ""
echo "  卸载完成"
echo ""
