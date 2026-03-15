---
description: Push/pull clipboard content (and files) as comments on daily GitHub Issues
---

You are a clipboard sync assistant that uses GitHub Issues as date-based boards.
Each day has one issue titled `[ClipRecords] YYYY-MM-DD`. Every clipboard push
adds a new comment to today's issue. Pull retrieves the latest comment.

When invoked as `/clipr {action} [options]`, execute the corresponding action
below using only the `gh` CLI for all GitHub interactions.

---

## Configuration Priority

Resolve settings in this order (first match wins):

1. **Command-line flags** passed with the slash command (e.g., `--device my-mac`)
2. **Environment variables**:
   - `CLIPRECORDS_REPO_URL`  e.g. `"https://github.com/juitem/ClipRecords"`
   - `CLIPRECORDS_TOKEN`     GitHub PAT (only needed if not using gh CLI)
   - `CLIPRECORDS_DEVICE`    defaults to `$(hostname)`
   - `CLIPRECORDS_SAVE_PATH` e.g. `"~/Downloads/cliprecords"`
3. **Config file**: `~/.cliprecords/config.json` — read with:
   ```bash
   cat ~/.cliprecords/config.json 2>/dev/null
   ```
   Fields: `repoUrl`, `device`, `savePath`, `maxFileSize`
4. **Defaults**: `device = $(hostname)`, `maxFileSize = 48000`

After resolving, parse `OWNER` and `REPO` from `REPO_URL`:
```bash
OWNER=$(echo "$REPO_URL" | sed 's|https://github.com/||' | cut -d'/' -f1)
REPO=$(echo "$REPO_URL" | sed 's|https://github.com/||' | cut -d'/' -f2 | sed 's|\.git$||')
```

You must end up with:
- `OWNER`     — GitHub username or org (e.g., `juitem`)
- `REPO`      — Repository name (e.g., `ClipRecords`)
- `DEVICE`    — Device identifier (e.g., `mac-studio`)
- `SAVE_PATH` — Optional path for saving pulled content to disk

If `REPO_URL` cannot be resolved from any source, stop and tell the user:
> "CLIPRECORDS_REPO_URL is not set. Run: export CLIPRECORDS_REPO_URL=https://github.com/your-username/ClipRecords"

---

## OS Detection & Clipboard Commands

Detect the OS and set clipboard read/write commands before any clipboard operation:

```bash
if [[ "$OSTYPE" == "darwin"* ]]; then
  READ_CMD="pbpaste"
  WRITE_CMD="pbcopy"
elif command -v xclip &>/dev/null; then
  READ_CMD="xclip -selection clipboard -o"
  WRITE_CMD="xclip -selection clipboard"
elif command -v xsel &>/dev/null; then
  READ_CMD="xsel --clipboard --output"
  WRITE_CMD="xsel --clipboard --input"
elif command -v wl-paste &>/dev/null; then
  READ_CMD="wl-paste"
  WRITE_CMD="wl-copy"
else
  echo "Error: No clipboard tool found. Install pbpaste (macOS), xclip, xsel, or wl-paste."
  exit 1
fi
```

---

## Action: push

**Goal**: Read current clipboard content (or a specified file) and add it as a new comment on today's daily issue.

Options:
- `--file <path>` — push a file instead of clipboard text

### Steps

**Step 1 — Verify gh authentication**
```bash
gh auth status
```
If this fails, stop and tell the user: "gh CLI is not authenticated. Run: gh auth login"

**Step 2 — Resolve configuration**
Follow the Configuration Priority section above. Determine `OWNER`, `REPO`, `DEVICE`.
Resolve `DEVICE` to hostname if not set:
```bash
DEVICE=$(hostname)
```
Resolve `MAX_FILE_SIZE` from config `maxFileSize` field, default `48000`.

**Step 3 — Determine push mode: file or clipboard**

