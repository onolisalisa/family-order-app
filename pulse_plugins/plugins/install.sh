#!/usr/bin/env bash
# Engineering Pulse — AI 遥测插件安装
# 扫描 Claude Code / Codex / Copilot CLI 的本地会话数据并提交到 Pulse 平台
# 需要: Node.js, GitHub CLI (已登录)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PULSE_DIR="$HOME/.pulse"
PULSE_API_URL="https://pulse.onewo.com"

echo ""
echo "  Engineering Pulse — AI 遥测插件"
echo "  ─────────────────────────────────"
echo ""

# ── 检查依赖 ──────────────────────────────────────────────────────
MISSING=""
for cmd in node gh; do
  command -v "$cmd" >/dev/null 2>&1 || MISSING="$MISSING $cmd"
done
if [[ -n "$MISSING" ]]; then
  echo "  缺少依赖:$MISSING"
  echo ""
  [[ "$MISSING" == *"node"* ]] && echo "  安装 Node.js:  https://nodejs.org"
  [[ "$MISSING" == *"gh"* ]]   && echo "  安装 GitHub CLI: https://cli.github.com"
  echo ""
  exit 1
fi

# ── 检查 GitHub 登录 ──────────────────────────────────────────────
GH_LOGIN=$(gh api user --jq .login 2>/dev/null) || true
if [[ -z "$GH_LOGIN" ]]; then
  echo "  未登录 GitHub CLI，请先运行:"
  echo ""
  echo "    gh auth login"
  echo ""
  exit 1
fi
echo "  GitHub 账号: $GH_LOGIN"

# ── 安装 ──────────────────────────────────────────────────────────
mkdir -p "$PULSE_DIR"

# 写入配置（不询问 URL，使用默认值）
cat > "$PULSE_DIR/config" << EOF
PULSE_API_URL=$PULSE_API_URL
EOF
chmod 600 "$PULSE_DIR/config"

# 复制扫描工具
cp "$SCRIPT_DIR/pulse-scan.mjs" "$PULSE_DIR/pulse-scan.mjs"
cp "$SCRIPT_DIR/pulse-update.sh" "$PULSE_DIR/pulse-update.sh"
cp "$SCRIPT_DIR/VERSION" "$PULSE_DIR/VERSION"
chmod +x "$PULSE_DIR"/*.sh "$PULSE_DIR"/*.mjs 2>/dev/null

# ── 清理旧版残留 ──────────────────────────────────────────────────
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
    echo "  已清理旧版 hook"
  fi
fi
rm -f "$PULSE_DIR/claude-code-hook.sh" "$PULSE_DIR/codex-wrapper.sh" \
      "$PULSE_DIR/copilot-cli-wrapper.sh" "$PULSE_DIR/pulse-hook.ps1" \
      "$PULSE_DIR/pulse-sync.sh" "$PULSE_DIR/pulse-sync.mjs" \
      "$PULSE_DIR/pulse-scan.py" "$PULSE_DIR/buffer.jsonl" 2>/dev/null
rm -f "$HOME/.local/bin/pulse-codex" "$HOME/.local/bin/pulse-ghcs" \
      "$HOME/.local/bin/pulse-sync" "$HOME/.local/bin/pulse-scan" 2>/dev/null

# ── 检测已安装的 AI 工具 ──────────────────────────────────────────
TOOLS=""
echo ""
[[ -d "$HOME/.claude" ]]  && { TOOLS="$TOOLS claude-code"; echo "  ✓ Claude Code"; }
(command -v codex >/dev/null 2>&1 || [[ -d "$HOME/.codex" ]]) && { TOOLS="$TOOLS codex"; echo "  ✓ Codex CLI"; }
(gh extension list 2>/dev/null | grep -q copilot || [[ -d "$HOME/.copilot" ]]) && { TOOLS="$TOOLS copilot-cli"; echo "  ✓ Copilot CLI"; }

if [[ -z "$TOOLS" ]]; then
  echo "  未检测到 AI 工具 (Claude Code / Codex / Copilot CLI)"
  echo "  安装任一工具后重新运行此脚本"
  exit 0
fi

# ── 扫描历史数据 ──────────────────────────────────────────────────
echo ""
echo "  扫描历史会话数据..."
echo ""
node "$PULSE_DIR/pulse-scan.mjs" --full --submit 2>&1 || {
  echo ""
  echo "  提交失败，稍后手动运行:"
  echo "  node ~/.pulse/pulse-scan.mjs --full --submit"
}

# ── 设置定时任务 (上班时间: 9:30 和 14:30) ────────────────────────
CRON_CMD="node $PULSE_DIR/pulse-scan.mjs --submit >/dev/null 2>&1"
if command -v crontab >/dev/null 2>&1; then
  EXISTING_CRON=$(crontab -l 2>/dev/null || true)
  if echo "$EXISTING_CRON" | grep -q "pulse-scan"; then
    # 已有定时任务，更新为新时间
    NEW_CRON=$(echo "$EXISTING_CRON" | grep -v "pulse-scan")
    echo "$NEW_CRON" | { cat; echo "30 9 * * 1-5 $CRON_CMD"; echo "30 14 * * 1-5 $CRON_CMD"; } | crontab -
    echo "  已更新定时任务"
  else
    # 新增定时任务
    { echo "$EXISTING_CRON"; echo "30 9 * * 1-5 $CRON_CMD"; echo "30 14 * * 1-5 $CRON_CMD"; } | crontab -
    echo "  已添加定时任务 (工作日 9:30 / 14:30)"
  fi
fi

# ── 完成 ──────────────────────────────────────────────────────────
echo ""
echo "  ✅ 安装完成"
echo ""
echo "  手动同步:  node ~/.pulse/pulse-scan.mjs --submit"
echo "  查看统计:  node ~/.pulse/pulse-scan.mjs"
echo "  卸载:      ./uninstall.sh"
echo ""
