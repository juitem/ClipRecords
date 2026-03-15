# ClipRecords — Agent Development Guide

## 프로젝트 개요

GitHub Issues를 클립보드 저장소로 사용하여, 서로 다른 PC 간 클립보드 내용을 교환하는 시스템.

- **Repository**: `juitem/ClipRecords` (GitHub Issues를 데이터 저장소로 활용)
- **아키텍처 문서**: `ARCHITECTURE.md`

## 하위 프로젝트

| 프로젝트 | 폴더 | 설명 | 개발 가이드 |
|---|---|---|---|
| CLI Tool | `cliprecords-cli/` | `clipr push/pull/list/config` 명령 | `cliprecords-cli/CLAUDE.md` |
| VSCode Extension | `cliprecords-vscode/` | 단축키 + Status bar + QuickPick | `cliprecords-vscode/CLAUDE.md` |
| Claude Skill | `cliprecords-skill/` | `/clipr push/pull/list` slash command | `cliprecords-skill/CLAUDE.md` |

## 개발 시작 방법

각 하위 프로젝트는 독립적으로 개발 가능. 개발 시작 전 반드시 해당 폴더의 CLAUDE.md와 SPEC.md를 읽어야 함.

### 1. CLI 먼저 개발 (권장 순서)
```
cd cliprecords-cli/
# CLAUDE.md + SPEC.md 읽고 개발 시작
```

### 2. Skill 개발 (단순, 빠름)
```
cd cliprecords-skill/
# CLAUDE.md + SPEC.md 읽고 clipr.md 작성
```

### 3. VSCode Extension 개발 (가장 복잡)
```
cd cliprecords-vscode/
# CLAUDE.md + SPEC.md 읽고 개발 시작
```

## GitHub Issues 공통 규칙

- 라벨: `cliprecord` (필수), `text`/`image`/`file` (콘텐츠 타입)
- Issue title: `[ClipRecord] {device} @ {ISO8601}`
- Issue body: `<!--cliprecord-meta ... -->` 블록 + 콘텐츠
- push 시 기존 open 이슈 close (기본 동작)

## 공통 설정

```json
{
  "token": "ghp_...",
  "owner": "juitem",
  "repo": "ClipRecords",
  "device": "mac-studio",
  "maxRecords": 50,
  "autoCloseOld": true,
  "useGhCli": false
}
```

위치: `~/.cliprecords/config.json`

환경변수로 override:
- `CLIPRECORDS_TOKEN`
- `CLIPRECORDS_OWNER`
- `CLIPRECORDS_REPO`
- `CLIPRECORDS_DEVICE`

## 금지 사항

- 클립보드 내용(토큰, 패스워드 포함 가능)을 로그에 출력 금지
- GitHub PAT를 설정 파일의 일반 필드에 저장 금지 (VSCode: SecretStorage 사용)
- 이슈 본문 최대 65536자 (GitHub API 제한) 초과 시 오류 처리 필요
