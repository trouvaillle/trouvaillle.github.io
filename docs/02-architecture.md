# 02. 목표 아키텍처

## 1. 큰 그림

```
┌──────────────────────────────────────────────────────────────────┐
│  Content (기존 위치 유지)                                          │
│  _posts/**/*.md   category/*.md   _app/**   assets/**  contents/** │
└───────────────┬──────────────────────────────────────────────────┘
                │  build-time (Node/TS)
                ▼
┌──────────────────────────────────────────────────────────────────┐
│  scripts/content.ts  (pnpm content)                               │
│  - frontmatter 파싱/검증(gray-matter + zod)                        │
│  - Liquid shim 적용 (relative_url, raw)                            │
│  - Markdown → HTML (unified/remark/rehype + Shiki)                 │
│  - slug/date/permalink/TOC/excerpt/reading-time 계산               │
│  - 앱 HTML 프론트매터 제거 → .gen/app/** 스테이징                  │
│  - 출력: src/generated/content.json + types, .gen/app/**           │
└───────────────┬──────────────────────────────────────────────────┘
                │
                ▼
┌──────────────────────────────────────────────────────────────────┐
│  React + TypeScript app (src/)                                     │
│  Router routes = 글/카테고리/앱목록/홈/플레이어 (manifest에서 생성)│
└───────────────┬──────────────────────────────────────────────────┘
                │  pnpm build (vite build + SSG prerender)
                ▼
┌──────────────────────────────────────────────────────────────────┐
│  dist/  (사전 렌더링된 정적 HTML + 해시된 JS/CSS)                  │
│  index.html, <cat>/<slug>/index.html, category/**, app/**, ...     │
│  + static copy: assets/, contents/, app/<name>.html, feed.xml, ... │
└───────────────┬──────────────────────────────────────────────────┘
                │  GitHub Actions artifact
                ▼
           GitHub Pages
```

## 2. 왜 SSG인가 (SPA 금지)

- 기존 사이트는 모든 글/카테고리가 **정적 HTML**이다. 검색엔진 인덱스, 외부 백링크가 경로에 묶여 있다.
- utteranc.es는 `issue-term: pathname`이라 새 사이트도 **동일 pathname**이어야 기존 댓글 스레드가 이어진다.
- AdSense/GA는 페이지별 URL 로딩을 전제로 한다.
- GitHub Pages는 SPA rewrite/fallback을 지원하지 않는다(404.html 트릭은 SEO에 불리).
- 결론: React Router 라우트를 **빌드 시점에 HTML로 프리렌더**한 뒤 정적 배포한다. 브라우저에서는 하이드레이션.

### 도구 선택

| 후보 | 판단 |
| --- | --- |
| **`vite-react-ssg`** (권장) | React Router 기반, 라우트 목록으로 정적 HTML 생성. 설정 단순. Phase 1 스파이크로 확정 |
| Vike (`vite-plugin-ssr` 후속) | 강력하지만 규약이 많음. 대안 |
| Astro | 이상적이지만 사용자가 React+Vite 조합을 명시 |
| 순수 `react-dom/server` 커스텀 prerender | 제어는 좋지만 SSR 번들 로딩 등 구현 비용 큼 |

> Phase 1에서 글 1개/카테고리 1개/앱 목록을 `vite-react-ssg`로 프리렌더해 보고,
> 부적합하면 Vike로 전환한다. (라우트 정의는 동일하게 유지 가능)

## 3. 디렉터리 구조 (목표)

```
.
├─ docs/                       # 이 플랜 문서 (빌드에서 제외)
├─ _posts/                     # 기존 글 (유지)
├─ category/                   # 기존 카테고리 페이지 원본 (전환 후 삭제 가능)
├─ _app/                       # 기존 앱/게임 (유지, 정적 서빙)
├─ assets/                     # 기존 정적 자산 (유지, 정적 서빙)
├─ contents/                   # 글 첨부 이미지 (유지, 정적 서빙)
├─ scripts/
│  ├─ content.ts               # md/app 컴파일
│  ├─ postbuild.ts             # sitemap/feed/robots/.nojekyll
│  └─ verify-urls.ts           # URL 호환성 검증
├─ src/
│  ├─ main.tsx
│  ├─ App.tsx
│  ├─ routes.tsx               # 라우트 정의
│  ├─ generated/               # content.json, types (gitignore)
│  ├─ content/                 # manifest 로더/타입
│  ├─ components/              # Layout, Header, Sidebar, PostCard, TOC, ...
│  ├─ pages/                   # Home, Post, Category, Apps, Player, NotFound
│  ├─ styles/                  # tokens.css, global.css, markdown.css
│  └─ lib/                     # seo, format, reading-time
├─ public/                     # 소량 고정 파일(있으면)
├─ site.config.ts              # 사이트 메타/계정 ID (기존 _config.yml 대체)
├─ vite.config.ts
├─ tsconfig.json
├─ package.json
└─ pnpm-lock.yaml
```

- `_`로 시작하는 Jekyll 디렉터리를 그대로 두어 **글 작성 방식과 git 히스토리를 보존**한다.
- `src/generated/`와 `.gen/`, `dist/`, `public/`(생성 시)는 `.gitignore`.

## 4. 스택 (최소주의)

### 런타임 의존성 (클라이언트 번들, 5개 이내)

| 패키지 | 역할 | 비고 |
| --- | --- | --- |
| `react` / `react-dom` | UI | 최신 안정 버전 |
| `vite-react-ssg` | SSG + React Router 포함 | Phase 1에서 검증 |
| `react-router-dom` | 라우팅 | SSG 도구 호환 버전으로 고정 |
| `lucide-react` | 아이콘 | named import로 tree-shaking |

