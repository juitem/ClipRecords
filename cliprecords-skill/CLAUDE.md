# cliprecords-skill — Agent Development Guide

## 프로젝트 개요

GitHub Issues를 클립보드 저장소로 사용하는 Claude Code Skill.
`gh` CLI 기반으로 shell 명령어 중심 구현.
상세 스펙: `SPEC.md`
전체 아키텍처: `../ARCHITECTURE.md`

## 결과물

단일 파일: `clipr.md` (Claude Code slash command 파일)

## 개발 순서

1. **`clipr.md` 작성** — 핵심 결과물
   - frontmatter: `description` 필드
   - 각 action(push/pull/list)에 대한 명확한 지침
   - 환경 감지 로직 (OS별 클립보드 명령, 설정 파일 위치)
   - gh CLI 명령어 예시 포함

2. **설치 스크립트** (`install.sh`)
   - `clipr.md`를 `~/.claude/commands/` 또는 `.claude/commands/`에 복사
   - 라벨 초기화 (`gh label create`) 실행
   - 환경변수 설정 가이드 출력

3. **README.md** 작성
   - 설치 방법
   - 사용법 예시
   - 환경변수/설정 방법
   - 트러블슈팅

## clipr.md 작성 원칙

### 명확한 지침 제공
Claude Code가 읽고 즉시 실행할 수 있도록:
- 각 단계를 번호로 나열
- 실제 실행할 shell 명령어 예시 포함 (변수 치환 포함)
- 성공/실패 판단 기준 명시
- 플랫폼별 분기 명확히 기술

### 설정 읽기 순서
Claude Code는 아래 순서로 설정을 읽어야 함:
1. slash command 인수 (예: `/clipr push --device my-mac`)
2. 환경변수 (`CLIPRECORDS_OWNER`, `CLIPRECORDS_REPO`, `CLIPRECORDS_DEVICE`)
3. `~/.cliprecords/config.json` 파일
4. 기본값 (`repo: ClipRecords`, `device: $(hostname)`)

### 클립보드 명령 감지
```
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
fi
```

## install.sh 구조

```bash
#!/bin/bash
set -e

INSTALL_DIR="${1:-$HOME/.claude/commands}"
mkdir -p "$INSTALL_DIR"

echo "Installing clipr skill to $INSTALL_DIR/clipr.md..."
cp "$(dirname "$0")/clipr.md" "$INSTALL_DIR/clipr.md"

# 라벨 생성 (이미 있으면 무시)
if command -v gh &>/dev/null; then
  REPO="${CLIPRECORDS_OWNER:-juitem}/${CLIPRECORDS_REPO:-ClipRecords}"
  gh label create cliprecord --repo "$REPO" --color 0075ca ... 2>/dev/null || true
  gh label create text       --repo "$REPO" --color e4e669 ... 2>/dev/null || true
  gh label create image      --repo "$REPO" --color d93f0b ... 2>/dev/null || true
  gh label create file       --repo "$REPO" --color 0e8a16 ... 2>/dev/null || true
  echo "Labels created."
fi

echo ""
echo "Done! Add to ~/.zshrc or ~/.bashrc:"
echo "  export CLIPRECORDS_OWNER=your-github-username"
echo "  export CLIPRECORDS_REPO=ClipRecords"
echo "  export CLIPRECORDS_DEVICE=\$(hostname)"
```

## 테스트 방법

1. 환경변수 설정 후 Claude Code에서 `/clipr push` 실행
2. 다른 PC에서 `/clipr pull` 실행
3. GitHub Issues 페이지에서 이슈 생성/close 확인

수동 테스트 체크리스트:
- [ ] macOS에서 push → 이슈 생성 확인
- [ ] Linux에서 push → 이슈 생성 확인
- [ ] push 후 pull → 클립보드 내용 동일 확인
- [ ] list → 표 형식 출력 확인
- [ ] 환경변수 없이 config.json으로 설정 동작 확인

## 완료 기준

- [ ] `clipr.md` 파일이 Claude Code에서 slash command로 인식됨
- [ ] `/clipr push` 실행 시 클립보드 내용이 GitHub Issue로 생성됨
- [ ] `/clipr pull` 실행 시 최신 이슈 내용이 클립보드에 복사됨
- [ ] `/clipr list` 실행 시 최근 레코드 목록 표시됨
- [ ] `install.sh` 실행으로 한 번에 설치됨
- [ ] 설정 없이 실행 시 안내 메시지 출력됨
