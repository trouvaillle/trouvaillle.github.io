# trouvaillle.github.io

https://trouvaillle.github.io

pnpm + Vite + React 기반의 개인 블로그. 글과 앱은 빌드 시점에 정적 HTML로 프리렌더되어
GitHub Pages에 그대로 배포됩니다.

## 요구 사항

- Node.js 20.19+ (권장 22)
- pnpm 12

## 시작하기

```sh
pnpm install
pnpm content   # _posts/_app → src/generated/**, stage/**
pnpm dev       # http://localhost:5173
```

## 빌드 / 검증

```sh
./build.sh               # install + content + typecheck + build + verify
./build.sh --no-install  # 설치를 건너뛰고 빌드만

pnpm build               # content + SSG 프리렌더 + postbuild
pnpm verify              # docs/url-inventory.json 대비 URL 누락 검사
pnpm typecheck
pnpm clean               # dist/stage/src/generated 제거
```

산출물은 `dist/` 이며, 그대로 GitHub Pages에 배포됩니다.

## 글 작성

`_posts/YYYY-MM-DD-slug.md` 를 추가하면 됩니다.

```yaml
---
layout: post
title: "글 제목"
date: 2026-01-01 12:00:00 +0900
categories: tip        # 공백 구분, 중첩 가능: "study ai-engineering"
comments: true
visible: true          # false면 목록/사이트맵에서 제외되고 URL만 유지
---
```

- URL: `/<categories>/<slug>/`
- 본문의 `{{ "/assets/..." | relative_url }}` 는 빌드 시 자동 치환됩니다.
- 코드 하이라이트(Shiki), GFM 표, raw HTML, MathJax 수식을 지원합니다.

## 구조

```
_posts/        글 원본 (Markdown)
_app/          정적 앱/게임 + Vite 하위 앱 (app-meta.json이 있으면 content 단계에서 빌드)
assets/        이미지·음악·게임 자산
contents/      글 첨부 이미지
scripts/       content / postbuild / verify
src/
  components/  UI 컴포넌트
  pages/       홈·글·카테고리·앱·플레이어·404
  content/     빌드 매니페스트 로더/타입
  styles/      tokens / global / markdown
  generated/   빌드 산출물 (gitignore)
stage/         앱 정적 스테이징 (gitignore)
docs/          마이그레이션 문서와 url-inventory.json
build.sh       로컬/CI 공통 빌드 스크립트
```

## 배포

`.github/workflows/deploy.yml` 이 `main` push마다 `dist/` 를 Pages 아티팩트로 배포합니다.

- 저장소 Settings → Pages → Source 는 **GitHub Actions** 여야 합니다.
- Source를 "Deploy from a branch"로 되돌리면 GitHub가 Jekyll로 `index.html`을 그대로 서빙해
  사이트가 동작하지 않습니다.

## 커밋 훅

```sh
pnpm hooks:install   # git config core.hooksPath .githooks
```

`commit-msg` 훅이 커밋 메시지에 codebuff, opencode, claude, codex, gemini, antigravity 등
AI 코딩 도구 문구가 있으면 커밋을 중단하고 수정 방법을 안내합니다.
한 번만 우회하려면 `SKIP_AGENT_TRAILER_CHECK=1 git commit ...` 을 사용합니다.
