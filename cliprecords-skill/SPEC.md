# cliprecords-skill Specification

## 개요

GitHub Issues를 클립보드 저장소로 사용하는 Claude Code Skill.
`gh` CLI를 사용하여 클립보드 내용을 GitHub Issue로 push/pull.

Claude Code에서 `/clipr push`, `/clipr pull` 등으로 호출.

## 전제 조건

- `gh` CLI 설치 및 `gh auth login` 완료
- macOS: `pbpaste`/`pbcopy` 사용 가능
- Linux: `xclip` 또는 `xsel` 또는 `wl-paste/wl-copy` 중 하나 설치

## 파일 구조

```
cliprecords-skill/
├── clipr.md           # 메인 skill 파일 (Claude Code ~/.claude/commands/에 배치)
├── SPEC.md            # 이 파일
└── CLAUDE.md          # 개발 가이드
```

## Skill 파일 (`clipr.md`)

### 파일 위치

설치 후 위치:
- 프로젝트 레벨: `.claude/commands/clipr.md`
- 전역 레벨: `~/.claude/commands/clipr.md`

### 호출 방법

```
/clipr push              # 클립보드 → GitHub Issue
/clipr pull              # GitHub Issue → 클립보드
/clipr list              # 최근 레코드 목록
/clipr pull --number 42  # 특정 이슈 번호에서 pull
```

## Skill 동작 명세

### push

**목표**: 현재 클립보드 내용을 GitHub Issue에 올림

**실행 단계**:
1. 환경 확인
   - `gh auth status` 실행 → 인증 상태 확인
   - 설정 읽기: `CLIPRECORDS_OWNER`, `CLIPRECORDS_REPO` 환경변수 또는 `~/.cliprecords/config.json`
2. 클립보드 읽기
   - macOS: `pbpaste`
   - Linux: `xclip -selection clipboard -o` 또는 `xsel --clipboard --output`
   - 내용이 비어있으면 경고 후 중단
3. Issue body 구성
   ```
   <!--cliprecord-meta
   device: {hostname}
   content_type: text
   content_size: {length}
   mime_type: text/plain
   -->
   {clipboard content}
   ```
4. 기존 open 이슈 close (선택적)
   ```bash
   gh issue list --repo {owner}/{repo} --label cliprecord --state open --json number \
     | jq -r '.[].number' \
     | xargs -I{} gh issue close {} --repo {owner}/{repo}
   ```
5. 새 Issue 생성
   ```bash
   gh issue create \
     --repo {owner}/{repo} \
     --title "[ClipRecord] {device} @ {timestamp}" \
     --body "{body}" \
     --label "cliprecord,text"
   ```
6. 결과 출력: 이슈 URL 표시

### pull

**목표**: GitHub Issue에서 최신 클립보드 내용을 가져옴

**실행 단계**:
1. 최신 open 이슈 조회
   ```bash
   gh issue list \
     --repo {owner}/{repo} \
     --label cliprecord \
     --state open \
     --limit 1 \
     --json number,title,body,createdAt
   ```
2. 이슈 없으면: "No clipboard records found" 출력 후 종료
3. body 파싱: `<!--cliprecord-meta ... -->` 이후 내용 추출
4. 클립보드에 복사
   - macOS: `echo -n "{content}" | pbcopy`
   - Linux: `echo -n "{content}" | xclip -selection clipboard`
5. 결과 출력: "Pulled from {device} @ {timestamp}"

### list

**목표**: 최근 레코드 목록 출력

**실행 단계**:
1. 이슈 목록 조회
   ```bash
   gh issue list \
     --repo {owner}/{repo} \
     --label cliprecord \
     --state all \
     --limit 10 \
     --json number,title,body,state,createdAt
   ```
2. 표 형식으로 출력:
   ```
   #  | State  | Device      | Time                | Preview
   42 | open   | mac-studio  | 2024-01-15 14:30:00 | Hello World from my...
   41 | closed | macbook     | 2024-01-15 12:00:00 | https://example.com
   ```

## 설정 방법

### 환경변수 (권장)

```bash
export CLIPRECORDS_OWNER=juitem
export CLIPRECORDS_REPO=ClipRecords
export CLIPRECORDS_DEVICE=mac-studio   # 생략 시 hostname 사용
```

`~/.zshrc` 또는 `~/.bashrc`에 추가.

### 설정 파일 (`~/.cliprecords/config.json`)

```json
{
  "owner": "juitem",
  "repo": "ClipRecords",
  "device": "mac-studio"
}
```

## Skill 파일 내용 구조

`clipr.md`는 Claude Code가 읽고 실행할 프롬프트 파일:

```markdown
---
description: Push/pull clipboard content via GitHub Issues
---

You are a clipboard sync assistant using GitHub Issues as storage.

## Instructions

When invoked as `/clipr {action} [options]`:

### Action: push
1. Check `gh auth status` to verify GitHub CLI is authenticated
2. Read configuration from env vars or ~/.cliprecords/config.json
3. Read clipboard content using the appropriate OS command
4. Format issue body with cliprecord-meta header
5. Close existing open cliprecord issues (unless --keep-old flag)
6. Create new GitHub issue with gh CLI
7. Report the issue URL

### Action: pull
...
(각 action 상세 지침)

## Environment Detection
- macOS: use pbpaste/pbcopy
- Linux X11: use xclip
- Linux Wayland: use wl-paste/wl-copy
- Windows: use PowerShell Get-Clipboard/Set-Clipboard

## Configuration Priority
1. Command line flags
2. Environment variables (CLIPRECORDS_OWNER, CLIPRECORDS_REPO, CLIPRECORDS_DEVICE)
3. ~/.cliprecords/config.json
4. Defaults (repo: ClipRecords, device: hostname)
```

## 라벨 초기화

처음 사용 시 라벨 생성:
```bash
gh label create cliprecord --repo {owner}/{repo} --color 0075ca --description "Clipboard record"
gh label create text        --repo {owner}/{repo} --color e4e669 --description "Text content"
gh label create image       --repo {owner}/{repo} --color d93f0b --description "Image content"
gh label create file        --repo {owner}/{repo} --color 0e8a16 --description "File content"
```

## 설치 가이드

```bash
# 전역 설치
mkdir -p ~/.claude/commands
cp cliprecords-skill/clipr.md ~/.claude/commands/clipr.md

# 또는 프로젝트별 설치
mkdir -p .claude/commands
cp cliprecords-skill/clipr.md .claude/commands/clipr.md
```
