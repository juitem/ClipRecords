# cliprecords-cli — Agent Development Guide

## 프로젝트 개요

GitHub Issues를 클립보드 저장소로 사용하는 CLI 도구.
상세 스펙: `SPEC.md`
전체 아키텍처: `../ARCHITECTURE.md`

## 개발 순서 (이 순서대로 구현)

1. **프로젝트 초기화**
   - `npm init` + `tsconfig.json` 설정
   - 의존성 설치: `commander`, `chalk`, `ora`
   - `package.json` bin 필드: `{ "clipr": "dist/index.js" }`

2. **설정 모듈** (`src/config/index.ts`)
   - `~/.cliprecords/config.json` 읽기/쓰기
   - 환경변수 override 처리
   - 기본값 정의

3. **GitHub 클라이언트** (`src/github/`)
   - `GithubClient` 인터페이스 정의
   - `gh.ts`: `child_process.execFile`로 gh CLI 래핑
   - `api.ts`: Node.js 내장 `fetch`로 REST API 구현
   - `index.ts`: gh 설치 여부 감지 후 적절한 구현체 반환

4. **클립보드 모듈** (`src/clipboard/index.ts`)
   - `process.platform` 감지
   - macOS: `pbpaste`/`pbcopy`
   - Linux: `xclip` → `xsel` → `wl-paste/wl-copy` 순서로 시도
   - Windows: PowerShell

5. **Issue 파싱/생성 유틸** (`src/utils/issue.ts`)
   - `encodeBody(content, meta)` → string
   - `decodeBody(body)` → `{ content, meta }`

6. **각 명령 구현** (`src/commands/`)
   - `push.ts` → `pull.ts` → `list.ts` → `config.ts` 순서
   - 각 명령은 독립적으로 테스트 가능하게

7. **진입점** (`src/index.ts`)
   - commander로 모든 명령 등록

8. **빌드 스크립트**
   - `npm run build`: tsc
   - `npm run dev`: ts-node src/index.ts

## 코딩 규칙

- async/await 사용 (Promise.then 금지)
- 오류는 throw하지 않고 `{ ok: boolean, error?: string, data? }` 패턴 사용
- chalk는 `chalk.green`, `chalk.red`, `chalk.yellow` 정도만 사용 (과하지 않게)
- 모든 GitHub API 호출은 try-catch로 감싸고 사용자 친화적 오류 메시지 출력

## gh CLI 래핑 패턴

```typescript
import { execFile } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

async function runGh(...args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('gh', args)
  return stdout.trim()
}
```

## REST API 패턴

```typescript
async function githubFetch(path: string, options?: RequestInit) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...options?.headers,
    },
  })
  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status} ${response.statusText}`)
  }
  return response.json()
}
```

## Issue Body 포맷

```
<!--cliprecord-meta
device: {device}
content_type: text
content_size: {n}
mime_type: text/plain
-->
{content}
```

메타 파싱: `<!--cliprecord-meta\n([\s\S]*?)-->\n([\s\S]*)` 정규식 사용

## 테스트

- 단위 테스트: `src/**/*.test.ts` (Node.js 내장 test runner)
- 실제 GitHub API 테스트는 환경변수 설정 후 `npm run test:integration`
- mock 없이 실제 API 호출로 테스트 (테스트용 private repo 사용 권장)

## 완료 기준

- [ ] `clipr push` 실행 시 클립보드 내용이 GitHub Issue로 생성됨
- [ ] `clipr pull` 실행 시 최신 이슈 내용이 클립보드에 복사됨
- [ ] `clipr list` 실행 시 최근 레코드 목록이 표 형식으로 출력됨
- [ ] `clipr config --set-token` 으로 토큰 저장됨
- [ ] gh CLI 없을 때 REST API로 자동 fallback됨
- [ ] `npm install -g .` 후 전역에서 `clipr` 명령 사용 가능
