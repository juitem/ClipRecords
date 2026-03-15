# ClipRecords Architecture

## 개요

GitHub Issues를 날짜별 게시판으로 활용하여, 클립보드 내용을 **댓글(comment)** 로 기록하고 서로 다른 PC에서 교환하는 시스템.

```
[PC A] ──push(comment)──▶ [GitHub Issue: 2026-03-16] ◀──pull(latest comment)── [PC B]
```

## 핵심 구조

### 이슈 = 날짜별 게시판

| 항목 | 값 |
|---|---|
| Title | `[ClipRecords] 2026-03-16` |
| Label | `cliprecords-daily` |
| State | open (유지) |
| 1일 1이슈 | 같은 날짜면 기존 이슈 재사용 |

### 댓글 = 클립보드 기록

push할 때마다 오늘 이슈에 댓글 추가:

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

## 공통 동작 흐름

### push (클립보드 → 댓글)
1. 현재 클립보드 내용 읽기
2. 오늘 날짜 이슈 조회 (`[ClipRecords] YYYY-MM-DD` + label `cliprecords-daily`)
3. 없으면 이슈 생성
4. 이슈에 댓글 추가 (meta block + content)
5. 댓글 URL 출력

### pull (최신 댓글 → 클립보드)
1. 오늘 날짜 이슈 조회
2. 없으면 "오늘 기록 없음"
3. 이슈의 **최신 댓글** 조회
4. meta 파싱 → content 추출
5. 클립보드에 복사

### list
- 오늘 이슈의 전체 댓글 목록 출력
- `--date YYYY-MM-DD` 옵션으로 다른 날짜 지정 가능

## GitHub 연동 방식 (2가지 옵션)

### Option A: REST API 직접 호출
- 환경변수 `CLIPRECORDS_TOKEN` 또는 `GITHUB_TOKEN`
- 이슈 API: `GET/POST /repos/{owner}/{repo}/issues`
- 댓글 API: `GET/POST /repos/{owner}/{repo}/issues/{issue_number}/comments`

### Option B: gh CLI 사용
- `gh` 설치 + `gh auth login` 완료 전제
- 이슈 조회: `gh issue list --repo {owner}/{repo} --label cliprecords-daily --search "[ClipRecords] YYYY-MM-DD"`
- 댓글 추가: `gh issue comment {number} --repo {owner}/{repo} --body "..."`
- 댓글 조회: `gh api /repos/{owner}/{repo}/issues/{number}/comments`

> 권장: CLI/Skill은 Option B (gh) 우선, Option A fallback
> VSCode Extension: Option A (REST API) 전용

## 인증

| 항목 | 설명 |
|---|---|
| `CLIPRECORDS_TOKEN` | GitHub PAT (repo 또는 public_repo 권한) |
| `GITHUB_TOKEN` | 대체 토큰 변수 |
| `~/.cliprecords/config.json` | 영구 설정 파일 |

## 설정 파일 (`~/.cliprecords/config.json`)

```json
{
  "repoUrl": "https://github.com/juitem/ClipRecords",
  "token": "ghp_...",
  "device": "mac-studio",
  "useGhCli": false,
  "savePath": "~/Downloads/cliprecords",
  "maxFileSize": 48000
}
```

- `repoUrl`: `https://github.com/{owner}/{repo}` 또는 `git@github.com:{owner}/{repo}.git` 형식. owner/repo를 자동 파싱.
- `savePath`: pull 시 클립보드 외에 파일로도 저장할 경로. 미설정 시 클립보드만 사용.
  - 텍스트: `{savePath}/YYYY-MM-DD_HH-MM-SS_{device}.txt`
  - 파일: `{savePath}/{원본 파일명}`
- `maxFileSize`: 파일 전송 최대 크기(bytes). GitHub 댓글 한도(65536자) 기준 base64 인코딩 고려 시 약 48000 bytes 권장.

환경변수 override:
- `CLIPRECORDS_REPO_URL` (또는 기존 `CLIPRECORDS_OWNER` + `CLIPRECORDS_REPO`)
- `CLIPRECORDS_TOKEN` / `GITHUB_TOKEN`
- `CLIPRECORDS_DEVICE`
- `CLIPRECORDS_SAVE_PATH`

## 파일 전송

텍스트 클립보드 외에 파일도 전달 가능.

### 파일 push

```bash
clipr push --file ./report.pdf
```

- 파일을 base64 인코딩하여 댓글 본문에 포함
- `maxFileSize` 초과 시 오류 (GitHub 댓글 65536자 제한)
- comment body:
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

### 파일 pull

- `content_type: file` 이면 base64 디코딩 후 `savePath/{filename}` 에 저장
- `savePath` 미설정 시 현재 디렉토리에 저장
- 클립보드에는 파일 경로를 복사

## 하위 프로젝트

| 프로젝트 | 폴더 | GitHub 연동 |
|---|---|---|
| CLI Tool | `cliprecords-cli/` | gh CLI 우선, REST API fallback |
| VSCode Extension | `cliprecords-vscode/` | REST API |
| Claude Skill | `cliprecords-skill/` | gh CLI |

## 플랫폼별 클립보드 명령

| OS | 읽기 | 쓰기 |
|---|---|---|
| macOS | `pbpaste` | `pbcopy` |
| Linux (X11) | `xclip -selection clipboard -o` | `xclip -selection clipboard` |
| Linux (Wayland) | `wl-paste` | `wl-copy` |
| Windows | `Get-Clipboard` (PowerShell) | `Set-Clipboard` (PowerShell) |

## 라벨

| Label | 설명 |
|---|---|
| `cliprecords-daily` | 날짜별 이슈에 부여 |
