# cliprecords-skill

A Claude Code slash command skill that syncs your clipboard (and files) across
devices using GitHub Issues as a date-based board. One issue per day holds all
clipboard records as comments.

```
[PC A] ──/clipr push (comment)──▶ [GitHub Issue: 2026-03-16] ◀──/clipr pull (latest comment)── [PC B]
```

---

## How It Works

### One issue per day = the board

Each day, a single GitHub Issue is created with the title `[ClipRecords] YYYY-MM-DD`
and the label `cliprecords-daily`. This issue stays open and acts as the
clipboard board for that day.

### Each push = a new comment

When you run `/clipr push`, the current clipboard content is added as a new
comment on today's issue. The comment includes a small metadata block:

```
<!--cliprecord-meta
device: mac-studio
content_type: text
content_size: 42
mime_type: text/plain
timestamp: 2026-03-16T14:30:00Z
-->
Hello World from my clipboard
```

Multiple pushes on the same day append additional comments to the same issue,
building a full history of clipboard activity for that day.

### Pull gets the latest comment

When you run `/clipr pull`, the skill finds today's issue and reads the most
recent comment. Text content is written to your clipboard. File content is
decoded and saved to disk (see File Transfer section).

---

## Prerequisites

1. **gh CLI** installed and authenticated:
   ```bash
   # Install (macOS)
   brew install gh

   # Install (Linux)
   # See https://cli.github.com/manual/installation

   # Authenticate
   gh auth login
   ```

2. **Clipboard tool** (one of):
   - macOS: `pbpaste` / `pbcopy` — built in, no installation needed
   - Linux X11: `xclip` (`sudo apt install xclip` or `sudo dnf install xclip`)
   - Linux X11 alt: `xsel` (`sudo apt install xsel`)
   - Linux Wayland: `wl-paste` / `wl-copy` (`sudo apt install wl-clipboard`)

3. **GitHub repository** to store clipboard boards:
   ```bash
   gh repo create your-username/ClipRecords --public
   ```

---

## Installation

### Global install (available in all Claude Code sessions)

```bash
git clone https://github.com/juitem/ClipRecords.git
cd ClipRecords/cliprecords-skill

./install.sh
# Installs to ~/.claude/commands/clipr.md
```

### Project-level install (available only in current project)

```bash
./install.sh .claude/commands
# Installs to .claude/commands/clipr.md in current directory
```

### Manual install

```bash
mkdir -p ~/.claude/commands
cp cliprecords-skill/clipr.md ~/.claude/commands/clipr.md
```

---

## Configuration

### Option A: Environment variables (recommended)

Add to `~/.zshrc` or `~/.bashrc`:

```bash
export CLIPRECORDS_REPO_URL=https://github.com/your-username/ClipRecords
export CLIPRECORDS_DEVICE=$(hostname)               # optional, defaults to hostname
export CLIPRECORDS_SAVE_PATH=~/Downloads/cliprecords  # optional, saves pulled content to disk
```

Reload your shell:
```bash
source ~/.zshrc
```

### Option B: Config file

Create `~/.cliprecords/config.json`:

```json
{
  "repoUrl": "https://github.com/your-username/ClipRecords",
  "device": "mac-studio",
  "savePath": "~/Downloads/cliprecords",
  "maxFileSize": 48000
}
```

#### Config fields

| Field | Type | Description |
|---|---|---|
| `repoUrl` | string | Full GitHub repository URL. `owner` and `repo` are parsed automatically. |
| `device` | string | Device identifier shown in records. Defaults to `$(hostname)`. |
| `savePath` | string | Directory for saving pulled content to disk. Optional. |
| `maxFileSize` | number | Maximum file size in bytes for push `--file`. Default: `48000`. |

- `savePath` is used for both text and file pulls:
  - Text: saved as `{savePath}/YYYY-MM-DD_HH-MM-SS_{device}.txt`
  - File: saved as `{savePath}/{original-filename}`
- `maxFileSize` reflects the GitHub comment character limit (~65 536 chars); base64 overhead makes ~48 000 bytes the safe limit for raw file data.

### Configuration priority

Settings are resolved in this order (first match wins):

1. Command-line flags (e.g., `/clipr push --device my-mac`)
2. Environment variables (`CLIPRECORDS_REPO_URL`, `CLIPRECORDS_DEVICE`, `CLIPRECORDS_SAVE_PATH`)
3. `~/.cliprecords/config.json`
4. Defaults (`device: $(hostname)`, `maxFileSize: 48000`)

`owner` and `repo` are always derived from `repoUrl`:
```bash
OWNER=$(echo "$REPO_URL" | sed 's|https://github.com/||' | cut -d'/' -f1)
REPO=$(echo "$REPO_URL" | sed 's|https://github.com/||' | cut -d'/' -f2 | sed 's|\.git$||')
```

---

## Usage

Open Claude Code and use the `/clipr` slash command:

### Push clipboard to today's board

```
/clipr push
```

Reads your current clipboard content and adds it as a new comment on today's
daily issue. If no issue exists for today yet, one is created automatically.

### Push a file to today's board

```
/clipr push --file ./document.pdf
```

Base64-encodes the specified file and pushes it as a comment. See the
File Transfer section for details and size limits.

