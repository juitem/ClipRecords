# cliprecords-cli Specification

## 개요

GitHub Issues를 클립보드 저장소로 사용하는 CLI 도구.
`gh` CLI를 우선 사용하고, 없으면 REST API로 fallback.

## 기술 스택

- **언어**: TypeScript
- **런타임**: Node.js >= 18
- **패키지 매니저**: npm
- **빌드**: `tsc` → dist/
- **배포**: npm 전역 설치 (`npm install -g cliprecords-cli`)

## 의존성

```json
{
  "dependencies": {
    "commander": "^12.x",   // CLI 파싱
    "chalk": "^5.x",         // 컬러 출력
    "ora": "^8.x"            // 스피너
  },
  "devDependencies": {
    "typescript": "^5.x",
    "@types/node": "^20.x"
  }
}
```

> GitHub 연동은 `gh` CLI 또는 Node.js 내장 `fetch` (Node 18+) 사용 → 외부 HTTP 라이브러리 불필요

## 디렉토리 구조

```
cliprecords-cli/
├── src/
│   ├── index.ts          # 진입점, commander 등록
│   ├── commands/
│   │   ├── push.ts       # push 명령
│   │   ├── pull.ts       # pull 명령
│   │   ├── list.ts       # list 명령
│   │   └── config.ts     # config 명령
│   ├── github/
│   │   ├── index.ts      # GithubClient 인터페이스
│   │   ├── api.ts        # REST API 구현
│   │   └── gh.ts         # gh CLI 구현
│   ├── clipboard/
│   │   └── index.ts      # 플랫폼별 클립보드 읽기/쓰기
│   └── config/
│       └── index.ts      # 설정 읽기/쓰기
├── package.json
├── tsconfig.json
├── SPEC.md
└── CLAUDE.md
```

## 명령어 인터페이스

### `clipr push`
현재 클립보드 내용을 GitHub Issue로 올림.

```
clipr push [options]

Options:
  -d, --device <name>   디바이스 이름 (기본: hostname)
  --keep-old            기존 open 이슈를 닫지 않음
  --dry-run             실제 올리지 않고 내용만 출력
```

### `clipr pull`
최신 Issue 내용을 클립보드로 가져옴.

```
clipr pull [options]

Options:
  -d, --device <name>   특정 디바이스의 레코드만 가져옴
  -n, --number <num>    이슈 번호 지정
  --print               클립보드 대신 stdout으로 출력
```

### `clipr list`
최근 레코드 목록 조회.

```
clipr list [options]

Options:
  -n, --count <num>     표시할 개수 (기본: 10)
  --state <open|closed|all>  이슈 상태 필터 (기본: open)
  --json                JSON 형식으로 출력
```

### `clipr config`
설정 관리.

```
clipr config [options]

Options:
  --set-token           GitHub PAT 입력 및 저장
  --set-device <name>   디바이스 이름 설정
  --set-owner <owner>   리포지토리 owner 설정
  --set-repo <repo>     리포지토리 이름 설정
  --use-gh              gh CLI 사용 모드로 전환
  --use-api             REST API 사용 모드로 전환
  --show                현재 설정 출력
```

## GitHub 연동 인터페이스

```typescript
interface GithubClient {
  createIssue(params: CreateIssueParams): Promise<Issue>
  listIssues(params: ListIssuesParams): Promise<Issue[]>
  closeIssue(number: number): Promise<void>
  getIssue(number: number): Promise<Issue>
}

interface CreateIssueParams {
  title: string
  body: string
  labels: string[]
}

interface ListIssuesParams {
  labels?: string[]
  state?: 'open' | 'closed' | 'all'
  limit?: number
}

interface Issue {
  number: number
  title: string
  body: string
  state: 'open' | 'closed'
  createdAt: string
  labels: string[]
}
```

### gh CLI 구현 (`github/gh.ts`)

```typescript
// gh issue create --repo {owner}/{repo} --title "..." --body "..." --label "cliprecord,text"
// gh issue list  --repo {owner}/{repo} --label cliprecord --state open --json number,title,body,labels,createdAt
// gh issue close --repo {owner}/{repo} {number}
```

- `execa` 없이 Node.js 내장 `child_process.execFile` 사용
- gh 설치 여부: `gh --version` 실행 후 실패하면 REST API로 fallback

### REST API 구현 (`github/api.ts`)

- `fetch` (Node.js 18+ 내장) 사용
- Base URL: `https://api.github.com`
- Header: `Authorization: Bearer {token}`, `Accept: application/vnd.github+json`

## 클립보드 (`clipboard/index.ts`)

```typescript
async function read(): Promise<{ content: string; mimeType: string }>
async function write(content: string, mimeType?: string): Promise<void>
```

- `process.platform` 으로 OS 감지
- macOS: `pbpaste` / `pbcopy`
- Linux: `xclip` 또는 `xsel` 또는 `wl-paste/wl-copy`
- Windows: PowerShell `Get-Clipboard` / `Set-Clipboard`
- 텍스트만 우선 지원, 이미지는 TODO

## Issue Body 파싱/생성

```typescript
function encodeBody(content: string, meta: ClipMeta): string
function decodeBody(body: string): { content: string; meta: ClipMeta }

interface ClipMeta {
  device: string
  content_type: 'text' | 'image' | 'file'
  content_size: number
  mime_type: string
}
```

포맷:
```
<!--cliprecord-meta
device: mac-studio
content_type: text
content_size: 42
mime_type: text/plain
-->
{content here}
```

## 설정 (`config/index.ts`)

- 파일 위치: `~/.cliprecords/config.json`
- 우선순위: 환경변수 > config 파일 > 기본값
- 환경변수: `CLIPRECORDS_TOKEN`, `CLIPRECORDS_OWNER`, `CLIPRECORDS_REPO`, `CLIPRECORDS_DEVICE`

## 오류 처리

| 상황 | 처리 |
|---|---|
| gh CLI 없음 | REST API로 자동 fallback |
| 토큰 없음 | 오류 메시지 + `clipr config --set-token` 안내 |
| 네트워크 오류 | 오류 메시지 출력 후 exit 1 |
| 이슈 없음 | "No records found" 출력 |
| 클립보드 비어있음 | 경고 후 확인 프롬프트 |

## 바이너리 이름

- `clipr` (짧은 이름, 전역 설치 시 사용)
- `package.json` bin 필드: `{ "clipr": "dist/index.js" }`

## 초기 라벨 생성

처음 실행 시 필요한 라벨(`cliprecord`, `text`, `image`, `file`)이 없으면 자동 생성.
