# 01. 현행 인벤토리

재구축 전에 고정해야 하는 자산과 URL, 그리고 폐기/보존 대상을 정리한다.
(수치는 2026-12-13 저장소 기준.)

## 1. 현재 스택

| 구분 | 현재 |
| --- | --- |
| 정적 사이트 | Jekyll 4.x + `remote_theme: mmistakes/minimal-mistakes` |
| 잔재 설정 | `minima.skin: dark`, `site.minima.date_format` 참조 |
| 페이지네이션 | `jekyll-paginate` (10개/페이지) |
| 피드/사이트맵 | `jekyll-feed`, `jekyll-sitemap` |
| 마크다운 | kramdown + GFM + Rouge |
| 호스팅 | GitHub Pages (사용자 사이트, `https://trouvaillle.github.io`) |
| 댓글 | utteranc.es (`repo: trouvaillle/trouvaillle.github.io`, `issue-term: pathname`) |
| 분석/광고 | GA4 `G-3VSF418X77`, AdSense `ca-pub-7824775648651112` |
| 수식 | MathJax 3 (CDN) |
| 아이콘 | bootstrap-icons 1.11.3 (CDN) → Lucide로 교체 |
| 아이콘 | bootstrap-icons 1.11.3 (CDN) |
## 2. 콘텐츠 규모

| 자산 | 수량/크기 | 비고 |
| --- | --- | --- |
| 글(`_posts/**/*.md`) | 51 | 공개 목록 제외 `visible: false` 7개, `NVIDIA.md`는 글 아님 |
| 글 URL(`_site` 기준) | 50 | hidden 포함, 실제 목록 노출은 더 적음 |
| 카테고리 | 11 | `tip` 15, `backend` 9, `database` 5, `study ai-engineering` 5, `study kuar` 3, `data-engineering` 3, `life` 3, `ai` 2, `blockchain` 2, `career` 1, `frontend` 1, `software-engineering` 1 |
| 앱(`_app`) | 17 | 정적 HTML 15개 노출, `visible:false` 2개(리다이렉트/숨김) |
| 정적 페이지 | 홈, `/category/`, `/app/`, `/player/` | + 카테고리 페이지 13개 |
| 페이지네이션 | `/page2/` ~ `/page5/` | 글 10개/페이지 |
| `assets/` | 약 114MB | 음악 11곡(mp3), 이미지, JS/CSS, 폰트 |
| `contents/` | 약 3.1MB | 글 첨부 이미지 |
| `_site` HTML | 89개 | URL 인벤토리 기준 |

## 3. URL 패턴 (반드시 보존)

| 패턴 | 예시 | 산출 파일 |
| --- | --- | --- |
| 홈 | `/` | `index.html` |
| 목록 페이지 | `/page2/` … `/page5/` | `pageN/index.html` |
| 단일 글 | `/<category>/<slug>/` | `<category>/<slug>/index.html` |
| 중첩 카테고리 글 | `/study/ai-engineering/ai-engineering-1-2/` | 〃 |
| 카테고리 인덱스 | `/category/` | `category/index.html` |
| 카테고리 | `/category/tip/` | `category/tip/index.html` |
| 중첩 카테고리 | `/category/study/ai-engineering/` | 〃 |
| 앱 목록 | `/app/` | `app/index.html` |
| 앱 | `/app/tetris` → 실제 `_site/app/tetris.html` | `app/tetris.html` |
| 앱(예외) | `/app/pushpush/` | `app/pushpush/index.html` |
| 플레이어 | `/player/` | `player/index.html` |
| 피드/사이트맵 | `/feed.xml`, `/sitemap.xml` | 루트 |
| 소유확인 | `/googleacf4b0f40f4c4953.html` | 루트 |
| 대표 이미지 | `/favicon.png`, `/robots.txt` | 루트 |