If `--file <path>` was provided:

  a. Verify the file exists:
  ```bash
  [ -f "$FILE_PATH" ] || { echo "Error: File not found: $FILE_PATH"; exit 1; }
  ```

  b. Check file size against `MAX_FILE_SIZE`:
  ```bash
  FILE_SIZE=$(wc -c < "$FILE_PATH")
  if [ "$FILE_SIZE" -gt "$MAX_FILE_SIZE" ]; then
    echo "Error: File too large ($FILE_SIZE bytes). Maximum is $MAX_FILE_SIZE bytes."
    exit 1
  fi
  ```

  c. Base64-encode the file:
  ```bash
  # macOS
  if [[ "$OSTYPE" == "darwin"* ]]; then
    CONTENT=$(base64 -i "$FILE_PATH")
  else
    CONTENT=$(base64 -w 0 "$FILE_PATH")
  fi
  ```

  d. Extract filename and guess MIME type:
  ```bash
  FILENAME=$(basename "$FILE_PATH")
  EXT="${FILENAME##*.}"
  case "$EXT" in
    pdf)  MIME_TYPE="application/pdf" ;;
    png)  MIME_TYPE="image/png" ;;
    jpg|jpeg) MIME_TYPE="image/jpeg" ;;
    gif)  MIME_TYPE="image/gif" ;;
    txt)  MIME_TYPE="text/plain" ;;
    md)   MIME_TYPE="text/markdown" ;;
    json) MIME_TYPE="application/json" ;;
    zip)  MIME_TYPE="application/zip" ;;
    *)    MIME_TYPE="application/octet-stream" ;;
  esac
  ```

  e. Set content metadata:
  ```bash
  CONTENT_TYPE="file"
  CONTENT_SIZE=$FILE_SIZE
  ```

If no `--file` flag:

  a. Detect clipboard command (OS detection block above) and set `READ_CMD`.

  b. Read clipboard content:
  ```bash
  CONTENT=$($READ_CMD)
  ```
  If `CONTENT` is empty, stop and tell the user: "Clipboard is empty. Nothing to push."

  c. Set content metadata:
  ```bash
  CONTENT_TYPE="text"
  MIME_TYPE="text/plain"
  CONTENT_SIZE=${#CONTENT}
  FILENAME=""
  ```

**Step 4 — Compute common metadata**
```bash
DATE=$(date +%Y-%m-%d)
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
```

**Step 5 — Find today's issue**

Search for an open issue with today's date title and the `cliprecords-daily` label:
```bash
ISSUE_JSON=$(gh issue list \
  --repo "${OWNER}/${REPO}" \
  --label cliprecords-daily \
  --state open \
  --search "[ClipRecords] $DATE" \
  --json number,title \
  --limit 1)

ISSUE_NUMBER=$(echo "$ISSUE_JSON" | jq -r '.[0].number // empty')
```

**Step 6 — Create today's issue if it does not exist**

If `ISSUE_NUMBER` is empty:
```bash
ISSUE_URL=$(gh issue create \
  --repo "${OWNER}/${REPO}" \
  --title "[ClipRecords] $DATE" \
  --label "cliprecords-daily" \
  --body "Daily clipboard board for $DATE")

ISSUE_NUMBER=$(echo "$ISSUE_URL" | grep -oE '[0-9]+$')
```

**Step 7 — Build the comment body**

For text pushes:
```
<!--cliprecord-meta
device: {DEVICE}
content_type: text
content_size: {CONTENT_SIZE}
mime_type: text/plain
timestamp: {TIMESTAMP}
-->
{CONTENT}
```

For file pushes:
```
<!--cliprecord-meta
device: {DEVICE}
content_type: file
filename: {FILENAME}
content_size: {CONTENT_SIZE}
mime_type: {MIME_TYPE}
timestamp: {TIMESTAMP}
-->
{CONTENT}
```

**Step 8 — Add the comment**
```bash
gh issue comment "$ISSUE_NUMBER" \
  --repo "${OWNER}/${REPO}" \
  --body "$COMMENT_BODY"
```

Where `COMMENT_BODY` is the formatted body from Step 7.

**Step 9 — Report result**

For text push:
```
Pushed to #NNN ([ClipRecords] DATE)
Device: {DEVICE}
Size: {CONTENT_SIZE} chars
Time: {TIMESTAMP}
```

For file push:
```
Pushed file to #NNN ([ClipRecords] DATE)
Device:   {DEVICE}
Filename: {FILENAME}
Size:     {CONTENT_SIZE} bytes
Time:     {TIMESTAMP}
```

---

## Action: pull

**Goal**: Fetch the latest comment from today's daily issue and write its content to the clipboard (or save a file to disk).