> 이 외 런타임 라이브러리를 추가하지 않는다. 상태관리(Redux/Zustand/Jotai), 데이터페칭(SWR/React Query),
> UI킷(MUI/Chakra/shadcn), CSS-in-JS(styled-components/emotion), 아이콘폰트, `lodash`, `moment`, `axios` 금지.

### 빌드타임 전용 (`devDependencies`, 클라이언트 번들 영향 0)

| 패키지 | 역할 |
| --- | --- |
| `vite`, `typescript` | 빌드/타입 |
| `gray-matter` | frontmatter 파싱 |
| `unified`, `remark-parse`, `remark-gfm`, `remark-rehype`, `rehype-raw`, `rehype-slug`, `rehype-stringify` | Markdown → HTML |
| `@shikijs/rehype`, `shiki` | 빌드타임 코드 하이라이트 |
| `zod` | frontmatter 스키마 검증 (빌드에서만) |
| `vite-plugin-static-copy` | 정적 자산 복사/서빙 |
| `vitest`, `eslint`, `prettier` | 테스트/품질 |

### 스타일

- **순수 CSS + CSS 변수(토큰) + CSS Modules**. Tailwind/CSS-in-JS/UI킷 없음.
- 최신 CSS 기능 활용: `color-scheme`, `clamp()` 기반 fluid type, `:has()`, container queries,
  `prefers-color-scheme`, `prefers-reduced-motion`, View Transitions(점진적 향상).
- 아이콘은 Lucide 선형(1.5–2px stroke) 아이콘만 사용. 이모지/아이콘폰트/혼합 아이콘 금지.

### 버전/유지보수 기준

- 후보 라이브러리는 GitHub stars, 최근 릴리스(12개월), 이슈 응답, 다운로드 추세를 확인 후 채택.
- `vite-react-ssg`/`react-router-dom`은 서로 호환되는 버전 조합을 Phase 1 스파이크에서 확정하고 lockfile로 고정.
- 메이저 업그레이드는 별도 PR. 자동 dependency bot은 patch/minor만.

## 4.1 코드 스타일 (깔끔함의 기준)

- TypeScript `strict: true`, `any` 금지(불가피하면 사유 주석 + `unknown` 우선).
- 함수/컴포넌트는 **named export**, 파일당 하나의 주요 컴포넌트.
- 폴더는 기능 기준(`pages/`, `components/`, `lib/`) + 스타일은 컴포넌트와 같은 위치(`*.module.css`).
- 데이터는 빌드타임 manifest에서 직접 import. **런타임 fetch/useEffect 데이터 로딩 금지**.
- 파생 가능한 상태는 저장하지 않는다(useState 최소화, `useMemo` 남용 금지).
- 조건부 클래스는 의존성 없이 템플릿 문자열 또는 3줄 유틸로 처리.
- 접근성: 시맨틱 태그, 키보드 내비게이션, `aria-*`, 포커스 링, 대비 4.5:1.
- 포맷은 Prettier, 린트는 ESLint(또는 Biome 단일 도구), CI에서 `typecheck`+`lint` 필수.


## 5. `site.config.ts` (기존 `_config.yml` 대체)

```ts
export const site = {
  url: "https://trouvaillle.github.io",
  base: "/",
  title: "Trouvaillle log.",
  description: "All about code",
  author: {
    name: "Trouvaillle",
    bio: "Back-end developer",
    location: "Seoul, Korea",
    github: "https://github.com/trouvaillle",
  },
  analytics: { ga4: "G-3VSF418X77" },
  adsense: { client: "ca-pub-7824775648651112" },
  comments: {
    provider: "utterances",
    repo: "trouvaillle/trouvaillle.github.io",
    issueTerm: "pathname",
    theme: "github-dark",
  },
  verification: {
    google: "Up4NMaytjs0u212Seq63B4_XdJdBWrvUOVROrWpg5cc",
    naver: "ca101c91aa6dd3f888eefb8a4894a628c9c75ff4",
  },
  pagination: { perPage: 10 },
  dateFormat: "yyyy-MM-dd",
} as const;
```

## 6. 빌드 파이프라인 (순서 고정)

```
pnpm content      # 1) md/app → src/generated/**, .gen/app/**
pnpm build        # 2) content 2-1) + vite build + SSG prerender → dist/
pnpm site:postbuild    # 3) sitemap.xml, feed.xml, robots.txt, .nojekyll, 정적 검증 보정
pnpm verify       # 4) URL 인벤토리 diff + 링크 검사
```

- `pnpm build`가 `content`/`postbuild`를 내부에서 호출하도록 묶는다.
- `pnpm dev`는 `content --watch` 후 Vite dev 서버(정적 자산은 plugin이 서빙).
- SSG 프리렌더 대상 라우트는 `content.json`에서 결정적으로 생성한다.

## 7. 런타임 성능 원칙

- 글 본문 HTML은 빌드타임 생성 → 클라이언트 번들에 마크다운 파서/하이라이터 포함하지 않음.
- 코드 하이라이트 CSS는 Shiki 테마를 정적 CSS로 1회 생성.
- 큰 음악/영상/이미지는 번들 import 금지, `/assets/...` URL로 서빙.
- 폰트는 가변/서브셋, `font-display: swap`, preload 최소화.
- 앱 HTML은 별도 문서로 로드(메인 번들과 분리).
