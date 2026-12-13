# 08. 로드맵

각 Phase는 **독립 PR**로 진행하고, 완료 기준(Exit)을 만족해야 다음으로 넘어간다.
디자인은 그린필드, 기능/URL은 기존과 호환.

## Phase 0 — 동결 & 인벤토리

- [ ] `legacy-jekyll` 브랜치 + `pre-vite` 태그 생성
- [ ] `_site`에서 URL 목록 추출 → `docs/url-inventory.json` 고정
- [ ] 대표 페이지 스크린샷(홈/글/카테고리/앱/플레이어, 라이트/다크는 이후)
- [ ] 외부 연동 확인: GA, AdSense, utteranc.es, Search Console/Naver
- [ ] `docs/`의 열린 질문 확정

**Exit:** URL 인벤토리와 롤백 수단이 준비됨.

## Phase 1 — 스캐폴딩 & 기술 검증

- [ ] `pnpm init`, Vite + React + TS(strict) 구성
- [ ] `vite-react-ssg` 스파이크: 정적 라우트 3개(홈/글1/카테고리1) 프리렌더 확인
- [ ] 버전 호환 조합 확정(`vite-react-ssg` ↔ `react-router-dom` ↔ react)
- [ ] ESLint/Prettier, `typecheck`, `lint`, CI(PR) 구성
- [ ] 디자인 토큰 초안(`tokens.css`), 다크/라이트/시스템 스위치 동작

**Exit:** `pnpm build`로 3개 페이지가 실제 HTML로 생성되고 테마 전환이 동작.

## Phase 2 — 콘텐츠 파이프라인

- [ ] `scripts/content.ts`: frontmatter 파싱/검증, slug/permalink 계산
- [ ] Liquid shim(`relative_url`, `raw`), 이미지 참조 검증
- [ ] unified/rehype/Shiki 렌더, excerpt/readingTime/TOC/prev/next/related
- [ ] 카테고리 트리 계산, 앱/음악 manifest
- [ ] `src/generated` 타입 생성, 결정적 정렬
- [ ] `vitest` 단위 테스트(대표 글 10개 스냅샷)

**Exit:** 51개 글 + 카테고리 + 앱/음악 manifest가 오류 없이 생성됨.

## Phase 3 — 코어 UI (신규 디자인)

- [ ] `SiteHeader`, `MobileNav`, `ProfileCard`, `SidebarNav`, `Footer`
- [ ] `Home`(프로필 히어로 + 앱 + 최근 글 + 카테고리)
- [ ] `PostPage`(breadcrumbs, 메타, Prose, TOC, prev/next, related, 댓글 슬롯)
- [ ] `CategoryIndex`, `CategoryPage`(중첩)
- [ ] `Pagination`, `ThemeToggle`(Lucide), `CodeBlock` 복사 버튼
- [ ] 다크/라이트 양쪽 시각 검수, 반응형(모바일/태블릿/데스크톱)
- [ ] 접근성 1차 점검(키보드/포커스/대비)

**Exit:** 주요 화면이 신규 디자인으로 렌더되고 라이트/다크/시스템 모두 자연스러움.

## Phase 4 — 앱 & 플레이어

- [ ] `scripts/content.ts`에서 `_app` 프론트매터 제거 + `.gen/app` 스테이징
- [ ] static-copy로 `dist/app` 생성, `.html` + 디렉터리 인덱스 이중 경로
- [ ] `AppIndex`(카드 그리드, Lucide), `/app/<name>` 링크 동작 확인
- [ ] `Player` React 재구현(기능 동등)
- [ ] perpetual PWA/자산 무손실 복사 확인

**Exit:** 15개 노출 앱과 플레이어가 기존 경로에서 동작.

## Phase 5 — SEO / 피드 / 부가기능

- [ ] 페이지별 head(title/description/canonical/OG/Twitter/JSON-LD)
- [ ] `sitemap.xml`, `feed.xml`, `robots.txt`, `404.html`, `.nojekyll`
- [ ] GA4/AdSense/소유확인 메타 이식
- [ ] utteranc.es pathname 호환 확인
- [ ] `scripts/verify-urls.ts` + `linkinator` 게이트

**Exit:** `pnpm verify` 누락 0, 대표 페이지 메타/Lighthouse SEO 통과.

## Phase 6 — 배포 전환

- [ ] `deploy.yml` 추가, Pages Source를 GitHub Actions로 변경
- [ ] main push → 배포 성공, 커스텀 도메인 없음 확인
- [ ] 운영 URL 스모크 테스트(체크리스트)
- [ ] GA/AdSense 실데이터 수집 확인
- [ ] 문제 시 legacy 롤백 리허설

**Exit:** 운영 도메인에서 신규 사이트가 기존 URL을 모두 서비스.

## Phase 7 — 정리

- [ ] Jekyll 산출물/설정/스크립트 삭제([07](./07-build-and-deploy.md) 목록)
- [ ] `_config.yml` → `site.config.ts` 완전 이관
- [ ] 불필요 CSS/JS/CDN 제거(bootstrap-icons 포함)
- [ ] `README` 갱신(개발/빌드/배포 방법)
- [ ] 사후 회고, 열린 결정 종료

**Exit:** 저장소에 Jekyll 의존 0, `pnpm`만으로 개발/배포.

## 권장 PR 분할

1. `chore: scaffold pnpm+vite+react+ts`
2. `feat: content pipeline (md→html/manifest)`
3. `feat: design tokens + theme (system default)`
4. `feat: layout & home (greenfield UI)`
5. `feat: post & category pages`
6. `feat: apps static pipeline + app index`
7. `feat: player`
8. `feat: seo/feed/sitemap/404`
9. `ci: deploy to github pages`
10. `chore: remove jekyll legacy`
