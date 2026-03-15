#!/bin/bash
set -e

# ---------------------------------------------------------------------------
# install.sh — ClipRecords Skill Installer
#
# Usage:
#   ./install.sh                  # Install to ~/.claude/commands/ (global)
#   ./install.sh .claude/commands # Install to project-level commands dir
# ---------------------------------------------------------------------------

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="${1:-$HOME/.claude/commands}"

echo "ClipRecords Skill Installer"
echo "==========================="
echo ""

# ---------------------------------------------------------------------------
# Step 1: Install clipr.md
# ---------------------------------------------------------------------------

echo "Installing clipr.md to: $INSTALL_DIR"
mkdir -p "$INSTALL_DIR"

if cp "$SCRIPT_DIR/clipr.md" "$INSTALL_DIR/clipr.md"; then
  echo "  [OK] clipr.md installed at $INSTALL_DIR/clipr.md"
else
  echo "  [ERROR] Failed to copy clipr.md to $INSTALL_DIR"
  exit 1
fi

echo ""

# ---------------------------------------------------------------------------
# Step 2: Resolve repository URL (env var, config file, or prompt)
# ---------------------------------------------------------------------------

REPO_URL="${CLIPRECORDS_REPO_URL:-}"

if [ -z "$REPO_URL" ]; then
  # Try reading from config file
  CONFIG_FILE="$HOME/.cliprecords/config.json"
  if [ -f "$CONFIG_FILE" ]; then
    REPO_URL=$(python3 -c "import json; d=json.load(open('$CONFIG_FILE')); print(d.get('repoUrl',''))" 2>/dev/null || true)
  fi
fi

if [ -z "$REPO_URL" ]; then
  # Prompt user
  echo "No CLIPRECORDS_REPO_URL found in environment or config file."
  printf "Enter your GitHub repository URL (e.g. https://github.com/your-username/ClipRecords): "
  read -r REPO_URL
fi

# Parse owner and repo from the URL
OWNER=$(echo "$REPO_URL" | sed 's|https://github.com/||' | cut -d'/' -f1)
REPO_NAME=$(echo "$REPO_URL" | sed 's|https://github.com/||' | cut -d'/' -f2 | sed 's|\.git$||')

echo ""

# ---------------------------------------------------------------------------
# Step 3: Create GitHub label
# ---------------------------------------------------------------------------

if ! command -v gh &>/dev/null; then
  echo "  [SKIP] gh CLI not found — skipping label creation."
  echo "         Install gh CLI: https://cli.github.com"
else
  if [ -z "$OWNER" ] || [ -z "$REPO_NAME" ]; then
    echo "  [SKIP] Cannot determine GitHub owner/repo for label creation."
    echo "         Set CLIPRECORDS_REPO_URL and re-run, or create the label manually:"
    echo "           gh label create cliprecords-daily --repo OWNER/REPO --color 0075ca --description 'Daily clipboard board'"
  else
    FULL_REPO="${OWNER}/${REPO_NAME}"
    echo "Creating GitHub label on $FULL_REPO ..."

    gh label create cliprecords-daily \
      --repo "$FULL_REPO" \
      --color 0075ca \
      --description "Daily clipboard board" \
      2>/dev/null && echo "  [OK] Label 'cliprecords-daily' created" \
               || echo "  [--] Label 'cliprecords-daily' already exists (skipped)"

    echo "  Labels done."
  fi
fi

echo ""

# ---------------------------------------------------------------------------
# Step 4: Print environment variable setup instructions
# ---------------------------------------------------------------------------

echo "Setup Instructions"
echo "------------------"
echo ""
echo "Add the following to your ~/.zshrc or ~/.bashrc:"
echo ""
echo "  export CLIPRECORDS_REPO_URL=https://github.com/your-username/ClipRecords"
echo "  export CLIPRECORDS_DEVICE=\$(hostname)              # optional, defaults to hostname"
echo "  export CLIPRECORDS_SAVE_PATH=~/Downloads/cliprecords  # optional, saves pulled content to disk"
echo ""
echo "Then reload your shell:"
echo "  source ~/.zshrc    # or source ~/.bashrc"
echo ""
echo "Or create a config file at ~/.cliprecords/config.json:"
echo ""
cat <<'JSON'
  {
    "repoUrl": "https://github.com/your-username/ClipRecords",
    "device": "my-device-name",
    "savePath": "~/Downloads/cliprecords",
    "maxFileSize": 48000
  }
JSON
echo ""
echo "Make sure the repository exists on GitHub:"
echo "  gh repo create your-username/ClipRecords --public"
echo ""
echo "==========================="
echo "Installation complete!"
echo ""
echo "Usage in Claude Code:"
echo "  /clipr push                         # Push clipboard to today's board"
echo "  /clipr push --file ./document.pdf   # Push a file to today's board"
echo "  /clipr pull                         # Pull latest clipboard from today's board"
echo "  /clipr list                         # List today's clipboard records"
echo "  /clipr list --date 2026-03-15       # List records for a specific date"
echo ""
