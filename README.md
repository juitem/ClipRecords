# ClipRecords

GitHub Issues를 클립보드 저장소로 활용하여, 서로 다른 PC 간 클립보드 내용을 교환하는 시스템.

## 동작 방식

```
[PC A] ──push──▶ GitHub Issues ◀──pull── [PC B]
```

클립보드 내용을 GitHub Issue로 올리고, 다른 PC에서 해당 Issue를 가져와 클립보드에 복사.

## 구성 요소

| 도구 | 설명 |
|---|---|
| `cliprecords-cli/` | CLI 도구 (`clipr push/pull/list`) |
| `cliprecords-vscode/` | VSCode Extension (단축키 + Status bar) |
| `cliprecords-skill/` | Claude Code Skill (`/clipr push/pull/list`) |

## 전제 조건

- GitHub 계정 + Personal Access Token (`repo` 권한)
- 또는 `gh` CLI 설치 후 `gh auth login` 완료

## 문서

- [ARCHITECTURE.md](./ARCHITECTURE.md) — 전체 설계 및 GitHub Issues 구조
- [cliprecords-cli/SPEC.md](./cliprecords-cli/SPEC.md) — CLI 상세 스펙
- [cliprecords-vscode/SPEC.md](./cliprecords-vscode/SPEC.md) — VSCode Extension 상세 스펙
- [cliprecords-skill/SPEC.md](./cliprecords-skill/SPEC.md) — Claude Skill 상세 스펙