> 주의: 앱 퍼머링크는 슬래시가 없어 `app/<name>.html`로 출력되지만, 목록 링크는 `/app/<name>`이다.
> 새 빌드에서는 `app/<name>.html`과 `app/<name>/index.html`을 **둘 다** 생성해 어떤 표기로도 열리게 한다.
> (예외적으로 pushpush는 기존처럼 디렉터리 인덱스)

## 4. 글 프론트매터 스키마 (실사용)

```yaml
layout: post            # 항상 post
title: "글 제목"
date: 2024-04-22 00:42:00 +0900
categories: tip         # 공백 구분, 중첩 가능: "study ai-engineering"
comments: true
visible: true           # false면 목록에서 제외, URL은 유지
# 일부: modified_date
```

- slug는 파일명 `YYYY-MM-DD-<slug>.md`의 `<slug>`.
- 중첩 폴더(`_posts/study/ai-engineering/...`)는 URL에 영향 없음. `categories`가 URL을 결정.
- `visible: false` 글도 Jekyll은 URL을 생성한다. → 새 빌드도 URL은 생성하고 목록/사이트맵에서만 제외(정책 확정 필요).

## 5. 본문 특이사항 (파이프라인이 처리해야 함)

| 유형 | 수량 | 예시 |
| --- | --- | --- |
| Liquid 이미지 경로 | 62 | `<img src="{{ "/assets/img/posts/..." | relative_url }}">` |
| raw 블록 | 1쌍 | `{% raw %} ... {{ prompt }} ... {% endraw %}` (AI 프롬프트 표기) |
| `contents/` 이미지 | 27 | `/contents/<post>/...png` |
| `assets/img/posts/` 이미지 | 56 | `/assets/img/posts/...` |
| raw HTML | 다수 | `<div style="text-align:center">`, `<img ... width>` |
| MathJax | 일부 | `$$ ... $$`, `\( \)` |
| 코드펜스 | 다수 | 언어 태그 포함 |

→ kramdown에서 동작하던 raw HTML, 표, 각주, 코드 하이라이트, 수식을 remark/rehype에서 동일하게 처리해야 한다.

## 6. 외부 의존성 / 계정

- GitHub Pages (사용자 사이트) — 저장소 Settings에서 Pages 소스 변경 권한 필요.
- utteranc.es 앱이 `trouvaillle/trouvaillle.github.io`에 설치되어 있어야 댓글 동작.
- Google Search Console / Naver 웹마스터 소유확인 메타.
- GA4 속성, AdSense 계정.
- MathJax/부트스트랩 아이콘 CDN (초기에는 유지 권장, 후속 최적화 가능).

## 7. 폐기 대상 (Phase 7에서 제거)

- `_config.yml`의 `remote_theme`, `minima`, `whitelist`, `plugins`, `defaults`, `collections`,
  `category_archive`, `tag_archive`, `sass`, `compress_html`, `markdown: kramdown` 등 Jekyll 전용 키
- `Gemfile`, `Gemfile.lock`, `.bundle`, `.jekyll-cache`, `.sass-cache`, `_site`
- `_layouts/`, `_includes/`, `_data/navigation.yml` (React 컴포넌트/라우트로 대체)
- `category/*.md`의 Jekyll frontmatter (카테고리 트리는 글 메타데이터에서 자동 생성)
- `install.sh`, `install.cmd`, `serve.sh`, `serve.cmd` (pnpm 스크립트로 대체)
- `assets/css/style.scss`, `home.scss`, `article.scss`, `syntax.css` (디자인 시스템으로 대체)
- `assets/js/*` 중 DOM 조작 스크립트(`post.js`, 게임 JS는 `_app`과 함께 보존)

## 8. 보존 대상 (마이그레이션 후에도 그대로 서빙)

- `_posts/**/*.md`, `_app/**`, `assets/**`, `contents/**`, `favicon.png`, `robots.txt`
- `googleacf4b0f40f4c4953.html`
- `_app/perpetual/**` (PWA: manifest, 아이콘, 폰트, 사전 빌드 자산 포함)
- `assets/music/*.mp3` (플레이어가 빌드타임에 목록화)
