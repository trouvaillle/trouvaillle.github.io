# trouvaillle.github.io 재구축 플랜

Jekyll(minimal-mistakes/minima 잔재) 기반 사이트를 **pnpm + Vite + React + TypeScript** 기반의
modern / flat / professional(developer's profile) 사이트로 재구축하기 위한 문서 모음.

## TL;DR

- 콘텐츠는 지금 위치(`_posts`, `category`, `_app`, `assets`, `contents`)에 그대로 두고,
  **Node 빌드 스크립트가 Markdown을 미리 컴파일**한다.
- 결과물은 **SSG + SPA 하이브리드**로 만든다. 알려진 모든 경로는 정적 HTML로 prerender하고,
  하이드레이션 후에는 SPA처럼 즉시 전환한다. 기존 URL / SEO / 댓글(utteranc.es) / 광고(AdSense)
  / 애널리틱스가 경로(pathname) 기반이므로 정적 HTML 호환이 필수다.
- 배포 위치는 **사용자 루트 사이트** `https://trouvaillle.github.io/` 다. 서브패스가 없으므로
  `base = "/"`, `basename = "/"`, 404 fallback의 `pathSegmentsToKeep = 0` 이다.
- **UX/UI는 기존 유산을 버리고 완전 신규(그린필드)로 설계한다.** 기존 레이아웃/컴포넌트/CSS는
  참고하지 않으며, 보존 대상은 콘텐츠·URL·외부 연동뿐이다.
- 아이콘은 **Lucide (`lucide-react`)** 로 통일한다. bootstrap-icons CDN은 제거.
- 게임/앱(`_app/**`)은 **당장 React로 재작성하지 않는다.** 프론트매터만 제거한 정적 HTML로
  기존 경로에 그대로 배포하고, 목록/소개만 React로 관리한다.
- 배포는 GitHub Pages의 "Deploy from a branch(Jekyll)"에서 **GitHub Actions 아티팩트 배포**로 전환한다.
- 기존 `_site` URL 인벤토리와 새 `dist`를 자동 비교하는 검증 스크립트로 하위 호환성을 보증한다.

## 핵심 결정

| 항목 | 결정 | 이유 |
| --- | --- | --- |
| 렌더링 | **SSG + SPA 하이브리드** (+ 404 fallback) | 초기 HTML/SEO는 prerender, 전환은 SPA |
| SSG 도구 | `vite-react-ssg` 1순위, Vike 대안 | React Router 라우트를 그대로 정적 HTML로 생성 |
| 콘텐츠 소스 | 기존 `_posts/**` 유지 | 무편집 마이그레이션, 작성 습관 유지 |
| Markdown | `unified`(remark/rehype) + `rehype-raw` + Shiki | 기존 raw HTML/코드블록/GFM 수용, 빌드타임 하이라이트 |
| Liquid | 최소 shim만 제공 (`relative_url`, `raw`) | 62곳의 Liquid 이미지 경로를 글 수정 없이 처리 |
| 테마/스타일 | CSS 변수 기반 자체 디자인 시스템 (신규) | 기존 UI 유산 폐기, modern/flat/professional |
| 아이콘 | Lucide (`lucide-react`) | 일관된 선형 아이콘, tree-shaking |
| 앱 | 정적 HTML 유지 (React 미전환) | 17개 앱의 WebGL/Worker/CDN 의존성 보존 |
| 배포 | GitHub Actions → Pages | Vite 빌드 산출물 배포, Jekyll 자동 빌드 중단 |
| 패키지 매니저 | pnpm | lockfile 고정, 빠른 CI |
| 의존성 | **최소주의 + 검증된 라이브러리만** | stars/유지보수/유지비 기준, UI 프레임워크 없음 |
| 정적 자산 | `vite-plugin-static-copy` | 114MB 자산을 번들에 넣지 않고 그대로 서빙 |

### 의존성 원칙

- **런타임 의존성은 5개 이내**를 목표로 한다: `react`, `react-dom`, `react-router-dom`,
  `vite-react-ssg`, `lucide-react`. (SSG 도구가 React Router를 포함)
- 상태관리/데이터페칭/UI킷/CSS-in-JS/아이콘폰트/유틸 모음(lodash, moment, axios) **도입 금지**.
- 모든 추가 의존성은 아래를 만족해야 한다:
  - 최근 12개월 내 릴리스, 활발한 이슈 대응, 명확한 라이선스, 번들 영향 설명 가능.
  - 대안(직접 구현) 대비 유지비 이득이 명확할 것. 빌드타임 전용이면 클라이언트 번들 영향 0.
- 빌드타임 전용 의존성(`unified` 계열, `gray-matter`, `shiki`, `zod`, `vite-plugin-static-copy`)은
  `devDependencies`에 두고 런타임 번들에 포함하지 않는다.
- 버전은 `pnpm-lock.yaml`으로 고정하고, 업그레이드는 PR 단위로 분리한다.

## 문서 인덱스

| 문서 | 내용 |
| --- | --- |
| [01-inventory.md](./01-inventory.md) | 현행 자산/URL/의존성 인벤토리, 폐기·보존 목록 |
| [02-architecture.md](./02-architecture.md) | 목표 아키텍처, 디렉터리, 스택, 빌드 파이프라인 |
| [03-content-pipeline.md](./03-content-pipeline.md) | Markdown/Liquid/frontmatter 컴파일 설계 |
| [04-routing-and-compatibility.md](./04-routing-and-compatibility.md) | URL 매핑, 하위 호환, SEO/피드/사이트맵 |
| [05-design-system.md](./05-design-system.md) | modern + flat + professional 디자인 시스템 |
| [06-apps.md](./06-apps.md) | `_app` 게임/앱 처리 전략과 인벤토리 |
| [07-build-and-deploy.md](./07-build-and-deploy.md) | 스크립트, 정적 자산, GitHub Actions 전환 |
| [08-roadmap.md](./08-roadmap.md) | 단계별 마일스톤과 완료 기준 |
| [09-risks-and-open-questions.md](./09-risks-and-open-questions.md) | 리스크, 결정 필요 사항, 비목표 |
| [10-build-performance.md](./10-build-performance.md) | 빌드 구간 측정, 캐시/병렬화, 이 환경의 지연 |
| [11-design-review.md](./11-design-review.md) | 비판적 디자인 리뷰와 채택한 수정 |

## 하위 호환성 원칙 (절대 조건)

0. **디자인/UX는 신규다.** 기존 레이아웃·컴포넌트·CSS·아이콘 체계를 계승하지 않는다.
1. 기존에 공개된 **모든 글 URL**(`/<category>/<slug>/`, `/study/<series>/<slug>/`)은 200으로 응답한다.
2. `/category/`, `/category/<cat>/`, `/category/study/<series>/`, `/app/`, `/app/<name>`, `/player/`,
   `/page2/`~`/page5/` 경로를 유지한다.
3. `/feed.xml`, `/sitemap.xml`, `/robots.txt`, `googleacf4b0f40f4c4953.html`, `/favicon.png` 유지.
4. 글 본문의 원본 HTML/Liquid 이미지 경로/MathJax 수식이 깨지지 않는다.
5. utteranc.es 댓글 스레드가 기존 글과 동일한 `issue-term`(pathname)으로 연결된다.
6. GA4(`G-3VSF418X77`), AdSense(`ca-pub-7824775648651112`), Google/Naver 소유확인 메타 유지.

## 권장 실행 순서

```
Phase 0  동결/인벤토리   _site 기준 URL 목록·스크린샷 고정, legacy 브랜치/tag
Phase 1  스캐폴딩       pnpm+vite+react+ts, CI, 디자인 토큰 뼈대
Phase 2  콘텐츠 파이프라인  md → manifest/HTML, Liquid shim, 검증
Phase 3  코어 UI        레이아웃/홈/카테고리/포스트
Phase 4  앱/플레이어    정적 앱 복사, /app 목록, /player React화
Phase 5  SEO/부가기능   sitemap/feed/OG/JSON-LD/댓글/애널리틱스
Phase 6  배포 전환      Actions→Pages, URL diff 통과 후 스위치
Phase 7  정리           Jekyll 산출물/설정/스크립트 제거
```

상세는 [08-roadmap.md](./08-roadmap.md) 참고.

## 성공 기준

- `scripts/verify-urls`가 기존 `_site` 인벤토리 대비 **누락 0건**.
- Lighthouse(모바일) Performance/Accessibility/Best Practices/SEO 각 90+.
- JS 번들(초기) gzip < 180KB, 폰트는 서브셋/가변 폰트 사용.
- 런타임 의존성 5개 이내, 클라이언트 번들에 마크다운/하이라이터/UI킷 미포함.
- 글 작성자는 기존과 동일하게 `_posts/YYYY-MM-DD-slug.md`만 추가하면 배포된다.
- `pnpm build` 단일 명령으로 `dist/`에 배포 가능한 산출물이 생성된다.
