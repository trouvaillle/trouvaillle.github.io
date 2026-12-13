# 07. 빌드 & 배포

## 1. pnpm 스크립트

```jsonc
{
  "scripts": {
    "content": "tsx scripts/content.ts",
    "content:watch": "tsx scripts/content.ts --watch",
    "dev": "pnpm content && vite",
    "build": "pnpm content && vite build && pnpm postbuild",
    "postbuild": "tsx scripts/postbuild.ts",
    "preview": "vite preview",
    "verify": "tsx scripts/verify-urls.ts",
    "typecheck": "tsc --noEmit",
    "lint": "eslint .",
    "format": "prettier --write ."
  }
}
```

- `tsx`(또는 `vite-node`)로 Node 스크립트를 TS로 실행. 빌드타임 전용.
- `dev`는 콘텐츠 1회 컴파일 후 Vite. 작성 중 반영은 `content:watch`를 병행하거나 Vite 플러그인으로 통합.
- CI/로컬 동일 명령(`pnpm build`)을 사용한다.

## 2. Vite 설정 (요지)

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { ssgOptions } from "vite-react-ssg";

export default defineConfig({
  base: "/",
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: ".gen/app", dest: "." },      // → dist/app/**
        { src: "assets", dest: "." },        // → dist/assets/**
        { src: "contents", dest: "." },      // → dist/contents/**
        { src: "favicon.png", dest: "." },
        { src: "robots.txt", dest: "." },
        { src: "googleacf4b0f40f4c4953.html", dest: "." },
      ],
    }),
  ],
  ssgOptions: ssgOptions({ /* entry, includedRoutes 등 */ }),
  build: { outDir: "dist", assetsInlineLimit: 4096 },
});
```

- `publicDir: false`로 두고 정적 자산은 모두 static-copy로 명시(루트 전체가 public이 되는 사고 방지).
- `dist`는 `.gitignore`.
- 대용량(`assets/music`)은 복사 비용이 있으므로 CI 캐시/증분 복사 고려. 번들 import 금지.
- `docs/`, `_posts/`, `_app/` 원본은 번들 입력이 아니다(스크립트가 필요한 것만 읽음).

## 3. postbuild 산출물

| 파일 | 생성 방식 |
| --- | --- |
| `sitemap.xml` | `content.json`의 공개 글/카테고리 + 고정 페이지. trailing slash 유지 |
| `feed.xml` | 최신 공개 글 Atom. 기존 `/feed.xml` 경로 유지 |
| `robots.txt` | 기존 내용 유지(정적 복사) 또는 production URL로 재생성 |
| `404.html` | SSG NotFound 라우트(신규 디자인). 필요 시 SPA fallback으로 `index.html` 복사 |
| `.nojekyll` | 빈 파일. GitHub Pages의 Jekyll 처리 방지 |
| `pageN/index.html` | SSG 라우트로 생성 |
| 앱 별칭 | `app/<name>/index.html` (+ `.html`) 존재 보장 |
| `verify`용 인벤토리 | `dist` 스캔 결과를 비교 |

- `404.html`은 GitHub Pages 사용자 사이트에서 자동 사용된다.
- 배포는 **루트 사용자 사이트** `https://trouvaillle.github.io/` → `base: "/"`, `basename: "/"`.
  SPA fallback을 쓰는 경우 `pathSegmentsToKeep = 0`.
- canonical/OG 절대 URL은 `site.config.ts`의 `url` 사용.

## 4. 정적 자산 / gitignore

```gitignore
node_modules/
dist/
public/
.gen/
src/generated/
.cache/
.DS_Store
# 기존 Jekyll (Phase 7에서 삭제)
_site/
.jekyll-cache/
.sass-cache/
.bundle/
vendor/
```

- `public/`는 사용하지 않거나 소량 고정 파일만. 정적 복사 대상과 혼동 금지.
- `assets/`가 매우 크다(약 114MB). 리포 용량/체크아웃 시간을 고려:
  - 우선 그대로 유지. 필요 시 Git LFS 또는 외부 CDN/오브젝트 스토리지로 분리(별도 결정).
  - CI에서는 shallow clone + 캐시.

## 5. GitHub Actions 배포

GitHub Pages 사용자 사이트이므로 **Settings → Pages → Source: GitHub Actions** 로 전환한다
(기존 "Deploy from a branch"가 Jekyll로 자동 빌드하던 것을 중단).

`.github/workflows/deploy.yml` (요지):

```yaml
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 9 }
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm lint
      - run: pnpm build
      - run: pnpm verify
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

- 빌드 실패/URL 검증 실패 시 배포하지 않는다.
- `pnpm install --frozen-lockfile`로 재현성 보장.
- PR에서는 build + verify만 수행(배포 job은 main push에서만).

## 6. Jekyll 설정 정리 (Phase 7)

삭제 대상:

- `Gemfile`, `Gemfile.lock`, `.bundle/`, `_site/`, `.jekyll-cache/`, `.sass-cache/`
- `_config.yml` (대체: `site.config.ts`)
- `_layouts/`, `_includes/`, `_data/`
- `install.sh`, `install.cmd`, `serve.sh`, `serve.cmd`
- `category/*.md`의 Jekyll frontmatter
- `assets/css/style.scss`, `home.scss`, `article.scss`, `syntax.css`
- bootstrap-icons CDN 링크

유지:

- `_posts/**`, `_app/**`, `assets/**`(음악/이미지/게임 자산), `contents/**`
- `favicon.png`, `robots.txt`, `googleacf4b0f40f4c4953.html`

## 7. CodeQL / CI 정리

- 현재 `.github/workflows/codeql.yml`은 브랜치가 `master`로 되어 있으나 실제 기본 브랜치는 `main`.
  → `main`으로 수정(또는 `[main, master]`).
- CodeQL languages `javascript-typescript`로 갱신, 액션 버전 최신화(`v3`).
- 선택: `ci.yml`에서 `pnpm build`, `verify`, `vitest`를 PR 게이트로.

## 8. 롤백 전략

- 전환 직전 `legacy-jekyll` 브랜치와 태그(`pre-vite`)를 남긴다.
- Pages 소스를 잠시 되돌리면 기존 Jekyll 배포로 복구 가능(설정 변경만).
- 새 배포는 이전 artifact가 아니라 커밋 기준이므로, 문제 시 revert 후 재배포.

## 9. 배포 전 체크리스트

- [ ] `pnpm build` 성공, `pnpm verify` 누락 0
- [ ] `/`, `/tip/jekyll/`, `/study/kuar/ch01-introduction/`, `/category/study/ai-engineering/`,
      `/app/`, `/app/tetris`, `/app/perpetual/`, `/player/` 200
- [ ] `/feed.xml`, `/sitemap.xml`, `/robots.txt`, `/googleacf4b0f40f4c4953.html` 200
- [ ] utteranc.es 댓글 로드(대표 글 2–3개)
- [ ] GA/AdSense 로드, 콘솔 에러 없음
- [ ] 다크/라이트/시스템 모드, 모바일 내비, 키보드 포커스 확인
- [ ] Lighthouse 목표 충족
