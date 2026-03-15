# cliprecords-vscode Specification

## 개요

GitHub Issues를 클립보드 저장소로 사용하는 VSCode Extension.
REST API를 직접 호출하여 클립보드 내용을 원격 PC와 교환.

## 기술 스택

- **언어**: TypeScript
- **VSCode API**: `vscode` (^1.85.0)
- **GitHub 연동**: VSCode 내장 `fetch` 또는 Node.js `https` 모듈 (REST API)
- **패키지 매니저**: npm
- **번들러**: `esbuild` (빠른 빌드)
- **배포**: `.vsix` 패키지 또는 VS Marketplace

## 의존성

```json
{
  "engines": { "vscode": "^1.85.0" },
  "dependencies": {},
  "devDependencies": {
    "typescript": "^5.x",
    "@types/vscode": "^1.85.0",
    "@vscode/test-cli": "^0.0.x",
    "esbuild": "^0.x"
  }
}
```

> 런타임 외부 의존성 없음. GitHub API는 Node.js 내장 https 모듈 사용.

## 디렉토리 구조

```
cliprecords-vscode/
├── src/
│   ├── extension.ts          # 진입점 (activate/deactivate)
│   ├── commands/
│   │   ├── push.ts           # 클립보드 → GitHub Issue
│   │   ├── pull.ts           # GitHub Issue → 클립보드
│   │   └── list.ts           # 이슈 목록 QuickPick
│   ├── github/
│   │   └── client.ts         # GitHub REST API 클라이언트
│   ├── clipboard/
│   │   └── index.ts          # 클립보드 읽기/쓰기 (VSCode API)
│   ├── config/
│   │   └── index.ts          # ExtensionContext secrets + settings
│   └── statusbar/
│       └── index.ts          # Status bar item 관리
├── package.json
├── tsconfig.json
├── esbuild.js
├── SPEC.md
└── CLAUDE.md
```

## Extension 기여 항목 (`package.json` contributes)

### Commands

| Command ID | 타이틀 | 단축키 |
|---|---|---|
| `cliprecords.push` | ClipRecords: Push Clipboard | `Ctrl+Alt+C P` |
| `cliprecords.pull` | ClipRecords: Pull Clipboard | `Ctrl+Alt+C L` |
| `cliprecords.list` | ClipRecords: List Records | `Ctrl+Alt+C I` |
| `cliprecords.configure` | ClipRecords: Configure | - |

### Configuration (settings.json)

```json
"cliprecords.owner": {
  "type": "string",
  "description": "GitHub repository owner",
  "default": ""
},
"cliprecords.repo": {
  "type": "string",
  "description": "GitHub repository name",
  "default": "ClipRecords"
},
"cliprecords.device": {
  "type": "string",
  "description": "Device name for identification",
  "default": ""
},
"cliprecords.autoCloseOld": {
  "type": "boolean",
  "description": "Automatically close old records on push",
  "default": true
},
"cliprecords.maxRecords": {
  "type": "number",
  "description": "Maximum records to show in list",
  "default": 20
}
```

### Status Bar Item
- 위치: 우측 하단
- 기본 텍스트: `$(clippy) ClipRecords`
- Push 중: `$(sync~spin) Pushing...`
- Pull 중: `$(sync~spin) Pulling...`
- 성공: `$(check) Pushed!` (3초 후 원래대로)
- 클릭 시: `cliprecords.list` 실행

## 인증

GitHub PAT를 VSCode SecretStorage에 저장:
```typescript
context.secrets.store('cliprecords.token', token)
context.secrets.get('cliprecords.token')
```

처음 사용 시 InputBox로 토큰 입력 요청:
```
Enter your GitHub Personal Access Token (needs 'repo' or 'public_repo' scope)
```

## 클립보드 (`clipboard/index.ts`)

VSCode API 우선 사용:
```typescript
// 읽기
const text = await vscode.env.clipboard.readText()

// 쓰기
await vscode.env.clipboard.writeText(text)
```

> 이미지/바이너리: 텍스트만 지원 (VSCode clipboard API 제한)

## GitHub 클라이언트 (`github/client.ts`)

```typescript
class GitHubClient {
  constructor(private token: string, private owner: string, private repo: string) {}

  async createIssue(title: string, body: string, labels: string[]): Promise<Issue>
  async listIssues(labels: string[], state: string, limit: number): Promise<Issue[]>
  async closeIssue(number: number): Promise<void>
  async ensureLabelsExist(): Promise<void>
}
```

- `https.request` 또는 `fetch` 사용
- Rate limit 처리: 응답 헤더 `X-RateLimit-Remaining` 확인
- 실패 시 VSCode 알림으로 오류 표시

## UX 흐름

### Push
1. `cliprecords.push` 실행
2. 클립보드 텍스트 읽기 (비어있으면 경고)
3. Status bar → `$(sync~spin) Pushing...`
4. GitHub Issue 생성
5. Status bar → `$(check) Pushed!` + Information message
6. 3초 후 Status bar 복원

### Pull
1. `cliprecords.pull` 실행
2. Status bar → `$(sync~spin) Pulling...`
3. 최신 open 이슈 조회
4. 없으면: "No clipboard records found"
5. 있으면: 클립보드에 복사 + "Pulled! ({device} @ {time})"
6. Status bar 복원

### List
1. `cliprecords.list` 실행
2. 최근 N개 이슈 조회
3. QuickPick 표시:
   ```
   ● [#42] mac-studio @ 2024-01-15 14:30  (open)
     Hello World from my clipboard
   ○ [#41] macbook @ 2024-01-15 12:00  (closed)
     https://example.com
   ```
4. 선택 시: 해당 내용 클립보드에 복사

### Configure
1. `cliprecords.configure` 실행
2. 순차적 InputBox:
   - GitHub Token (secrets에 저장)
   - Owner
   - Repo
   - Device name
3. 완료 메시지

## 오류 처리

| 상황 | VSCode 알림 |
|---|---|
| 토큰 미설정 | Error: "Please configure your GitHub token first. Run 'ClipRecords: Configure'" |
| 네트워크 오류 | Error: "Failed to connect to GitHub: {message}" |
| 권한 오류 (401/403) | Error: "Invalid token. Please reconfigure." |
| 이슈 없음 | Warning: "No clipboard records found" |
| 클립보드 비어있음 | Warning: "Clipboard is empty" |

## 패키징 및 배포

```bash
npm run package   # .vsix 파일 생성
code --install-extension cliprecords-vscode-{version}.vsix
```

vsix 파일을 직접 배포하거나 VS Marketplace에 게시 가능.
