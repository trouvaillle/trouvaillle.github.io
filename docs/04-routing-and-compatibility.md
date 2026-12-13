# 04. 라우팅 & 하위 호환성

디자인은 새로 만들지만 **URL은 유지**한다. 검색 인덱스, 외부 링크, utteranc.es 댓글 스레드가
pathname에 묶여 있기 때문이다.

## 1. 라우트 ↔ 출력 파일 매핑

| 화면 | 라우트 | `dist` 출력 | 데이터 소스 |
| --- | --- | --- | --- |
| 홈 1페이지 | `/` | `index.html` | 최신 글 10개 |
| 홈 N페이지 | `/page/:n/` | `pageN/index.html` | 10개씩 |
| 글 | `/<cat...>/<slug>/` | `<cat...>/<slug>/index.html` | `content.posts` |
| 카테고리 인덱스 | `/category/` | `category/index.html` | 카테고리 트리 루트 |
| 카테고리 | `/category/:cat/` | `category/<cat>/index.html` | 카테고리 노드 |
| 중첩 카테고리 | `/category/:parent/:child/` | 〃 | 카테고리 노드 |
| 앱 목록 | `/app/` | `app/index.html` | `content.apps` |
| 앱(정적) | `/app/:name` | `app/<name>.html` + `app/<name>/index.html` | `.gen/app/**` |
| 플레이어 | `/player/` | `player/index.html` | `content.music` |
| 404 | (없음) | `404.html` | GitHub Pages |

- trailing slash 규칙: 글/카테고리/페이지는 항상 `<path>/index.html`.
- 앱은 예외 처리: 기존 `/app/<name>.html`과 목록 링크 `/app/<name>` **둘 다** 동작하도록
  `app/<name>.html`을 만들고, `app/<name>/index.html`은 동일 문서(또는 meta refresh)로 둔다.
  `pushpush`는 기존처럼 `app/pushpush/index.html`.
- React Router의 `basename`은 `/`, `base`는 `'/'`.
- 이 저장소는 **사용자 루트 사이트** `https://trouvaillle.github.io/` 이다(서브패스 없음).
  따라서 모든 절대 경로는 `/...` 이고, SPA fallback 사용 시 `pathSegmentsToKeep = 0` 이다.

## 2. 글 URL 계산 (Jekyll과 동일)

```
categories = ['study','ai-engineering']
slug       = 'ai-engineering-1-2'
permalink  = '/study/ai-engineering/ai-engineering-1-2/'
```

- 카테고리가 1개면 `/<cat>/<slug>/`, 2개면 `/<cat1>/<cat2>/<slug>/`.
- 기존 `_site`와 새 `dist`의 글 경로를 1:1로 비교한다.

## 3. hidden 글 정책 (확정 필요)

현재 `visible: false` 글도 URL이 생성된다. 제안:

- URL은 **유지**(200)하되 `robots: noindex`, 사이트맵/피드/목록/prev/next/related에서 제외.
- 대안: 404 처리. 이 경우 외부 백링크가 깨질 수 있으니 비권장.
- (열린 질문 문서에 결정 항목으로 기록)

## 4. 페이지네이션

- 10개/페이지, 공개 글만. 기존 `/page2/`~`/page5/` 경로 유지.
- 글 수가 줄면 존재하지 않는 페이지는 생성하지 않고, `/page1/`은 `/`로 canonical.
- 페이지 이동은 실제 `<a href>`(SSG HTML)로 렌더하고, SPA 내비게이션은 React Router가 가로챈다.

## 5. SEO / 메타

| 항목 | 처리 |
| --- | --- |
| title/description | 페이지별. 글은 `title — Trouvaillle log.`, description은 excerpt |
| canonical | `site.url + permalink` (trailing slash 유지) |
| OG/Twitter | 글별 title/description/url/type, 기본 이미지 `favicon`/`og` |
| JSON-LD | 글: `BlogPosting`(headline, datePublished, author, url), 사이트: `WebSite` |
| robots | `/robots.txt` 유지 + `Sitemap: https://trouvaillle.github.io/sitemap.xml` |
| sitemap | `postbuild`에서 생성. hidden/404/앱 제외 정책 명시 |
| feed | `/feed.xml` (Atom). 공개 글만, 최신순 |
| 소유확인 | root `googleacf4b0f40f4c4953.html` 유지, google/naver meta 유지 |
| 404 | `404.html` 신규(신규 디자인), 유용한 링크 포함 |

- head는 SSG head API로 **서버(빌드)에서** 채워 초기 HTML에 포함한다(클라이언트 전용 head 금지).
- GA/AdSense 스크립트는 루트 문서에 1회, 경로 기반으로 동작.

## 6. 하위 호환 검증 (필수 게이트)

### 6.1 URL 인벤토리 고정

전환 전 `_site`에서 URL 목록을 추출해 `docs/url-inventory.json`(또는 CI 아티팩트)로 고정한다.