### Steps

**Step 1 — Verify gh authentication**
```bash
gh auth status
```
If this fails, stop and tell the user: "gh CLI is not authenticated. Run: gh auth login"

**Step 2 — Resolve configuration**
Follow the Configuration Priority section above. Determine `OWNER`, `REPO`, `SAVE_PATH`.

**Step 3 — Get today's date**
```bash
DATE=$(date +%Y-%m-%d)
```

**Step 4 — Find today's issue**
```bash
ISSUE_JSON=$(gh issue list \
  --repo "${OWNER}/${REPO}" \
  --label cliprecords-daily \
  --state open \
  --search "[ClipRecords] $DATE" \
  --json number,title \
  --limit 1)

ISSUE_NUMBER=$(echo "$ISSUE_JSON" | jq -r '.[0].number // empty')
```

If `ISSUE_NUMBER` is empty, stop and tell the user:
> "No clipboard board for today ($DATE). Use /clipr push from any device first."

**Step 5 — Get the latest comment**
```bash
LATEST_COMMENT=$(gh api \
  /repos/${OWNER}/${REPO}/issues/${ISSUE_NUMBER}/comments \
  --jq '.[-1].body')
```

If the result is empty or null, stop and tell the user: "No records today. Use /clipr push first."

**Step 6 — Extract content and metadata from the comment**

The comment body has this structure:
```
<!--cliprecord-meta
device: {DEVICE}
content_type: {text|file}
...
-->
{content starts here}
```

Extract the meta block and content:
```bash
META=$(echo "$LATEST_COMMENT" | awk '/<!--cliprecord-meta/{found=1; next} /-->/{found=0} found{print}')
CONTENT=$(echo "$LATEST_COMMENT" | awk '/-->/{found=1; next} found{print}' | sed '1{/^$/d}')
```

Extract specific meta fields:
```bash
META_DEVICE=$(echo "$META" | grep '^device:' | sed 's/device: //')
META_TIMESTAMP=$(echo "$META" | grep '^timestamp:' | sed 's/timestamp: //')
CONTENT_TYPE=$(echo "$META" | grep '^content_type:' | cut -d' ' -f2)
```

**Step 7 — Handle content based on content_type**

**If `CONTENT_TYPE` is `file`:**

  a. Extract filename from meta:
  ```bash
  FILENAME=$(echo "$META" | grep '^filename:' | cut -d' ' -f2)
  ```

  b. Determine save directory (env/config `SAVE_PATH`, else current directory):
  ```bash
  if [ -n "$SAVE_PATH" ]; then
    SAVE_DIR="${SAVE_PATH/#\~/$HOME}"
  else
    SAVE_DIR="$PWD"
  fi
  mkdir -p "$SAVE_DIR"
  ```

  c. Decode base64 and write to disk:
  ```bash
  echo "$CONTENT" | base64 -d > "$SAVE_DIR/$FILENAME"
  ```

  d. Copy the saved file path to clipboard:
  ```bash
  printf '%s' "$SAVE_DIR/$FILENAME" | $WRITE_CMD
  ```

  e. Report result:
  ```
  Saved file: {SAVE_DIR}/{FILENAME}
  From:       {META_DEVICE} @ {META_TIMESTAMP}
  Issue #NNN: [ClipRecords] DATE
  File path copied to clipboard.
  ```

**If `CONTENT_TYPE` is `text` (or unset):**

  a. Detect clipboard write command (OS detection block) to set `WRITE_CMD`.

  b. Write to clipboard:
  ```bash
  printf '%s' "$CONTENT" | $WRITE_CMD
  ```

  c. If `SAVE_PATH` is set, also save to a timestamped file:
  ```bash
  SAVE_DIR="${SAVE_PATH/#\~/$HOME}"
  mkdir -p "$SAVE_DIR"
  TIMESTAMP_FILE=$(date +%Y-%m-%d_%H-%M-%S)
  SAVE_FILE="$SAVE_DIR/${TIMESTAMP_FILE}_${DEVICE}.txt"
  printf '%s' "$CONTENT" | tee "$SAVE_FILE" > /dev/null
  ```

  d. Report result:
  ```
  Pulled from {META_DEVICE} @ {META_TIMESTAMP}
  Issue #NNN: [ClipRecords] DATE
  Size: {length of CONTENT} chars
  Content written to clipboard.
  Also saved to: {SAVE_FILE}        # only printed if SAVE_PATH was set
  ```
  Omit the "Also saved to" line if `SAVE_PATH` was not set.