### Pull latest clipboard from today's board

```
/clipr pull
```

Finds today's daily issue and handles the most recent comment:
- **Text** records are written to your clipboard (and optionally saved to `savePath`).
- **File** records are decoded and saved to `savePath` (or the current directory if not set); the saved file path is copied to your clipboard.

### List today's clipboard records

```
/clipr list
```

Displays a table of all comments on today's issue including the content type:

```
#  | Device      | Time                | Type | Preview
---|-------------|---------------------|------|------------------------------------------------------------
1  | mac-studio  | 2026-03-16 14:30:00 | text | Hello World from my clipboard
2  | macbook     | 2026-03-16 12:00:00 | file | [file: report.pdf]
3  | linux-box   | 2026-03-16 09:15:00 | text | SELECT * FROM users WHERE active = true
```

### List records for a specific date

```
/clipr list --date 2026-03-15
```

---

## File Transfer

You can push any binary or text file (up to ~48 KB) through the same GitHub
Issue comment channel used for clipboard text.

### Pushing a file

```
/clipr push --file ./document.pdf
/clipr push --file ~/Pictures/screenshot.png
/clipr push --file ./data.json
```

The file is base64-encoded and stored in the comment body. Supported MIME types
are inferred automatically from the file extension (pdf, png, jpg/jpeg, gif,
txt, md, json, zip, and a generic fallback for everything else).

### File size limit

GitHub comment bodies are capped at 65 536 characters. Because base64 encoding
increases size by ~33 %, the effective limit for raw file data is approximately
**48 000 bytes** (~48 KB). Files larger than `maxFileSize` are rejected with an
error; compress or split them before pushing.

### Pulling a file

When you run `/clipr pull` and the latest record is a file:

1. The base64 content is decoded back to the original binary.
2. The file is saved to `savePath` (from env or config), or the current
   directory if `savePath` is not set.
3. The full saved path is copied to your clipboard.

Example output:
```
Saved file: ~/Downloads/cliprecords/document.pdf
From:       mac-studio @ 2026-03-16T14:30:00Z
Issue #42:  [ClipRecords] 2026-03-16
File path copied to clipboard.
```

### Comment format for files

```
<!--cliprecord-meta
device: mac-studio
content_type: file
filename: document.pdf
content_size: 12345
mime_type: application/pdf
timestamp: 2026-03-16T14:30:00Z
-->
{base64 encoded content}
```

---

## GitHub Label

The skill uses a single label to identify daily boards. The installer creates it
automatically. To create it manually:

```bash
gh label create cliprecords-daily \
  --repo OWNER/ClipRecords \
  --color 0075ca \
  --description "Daily clipboard board"
```

| Label | Color | Description |
|---|---|---|
| `cliprecords-daily` | Blue | Applied to every daily clipboard board issue |

---

## Issue & Comment Format

### Issue

| Field | Value |
|---|---|
| Title | `[ClipRecords] YYYY-MM-DD` |
| Label | `cliprecords-daily` |
| State | `open` (kept open all day) |
| Body | `Daily clipboard board for YYYY-MM-DD` |

One issue is created per day and reused for all pushes on that day.

### Comment (text)

```
<!--cliprecord-meta
device: mac-studio
content_type: text
content_size: 42
mime_type: text/plain
timestamp: 2026-03-16T14:30:00Z
-->
{clipboard content}
```

### Comment (file)

```
<!--cliprecord-meta
device: mac-studio
content_type: file
filename: report.pdf
content_size: 12345
mime_type: application/pdf
timestamp: 2026-03-16T14:30:00Z
-->
{base64 encoded content}
```

---

## Troubleshooting

### "CLIPRECORDS_REPO_URL is not set"

Set the environment variable:
```bash
export CLIPRECORDS_REPO_URL=https://github.com/your-username/ClipRecords
```
Add it to `~/.zshrc` or `~/.bashrc` to persist across sessions.

### "gh CLI is not authenticated"

Run:
```bash
gh auth login
```
Follow the prompts to authenticate with GitHub.

### "gh CLI is required"

Install the GitHub CLI from https://cli.github.com, then run `gh auth login`.

### "No clipboard tool found" (Linux)

Install one of the following:
```bash
# For X11:
sudo apt install xclip

# For Wayland:
sudo apt install wl-clipboard
```

### "Clipboard is empty. Nothing to push."

Copy something to your clipboard before running `/clipr push`.

### "File too large"

The file exceeds `maxFileSize` (default 48 000 bytes). Compress it first or
increase `maxFileSize` in `~/.cliprecords/config.json` (not recommended beyond
the GitHub limit).

### "No clipboard board for today"

No daily issue exists for today yet. Run `/clipr push` from any device to create
today's board and add the first record.

### "No records today"

Today's issue exists but has no comments. Run `/clipr push` from any device.

### Label not found / issue creation fails with label error

Create the label manually (see GitHub Label section above) or re-run `install.sh`.

---

## File Structure

```
cliprecords-skill/
├── clipr.md      # Main skill file — install this to ~/.claude/commands/
├── install.sh    # Installer script
├── README.md     # This file
├── SPEC.md       # Detailed specification
└── CLAUDE.md     # Agent development guide
```
