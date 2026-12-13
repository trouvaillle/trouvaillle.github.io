# 05. 디자인 시스템 (그린필드)

기존 레이아웃/컴포넌트/CSS/아이콘 체계는 **계승하지 않는다.** 목표는
**modern · flat · professional (developer's profile)** 이다. 기능 외형은 전부 새로 설계한다.

## 1. 디자인 원칙

1. **Flat first** — 그림자/그라디언트/글로시 효과 없음. 깊이는 1px 보더와 배경 명도차로만.
2. **Monotone base + 최소 액센트** — black/grey/white가 기본. navy/blue/sky blue를 소량만.
3. **Typography-led** — 장식 대신 위계(크기/굵기/자간/행간)로 정보를 구조화.
4. **Developer profile** — 사람이 먼저 보이는 히어로(이름/역할/위치/링크), 그다음 작업물(앱/글).
5. **Content over chrome** — 읽기 화면에서 UI는 물러난다. 보더/구분선 최소, 본문 폭 65–75ch.
6. **Quiet motion** — 120–160ms, 상태 변화만. reduced-motion 존중.
7. **One icon language** — Lucide 선형 아이콘만, 1.5–2px stroke, 라벨과 함께.
8. **Accessible by default** — 시맨틱, 키보드, 대비 4.5:1, 포커스 링 명확.

## 2. 컬러: Monotone + Navy/Blue/Sky

- 베이스는 무채색. 액센트는 **blue 계열 1계열**만 사용(네이비=강조 텍스트/브랜드, 블루=주 액션,
  스카이=다크 모드 하이라이트/포커스).
- 상태색은 최소: error만 붉은색 1개. success/warning은 기본 미도입.

```css
/* tokens.css */
:root {
  color-scheme: light dark;

  /* base (light) */
  --bg: #ffffff;
  --bg-subtle: #f6f7f9;
  --bg-inset: #f0f2f5;
  --fg: #0b0d10;
  --fg-muted: #4b5563;
  --fg-subtle: #8b949e;
  --border: #e5e7eb;
  --border-strong: #d1d5db;

  /* accent (blue family only) */
  --navy: #1e3a8a;
  --accent: #2563eb;        /* navy→blue */
  --accent-hover: #1d4ed8;
  --accent-fg: #ffffff;
  --sky: #0ea5e9;
  --link: var(--accent);
  --selection: #dbeafe;

  /* code */
  --code-bg: #0b0d10;
  --code-fg: #e6edf3;
  --inline-code-bg: #f0f2f5;

  /* effects */
  --focus-ring: 0 0 0 3px rgb(37 99 235 / 0.35);
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 10px;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0b0d10;
    --bg-subtle: #111418;
    --bg-inset: #161a1f;
    --fg: #e6edf3;
    --fg-muted: #9aa4af;
    --fg-subtle: #6b7480;
    --border: #222831;
    --border-strong: #2f3742;

    --navy: #93b4ff;
    --accent: #60a5fa;
    --accent-hover: #93c5fd;
    --accent-fg: #0b0d10;
    --sky: #7dd3fc;
    --link: var(--accent);
    --selection: #1e3a8a55;

    --code-bg: #0f1216;
    --code-fg: #e6edf3;
    --inline-code-bg: #161a1f;

    --focus-ring: 0 0 0 3px rgb(96 165 250 / 0.4);
  }
}
```

> 규칙: 새 색을 만들지 말고 위 토큰만 사용. 액센트를 넓은 면적(배경 전체)에 칠하지 않는다.
> 버튼/링크/포커스/작은 배지에만.

## 3. 다크/라이트 모드

- **기본값은 시스템 설정**(`prefers-color-scheme`). 별도 저장값이 없으면 시스템을 따른다.
- 토글은 3-상태: `system → light → dark → system` (Lucide `Monitor`, `Sun`, `Moon`).
- 오버라이드는 `localStorage.theme = 'light' | 'dark'`에만 저장. `system`이면 키 제거.
- FOUC 방지를 위해 `<head>`에 **인라인 스크립트**로 첫 페인트 전에 `html[data-theme]`를 설정.

```html
<script>
  (function () {
    try {
      var t = localStorage.getItem("theme");
      if (t === "light" || t === "dark") {
        document.documentElement.dataset.theme = t;
        document.documentElement.style.colorScheme = t;
      }
    } catch (e) {}
  })();
</script>
```

```css
/* 명시 오버라이드가 시스템을 이긴다 */
:root[data-theme="light"] { color-scheme: light; /* light 토큰 재적용 */ }
:root[data-theme="dark"]  { color-scheme: dark;  /* dark 토큰 재적용 */ }
```

- 토큰 정의는 `@media`와 `[data-theme]` 양쪽에서 동일 값을 쓰도록 CSS 커스텀 프로퍼티 세트를
  한 곳(`theme-light`/`theme-dark`)에 두고 참조하는 방식으로 중복을 줄인다.
- 토글 버튼은 `aria-label`(예: "테마: 시스템")과 현재 상태 텍스트를 제공.

## 4. 타이포그래피

| 용도 | 폰트 | 비고 |
| --- | --- | --- |
| 본문/UI | **Pretendard Variable** (한글) + Inter (라틴) | 시스템 폰트 폴백 |
| 코드/메타 | **JetBrains Mono** | 날짜·태그·코드 |
| 디스플레이 | 본문과 동일 계열, 큰 사이즈/타이트 자간 | 별도 폰트 금지 |

- 폰트는 self-host WOFF2(서브셋) 우선, 불가 시 Pretendard CDN + `preconnect`.
- Scale (fluid, `clamp`):

```css
--text-xs: 0.75rem;
--text-sm: 0.875rem;
--text-base: 1rem;
--text-lg: 1.125rem;
--text-xl: clamp(1.25rem, 1.1rem + 0.7vw, 1.5rem);
--text-2xl: clamp(1.5rem, 1.25rem + 1.2vw, 2rem);
--text-3xl: clamp(1.875rem, 1.5rem + 1.8vw, 2.75rem);
--leading-tight: 1.2;
--leading-normal: 1.65;
--tracking-tight: -0.02em;
```

## 5. 레이아웃 / 그리드

- 전체 컨테이너 `max-width: 1120px`, 좌우 패딩 24px(모바일 16px).
- 읽기 화면(글): 본문 `max-width: 72ch`, 우측 TOC 200px(와이드에서만).
- 프로필 레이아웃: 좌측 사이드바 240px(프로필/내비), 중앙 콘텐츠.
- 브레이크포인트: `sm 640`, `md 768`, `lg 1024`, `xl 1280`.

```
Desktop (>=1024)
┌───────────┬──────────────────────────────┬──────────┐
│ Sidebar   │  Main (<=72ch)               │ TOC      │
│ 240px     │                              │ 200px    │
│ profile   │  content                     │ (post)   │
│ nav       │                              │          │
└───────────┴──────────────────────────────┴──────────┘

Mobile (<1024)
┌───────────────────────────────┐
│ Header (sticky, logo + menu)  │
├───────────────────────────────┤
│ Main                          │
│  (TOC는 접이식 details)       │
└───────────────────────────────┘
```

- 모바일 내비는 헤더 + 드로어(포커스 트랩, ESC 닫기, body 스크롤 잠금).
- 읽기 진행률 표시가 필요하면 상단 2px 라인(액센트)으로. (선택)

## 6. 아이콘 (Lucide)

- 패키지: `lucide-react`. **named import만** 사용해 tree-shaking.

```tsx
import { Github, Rss, Sun, Moon, Monitor, Menu, X, ArrowUpRight } from "lucide-react";
```

- 공통 래퍼로 크기/스트로크 통일:

```tsx
export function Icon({ as: C, size = 18, ...p }: IconProps) {
  return <C size={size} strokeWidth={1.75} aria-hidden="true" focusable="false" {...p} />;
}
```

- 원칙: 아이콘 단독 버튼은 `aria-label` 필수. 의미 전달은 아이콘+텍스트.
- 사용처: 테마 토글, 외부 링크, RSS/GitHub, 메뉴/닫기, 화살표, 카테고리/앱 카드 메타.
- 금지: 아이콘폰트(bootstrap-icons), 서로 다른 아이콘 세트 혼용, 과도한 장식 아이콘.

## 7. 컴포넌트 명세

| 컴포넌트 | 설명 / 상태 |
| --- | --- |
| `SiteHeader` | 로고(텍스트), 데스크톱 내비, 테마 토글, 모바일 메뉴 버튼. sticky, 하단 1px 보더 |
| `MobileNav` | 드로어. 포커스 트랩, ESC, 스크롤락. 링크 + 소셜 |
| `ProfileCard` | 모노그램/아바타, 이름, 역할("Back-end developer"), 위치, 소셜(Lucide), 짧은 소개 |
| `SidebarNav` | 카테고리 트리, 앱/플레이어 링크. 현재 항목은 액센트 텍스트 + 좌측 2px 바 |
| `PageHeader` | 제목/설명/메타. 글·카테고리·앱 목록 공통 |
| `PostList` / `PostCard` | 제목, 날짜(mono), 카테고리(작은 태그), excerpt, reading time. hover: 제목 액센트 + 보더 강조 |
| `Pagination` | 이전/다음/번호. 현재 페이지는 채움(navy), 나머지는 텍스트 |
| `Breadcrumbs` | 카테고리 경로. `/` 구분, 마지막은 현재 |
| `TableOfContents` | h2/h3, 현재 위치 하이라이트(IntersectionObserver). 모바일은 `details` |
| `Prose` | Markdown 본문 스타일. 제목/문단/목록/표/인용/코드/이미지/각주 |
| `CodeBlock` | Shiki HTML + 복사 버튼(작은 JS). 라인 강조 옵션 |
| `CategoryTree` | 중첩 카테고리와 글 수. 접기/펼치기 |
| `AppCard` | 앱 이름, 한 줄 설명(있으면), 날짜, 외부 이동 아이콘. 정적 앱으로 링크 |
| `MusicPlayer` | 트랙 리스트, 재생/일시정지/이전/다음/반복, 시크바. 기존 기능 동등 |
| `ThemeToggle` | system/light/dark 순환. Lucide Monitor/Sun/Moon |
| `Footer` | 저작권, 소셜, RSS. 1px 상단 보더, muted |
| `EmptyState` | 결과 없음 |

- 버튼: primary(채움, accent-fg), secondary(보더), ghost(텍스트). radius `--radius-sm`, 높이 36–40px.
- 입력/포커스: `outline: none; box-shadow: var(--focus-ring)`.

## 8. 페이지별 UX

### 홈 `/`
1. 히어로(프로필): 이름, 역할, 위치, 한 줄 소개, 소셜 링크, (선택) 이력서/RSS.
2. Featured apps: 최신/대표 앱 3–6개 카드 그리드.
3. Recent posts: 최신 5–10개 리스트 + "모든 글" 링크.
4. Categories: 주요 카테고리 칩/트리.
5. Footer.

### 글 `/<cat>/<slug>/`
- 상단: breadcrumbs, 제목, 날짜·reading time·카테고리, (있으면) 수정일.
- 본문: Prose + 우측 TOC, 코드 복사 버튼.
- 하단: prev/next(제목 포함), 관련 글, utterances 댓글.
- 읽기 화면에서 사이드바는 데스크톱에서도 접힘 가능(집중 모드).

### 카테고리 `/category/...`
- 상위: 카테고리 제목, 글 수, 하위 카테고리 카드.
- 아래: 해당 카테고리 글 리스트(최신순).

### 앱 `/app/`
- 앱 카드 그리드(날짜 내림차순, visible만). 카드 클릭 시 정적 앱 페이지로 이동(새 탭 아님, 동일 탭).
- 앱 자체 UI는 신규 디자인 대상이 아니다(각 앱은 독립 문서).

### 플레이어 `/player/`
- 좌: 트랙 리스트, 우/하단: 현재 재생 카드. 모바일은 하단 고정 플레이어.
- 기능은 기존과 동등(재생/일시정지/이전/다음/반복/시크/시간).

### 404
- 짧은 메시지 + 홈/글/앱 링크. 광고/댓글 없음.

## 9. Prose (Markdown) 스타일

- 링크: accent, 밑줄은 hover/포커스에서. 외부 링크는 `ArrowUpRight` 아이콘(작게) 선택.
- 인용: 좌측 2px accent 보더 + muted 텍스트, 배경 없음.
- 표: 헤더 배경 `--bg-subtle`, 1px 보더, 가로 스크롤 래퍼.
- 이미지: `max-width: 100%`, radius `--radius-md`, 캡션(`p > em` 또는 figure) muted.
- 인라인 코드: `--inline-code-bg`, mono, 0.9em.
- 코드블록: `--code-bg` 고정(테마와 무관하게 어두운 코드 또는 라이트 토큰 — Phase 3에서 결정),
  상단에 언어 라벨 + 복사 버튼, 가로 스크롤.
- 각주/체크박스/수식: 레이아웃 깨짐 없이 수용.

## 10. 모션 / 인터랙션

- 기본 transition 120ms, hover 160ms, easing `cubic-bezier(.2,.6,.2,1)`.
- 등장 애니메이션(페이드/슬라이드) 최소화. reduced-motion이면 모두 비활성.
- View Transitions API는 점진적 향상(지원 시 페이지 전환에만), 미지원 시 즉시 전환.

## 11. 접근성 / 품질 게이트

- 대비: 본문/배경 4.5:1 이상, muted 텍스트도 4.5:1 목표(작은 회색 남용 금지).
- 모든 인터랙션 키보드 도달, `:focus-visible` 링, skip-link("본문으로").
- 아이콘 단독 버튼 `aria-label`, 현재 내비 `aria-current="page"`.
- Lighthouse Accessibility 95+, 모바일 Performance 90+.
- 다크/라이트 양쪽에서 시각 회귀 스냅샷(대표 5페이지).

## 12. 기존 UI에서 버리는 것

- `floating-sidebar`, 커스텀 `#root`/`wrapper`/`container` 구조와 관련 CSS 전체.
- `post.js`의 사이드바 토글/진행률 DOM 조작(필요 시 React로 재구현).
- bootstrap-icons CDN, 기존 `style.scss`/`home.scss`/`article.scss`.
- minimal-mistakes 룩앤필과 무관한 잔재 클래스(`site-header`, `page-heading` 등).