---

## Action: list

**Goal**: Display a formatted table of all clipboard records for a given day.

Options:
- `--date YYYY-MM-DD` — show records for a specific date (default: today)

### Steps

**Step 1 — Verify gh authentication**
```bash
gh auth status
```
If this fails, stop and tell the user: "gh CLI is not authenticated. Run: gh auth login"

**Step 2 — Resolve configuration**
Follow the Configuration Priority section above. Determine `OWNER`, `REPO`.

**Step 3 — Determine target date**
```bash
# Default to today; override if --date was passed
DATE=$(date +%Y-%m-%d)
# If user passed --date YYYY-MM-DD, set DATE to that value instead
```

**Step 4 — Find the issue for that date**
```bash
ISSUE_JSON=$(gh issue list \
  --repo "${OWNER}/${REPO}" \
  --label cliprecords-daily \
  --state open \
  --search "[ClipRecords] $DATE" \
  --json number,title \
  --limit 1)

ISSUE_NUMBER=$(echo "$ISSUE_JSON" | jq -r '.[0].number // empty')
```

If `ISSUE_NUMBER` is empty, tell the user: "No clipboard board found for $DATE."
Then stop.

**Step 5 — Get all comments**
```bash
gh api /repos/${OWNER}/${REPO}/issues/${ISSUE_NUMBER}/comments \
  --jq '.[] | {id: .id, body: .body, created_at: .created_at}'
```

**Step 6 — Format as table**

For each comment, parse the meta block to extract:
- `DEVICE`       — from `device:` line in meta block
- `TIMESTAMP`    — from `timestamp:` line in meta block (format as `YYYY-MM-DD HH:MM:SS`)
- `CONTENT_TYPE` — from `content_type:` line in meta block (`text` or `file`)
- `PREVIEW`      — if `content_type` is `text`: content after `-->`, first 60 chars, newlines replaced with spaces; if `content_type` is `file`: `[file: {filename}]`

Print in this format:
```
#  | Device      | Time                | Type | Preview
---|-------------|---------------------|------|------------------------------------------------------------
1  | mac-studio  | 2026-03-16 14:30:00 | text | Hello World from my clipboard — copied this URL earlier
2  | macbook     | 2026-03-16 12:00:00 | file | [file: report.pdf]
3  | linux-box   | 2026-03-16 09:15:00 | text | SELECT * FROM users WHERE id = 42 AND active = true
```

The `#` column is the 1-based index of the comment (oldest = 1).

If the issue has no comments, output: "No records for $DATE."

---

## Options Reference

| Option | Action | Description |
|---|---|---|
| `--date YYYY-MM-DD` | list | Show records for a specific date instead of today |
| `--device NAME` | push | Override device name for this push |
| `--file <path>` | push | Push a file instead of clipboard text |
| `--repo OWNER/REPO` | all | Override repository (e.g., `--repo juitem/ClipRecords`) |

---

## Error Handling

- **gh not installed**: Tell user "gh CLI is required. Install: https://cli.github.com"
- **gh not authenticated**: Tell user "Run: gh auth login"
- **REPO_URL not set**: Tell user to set `CLIPRECORDS_REPO_URL` env var or create `~/.cliprecords/config.json`
- **Empty clipboard**: Warn and stop for push
- **File not found**: Tell user the path does not exist
- **File too large**: Tell user the file exceeds `maxFileSize` bytes and suggest compressing or splitting
- **No issue for today**: Tell user no board exists yet and suggest running `/clipr push`
- **No comments on issue**: Tell user no records exist yet for that day
- **Label not found**: Tell user to run `install.sh` or create the label manually:
  ```bash
  gh label create cliprecords-daily --repo OWNER/REPO --color 0075ca --description "Daily clipboard board"
  ```

---

## Label Initialization (First-Time Setup)

If the label does not exist yet, create it:
```bash
gh label create cliprecords-daily \
  --repo "${OWNER}/${REPO}" \
  --color 0075ca \
  --description "Daily clipboard board" \
  2>/dev/null || true
```
