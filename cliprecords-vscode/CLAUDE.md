# cliprecords-vscode — Agent Development Guide

## 프로젝트 개요

GitHub Issues를 클립보드 저장소로 사용하는 VSCode Extension.
상세 스펙: `SPEC.md`
전체 아키텍처: `../ARCHITECTURE.md`

## 개발 순서

1. **프로젝트 초기화**
   - `yo code` 없이 수동으로 `package.json` 작성
   - `tsconfig.json`: `"module": "commonjs"`, `"outDir": "dist"`
   - devDependency: `@types/vscode`, `typescript`, `esbuild`, `@vscode/vsce`
   - `.vscodeignore` 작성

2. **package.json contributes 정의**
   - commands 4개 등록
   - configuration 5개 설정값 등록
   - keybindings 등록
   - activationEvents: `onStartupFinished`

3. **설정 모듈** (`src/config/index.ts`)
   - `vscode.workspace.getConfiguration('cliprecords')` 래핑
   - `context.secrets` 래핑 (토큰 저장/조회)
   - 설정 미완료 감지 → configure 명령 유도

4. **GitHub 클라이언트** (`src/github/client.ts`)
   - Node.js `https` 모듈 사용 (VSCode extension은 fetch 미보장)
   - 또는 `vscode` 환경에서는 global fetch 사용 가능 (VSCode 1.85+)
   - SPEC.md의 GitHubClient 인터페이스 구현

5. **Status Bar** (`src/statusbar/index.ts`)
   - `vscode.window.createStatusBarItem` 생성
   - `setText(state: 'idle' | 'pushing' | 'pulling' | 'success' | 'error')` 메서드
   - 성공/오류 상태는 3초 후 idle로 자동 복원

6. **명령 구현** (`src/commands/`)
   - `push.ts`: 클립보드 읽기 → GitHub Issue 생성 → statusbar 업데이트
   - `pull.ts`: 이슈 조회 → 클립보드 쓰기 → statusbar 업데이트
   - `list.ts`: QuickPick으로 이슈 목록 → 선택 시 클립보드 복사
   - `configure.ts`: 순차 InputBox → secrets + settings 저장

7. **Extension 진입점** (`src/extension.ts`)
   - `activate`: 명령 등록, statusbar 생성
   - `deactivate`: 정리

8. **빌드**
   - `esbuild.js` 작성: `bundle: true`, `platform: 'node'`, `external: ['vscode']`
   - `npm run compile`: esbuild 번들
   - `npm run package`: vsce package

## 코딩 규칙

- VSCode API 패턴 준수: `vscode.window.showInformationMessage` 등
- extension context는 `src/extension.ts`에서 각 모듈에 주입
- `async/await` 사용, Promise 체이닝 금지
- 오류는 반드시 `vscode.window.showErrorMessage`로 사용자에게 표시
- secrets (토큰)는 절대 configuration에 저장하지 말고 `context.secrets` 사용

## HTTPS 요청 패턴 (Node.js https 모듈)

```typescript
import * as https from 'https'

function httpsRequest(options: https.RequestOptions, body?: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`))
        } else {
          resolve(JSON.parse(data))
        }
      })
    })
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}
```

## QuickPick 패턴 (list 명령)

```typescript
const items = issues.map(issue => ({
  label: `$(issue-opened) #${issue.number}`,
  description: `${meta.device} @ ${formatDate(issue.createdAt)}`,
  detail: issue.body.slice(0, 100),
  issue,
}))
const selected = await vscode.window.showQuickPick(items, {
  title: 'ClipRecords — Select to copy',
  matchOnDescription: true,
  matchOnDetail: true,
})
```

## 테스트

- VSCode Extension Test: `@vscode/test-cli` 사용
- 핵심 로직(github client, issue parser)은 VSCode API 없이 단위 테스트 가능
- Extension 통합 테스트: `npm run test`

## 완료 기준

- [ ] `Ctrl+Alt+C P` 단축키로 push 실행됨
- [ ] `Ctrl+Alt+C L` 단축키로 pull 실행됨
- [ ] Status bar에 ClipRecords 아이콘 표시
- [ ] push/pull 중 스피너 표시, 완료 후 피드백 표시
- [ ] `ClipRecords: List Records`로 QuickPick 이슈 선택 가능
- [ ] 토큰이 SecretStorage에 안전하게 저장됨
- [ ] `.vsix` 파일로 패키징 가능
- [ ] `code --install-extension cliprecords-vscode-*.vsix` 로 설치됨
