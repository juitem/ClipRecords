# ClipRecords — Handover Document

## 작성 일시
2026-03-16

## 현재 상태 요약

GitHub Issues를 클립보드 교환 저장소로 사용하는 시스템. 3개의 하위 프로젝트 코드 작성 완료, 미빌드 상태.

- **Branch**: `cl` (origin/cl에 push 완료)
- **Last commits**:
  - `919be9b` — Add .gitignore
  - `923b2dc` — 전체 초기 구현

---

## 아키텍처 핵심 (반드시 숙지)

```
GitHub Issue  = 날짜별 게시판  제목: [ClipRecords] YYYY-MM-DD  라벨: cliprecords-daily
GitHub Comment = 클립보드 기록  (push마다 댓글 추가)
```

- **push** → 오늘 이슈 없으면 생성, 있으면 재사용 → 댓글 추가
- **pull** → 오늘 이슈의 마지막 댓글 → 클립보드
- **list** → 오늘 이슈 전체 댓글 (`--date` 날짜 지정 가능)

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

- `repoUrl`: HTTPS / SSH / `owner/repo` 단축형 모두 파싱 가능
- `savePath`: pull 시 클립보드 외 파일 저장 경로. 비워두면 비활성
- `maxFileSize`: 파일 전송 한도 (GitHub 댓글 65536자 제한 기준 ~48KB)

환경변수 override: `CLIPRECORDS_REPO_URL`, `CLIPRECORDS_TOKEN`, `CLIPRECORDS_DEVICE`, `CLIPRECORDS_SAVE_PATH`

---

## 하위 프로젝트별 상태

### 1. `cliprecords-cli/` — TypeScript CLI

**목적**: `clipr push/pull/list/config` 명령어

**빌드 방법**:
```bash
cd cliprecords-cli
npm install
npm run build        # tsc → dist/
npm install -g .     # clipr 전역 설치
```

**파일 구조**:
```
src/
├── index.ts              # commander 진입점
├── config/index.ts       # 설정 읽기/쓰기, parseRepoUrl()
├── github/
│   ├── index.ts          # GithubClient 인터페이스 + createClient() 팩토리
│   ├── gh.ts             # gh CLI 구현
│   └── api.ts            # REST API 구현 (Node 18 fetch)
├── clipboard/index.ts    # macOS/Linux/Windows 클립보드
├── utils/issue.ts        # encodeBody/decodeBody/guessMimeType
└── commands/
    ├── push.ts           # --file 옵션으로 파일 전송 가능
    ├── pull.ts           # content_type별 분기 (text/file)
    ├── list.ts           # --date, --all(7일), --json
    └── config.ts         # --set-repo-url, --set-save-path 등
```

**GitHub 연동 선택 로직**: `gh --version` 성공 + `config.useGhCli === true` → gh CLI, 그 외 REST API

**주요 특이사항**:
- chalk v4, ora v5 사용 (ESM-only인 v5/v8 대신 CJS 호환 버전)
- Node.js 18+ 필요 (내장 fetch 사용)

---

### 2. `cliprecords-vscode/` — VSCode Extension

**목적**: 단축키 + Status bar + QuickPick

**빌드 방법**:
```bash
cd cliprecords-vscode
npm install
npm run compile      # esbuild → dist/extension.js
npm run package      # .vsix 생성
code --install-extension cliprecords-vscode-0.1.0.vsix
```

**단축키**:
- `Ctrl+Alt+C P` — Push Clipboard
- `Ctrl+Alt+C L` — Pull Clipboard

**Commands**:
| Command ID | 설명 |
|---|---|
| `cliprecords.push` | 클립보드 → GitHub 댓글 |
| `cliprecords.pull` | GitHub 최신 댓글 → 클립보드 |
| `cliprecords.list` | QuickPick으로 댓글 목록 |
| `cliprecords.pushFile` | 파일 선택 다이얼로그 → GitHub 댓글 |
| `cliprecords.configure` | 설정 (token, repoUrl, device, savePath) |

**설정 (settings.json)**:
- `cliprecords.repoUrl`, `cliprecords.device`, `cliprecords.savePath`, `cliprecords.maxFileSize`, `cliprecords.maxRecords`

**인증**: GitHub PAT는 `context.secrets`에 저장 (절대 settings에 저장 안 함)

**주요 특이사항**:
- GitHub API: Node.js `https` 모듈 사용 (fetch 아님)
- `parseRepoUrl` 은 `src/utils/issue.ts`에 위치
- pull 시 `content_type: file`이면 base64 디코딩 후 `savePath`에 저장

**파일 구조**:
```
src/
├── extension.ts             # activate/deactivate
├── config/index.ts          # VSCode 설정 읽기, secrets 관리
├── github/client.ts         # GitHubClient (findOrCreateDailyIssue, addComment, listComments)
├── statusbar/index.ts       # StatusBarManager (idle/pushing/pulling/success/error)
├── utils/issue.ts           # encodeBody, decodeBody, parseRepoUrl, guessMimeType, todayString
└── commands/
    ├── push.ts              # pushCommand + pushFileCommand
    ├── pull.ts              # pullCommand
    ├── list.ts              # listCommand (QuickPick)
    └── configure.ts         # configureCommand (InputBox 순차 입력)
```

---

### 3. `cliprecords-skill/` — Claude Code Skill

**목적**: Claude Code에서 `/clipr push/pull/list` 슬래시 커맨드

**설치 방법**:
```bash
cd cliprecords-skill
./install.sh                           # ~/.claude/commands/clipr.md 설치
# 또는 프로젝트 레벨
./install.sh .claude/commands
```

**사용법**:
```
/clipr push
/clipr push --file ./document.pdf
/clipr pull
/clipr list
/clipr list --date 2026-03-15
```

**파일**:
- `clipr.md` — 메인 skill 파일 (각 action의 단계별 shell 명령 포함)
- `install.sh` — 설치 스크립트 (라벨 생성 포함)
- `README.md` — 사용 가이드

**전제 조건**: `gh` CLI 설치 + `gh auth login` 완료

---

## 댓글 형식 (공통)

```
<!--cliprecord-meta
device: mac-studio
content_type: text|file
filename: report.pdf        ← file일 때만
content_size: 42
mime_type: text/plain
timestamp: 2026-03-16T14:30:00.000Z
-->
{content 또는 base64}
```

---

## 미완성 / TODO

- [ ] **빌드 미실행**: 코드 작성만 완료, `npm install` + 빌드 테스트 필요
- [ ] **실제 GitHub API 통합 테스트** 미수행
- [ ] 이미지 클립보드 지원 (현재 텍스트/파일만)
- [ ] 48KB 초과 파일 처리 방안 (GitHub Release 활용 등)
- [ ] VSCode Extension marketplace 게시 설정 (publisher 등록 필요)

---

## 다음 에이전트가 할 일 (예시)

빌드 및 테스트 시작:
```bash
# CLI 빌드 테스트
cd cliprecords-cli && npm install && npm run build

# VSCode Extension 빌드 테스트
cd cliprecords-vscode && npm install && npm run compile
```

타입 에러 발생 시 `src/` 파일 수정 후 재빌드.

---

## 참고 문서

- `ARCHITECTURE.md` — 전체 설계
- `CLAUDE.md` — 에이전트 개발 가이드 (루트)
- `cliprecords-cli/CLAUDE.md` — CLI 개발 가이드
- `cliprecords-vscode/CLAUDE.md` — VSCode Extension 개발 가이드
- `cliprecords-skill/CLAUDE.md` — Skill 개발 가이드