```sh
# 기존 산출물 기준
find _site -name '*.html' | sed 's#^_site##' | sort > /tmp/old-urls.txt
```

### 6.2 `scripts/verify-urls.ts`

- 기대 URL = `content.json`의 글/카테고리/앱 + 고정 페이지 + 페이지네이션.
- 실제 URL = `dist/**/index.html`, `dist/**/*.html`에서 도출.
- **누락 0건**이면 통과. 추가 URL은 허용(리포트만).
- 앱의 `.html`/디렉터리 이중 경로, `/feed.xml`, `/sitemap.xml`, `/robots.txt` 존재 확인.

```ts
// 요지
const missing = expected.filter((u) => !actual.has(u));
if (missing.length) {
  console.error("Missing URLs:\n" + missing.join("\n"));
  process.exit(1);
}
```

### 6.3 링크/자산 검사

- `linkinator`로 `dist`를 로컬 서빙 후 내부 링크 404 검사(개발 의존성).
- 글 본문 이미지 경로(`/assets`, `/contents`) 존재 검사(파이프라인에서도 수행).
- utteranc.es 경로 확인: 대표 글 3개에서 pathname이 기존과 동일한지 수동 체크리스트.

## 7. 리다이렉트/별칭이 필요할 수 있는 경로

| 레거시 | 새 처리 |
| --- | --- |
| `/app/<name>` (확장자 없음) | `app/<name>.html` + `app/<name>/index.html` 이중 생성 |
| `/app/pushpush` (슬래시 없음) | `/app/pushpush/`로 정규화, 필요 시 meta refresh |
| `/page1/` (직접 접근) | `/`로 canonical, 파일 미생성 또는 meta refresh |
| `/category/study/ai-engineering/` | 그대로 생성 |
| `/googleacf4b0f40f4c4953.html` | 그대로 복사 |

> GitHub Pages(정적)는 서버측 301 설정을 지원하지 않는다. 별칭은 **파일을 실제로 생성**하는 방식으로 처리한다.

## 8. SPA fallback (`404.html`)

렌더링은 **SSG + SPA 하이브리드**다. 알려진 경로(글/카테고리/앱/페이지)는 모두 실제 HTML로
prerender되므로 **기존 URL에는 fallback이 필요 없다.** 아래 패턴은 이후 클라이언트 전용 라우트를
추가하거나, prerender 목록에서 빠진 경로를 SPA로 처리할 때를 위한 안전망이다.

사이트가 루트(`https://trouvaillle.github.io/`)이므로 `pathSegmentsToKeep = 0` 이다.

### 방식 A — `index.html`을 `404.html`로 복사 (권장: 리다이렉트 없음)

- `dist/index.html`을 `dist/404.html`로 복사한다.
- GitHub Pages가 `/foo` 요청에 `404.html`(앱 셸)을 응답하지만 **브라우저 URL은 `/foo` 그대로**다.
- React Router가 `/foo`를 읽어 NotFound 또는 클라이언트 라우트를 렌더한다.
- 장점: 추가 리다이렉트/깜빡임 없음. 단점: 초기 HTTP status는 404이며 정적 404 본문이 없다.

### 방식 B — 쿼리 스트링 복구 (참고)

사용자가 공유한 기법. `404.html`에서 경로를 쿼리로 바꿔 루트로 보내고, `index.html` head에서 복원한다.
루트 사이트 기준 값은 `pathSegmentsToKeep = 0`.

```js
// 404.html
var pathSegmentsToKeep = 0; // 루트 사용자 사이트
var l = window.location;
l.replace(
  l.protocol + "//" + l.hostname + (l.port ? ":" + l.port : "") +
  l.pathname.split("/").slice(0, 1 + pathSegmentsToKeep).join("/") + "/?/" +
  l.pathname.slice(1).split("/").slice(pathSegmentsToKeep).join("/").replace(/&/g, "~and~") +
  (l.search ? "&" + l.search.slice(1).replace(/&/g, "~and~") : "") +
  l.hash
);
```

```js
// index.html head (번들 실행 전)
(function (l) {
  if (l.search[1] === "/") {
    var decoded = l.search.slice(1).split("&").map(function (s) {
      return s.replace(/~and~/g, "&");
    }).join("?");
    window.history.replaceState(null, null, l.pathname.slice(0, -1) + decoded + l.hash);
  }
})(window.location);
```

### 이 프로젝트의 선택

- 기본: **정적 NotFound `404.html`**을 SSG 라우트로 생성 → 잘못된 URL에 명확한 404 UX/상태.
- SPA fallback이 실제로 필요해지는 시점(클라이언트 전용 라우트 추가 등)에 방식 A로 전환하거나,
  해당 라우트를 prerender 목록에 추가한다.
- 어떤 방식을 쓰든 `base`/`basename`은 `/`, fallback이면 `pathSegmentsToKeep = 0`.
