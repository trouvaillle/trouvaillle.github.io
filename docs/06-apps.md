# 06. 앱/게임 마이그레이션

`_app/**`에는 17개의 독립적인 앱/게임이 있다. 대부분 **자체 문서(HTML)** 이고 일부는 WebGL,
Web Worker, CDN 스크립트, PWA 자산에 의존한다. **이번 재구축에서 React로 재작성하지 않는다.**
목록/소개 화면만 신규 React로 만들고, 앱 본체는 정적 HTML로 기존 경로에 서빙한다.

## 1. 인벤토리

| # | title | 퍼머링크 | 산출(현행) | 비고 |
| --- | --- | --- | --- | --- |
| 1 | Cashwalk Answer | `/app/cashwalk-answer` | `app/cashwalk-answer.html` | 단일 HTML |
| 2 | Clock | `/app/clock` | `app/clock.html` | 단일 HTML |
| 3 | Counter | `/app/counter` | `app/counter.html` | 단일 HTML |
| 4 | Dev Hunter 3D | `/app/dev-hunter` | `app/dev-hunter.html` + `app/dev-hunter/*` | 다중 파일 |
| 5 | Knight's Journey | `/app/knights-journey` | `app/knights-journey.html` | `visible:false`, `/app/knights-tour`로 meta refresh |
| 6 | Knight's Tour | `/app/knights-tour` | `app/knights-tour.html` + `app/knights-tour/*` | three.js CDN, `model.dae` |
| 7 | Minesweeper | `/app/minesweeper` | `app/minesweeper.html` | 단일 HTML |
| 8 | Omok | `/app/omok-2d` | `app/omok-2d.html` + `app/omok-2d/*` | 다중 파일 |
| 9 | Manseryeok (온조 만세력) | `/app/perpetual` | `app/perpetual.html` + `app/perpetual/*` | 사전 빌드 React, PWA(manifest/아이콘/폰트) |
| 10 | PushPush | `/app/pushpush/` | `app/pushpush/index.html` + 자산 | 슬래시 포함, `.dat` 데이터 |
| 11 | Random Number | `/app/rng` | `app/rng.html` | 단일 HTML |
| 12 | Saju | `/app/saju` | `app/saju.html` | 단일 HTML(약 76KB) |
| 13 | Sketch Pad | `/app/sketch-pad` | `app/sketch-pad.html` | 단일 HTML |
| 14 | Spider! | `/app/spider` | `app/spider.html` | 단일 HTML |
| 15 | Supaplex | `/app/supaplex` | `app/supaplex.html` | 단일 HTML |
| 16 | Tetris | `/app/tetris` | `app/tetris.html` | 다중 미디어 |
| 17 | WebRTC Chat | `/app/webrtc-chat` | `app/webrtc-chat.html` | `visible:false`, 시그널링 필요 |

- 노출: `visible:false` 2개 제외 15개.
- 공통 CSS/JS: 일부 앱은 `/assets/css/*.css`, `/assets/js/*.js`를 참조한다(예: tetris, counter, rng,
  clock, minesweeper, sketch-pad, spider, cashwalk-answer, webrtc-chat). 이 자산은 그대로 복사.

## 2. 처리 전략

### 2.1 프론트매터 제거 + 스테이징

Jekyll 컬렉션 동작을 재현한다.

```
_app/**                         →  .gen/app/**
_app/tetris.html                →  .gen/app/tetris.html      (frontmatter 제거)
_app/dev-hunter/index.html      →  .gen/app/dev-hunter.html  (frontmatter 제거, permalink 기준)
_app/dev-hunter/main.js         →  .gen/app/dev-hunter/main.js (그대로)
_app/pushpush/pushpush.html     →  .gen/app/pushpush/index.html (예외: 슬래시 유지)
_app/perpetual/**               →  .gen/app/perpetual/**     (frontmatter 있는 html만 제거)
```

- 산출 경로는 frontmatter의 `permalink`를 신뢰한다.
  - `/app/<name>` → `app/<name>.html`
  - `/app/<name>/` → `app/<name>/index.html`
- 위 규칙으로 `.gen/app`에는 **HTML + 동반 자산이 평탄화된 배포 구조**가 만들어진다.
- Vite는 `.gen/app`을 `vite-plugin-static-copy`로 `dist/app`에 복사한다.

### 2.2 이중 경로 (하위 호환)

- 기존 목록 링크는 `/app/<name>`(확장자 없음)이고 실제 파일은 `.html`이다.
  GitHub Pages가 확장자 없는 경로를 어떻게 처리하든 안전하도록:
  - `app/<name>.html` 생성(원본)
  - `app/<name>/index.html`도 생성(동일 문서 또는 meta refresh)
- `pushpush`는 기존처럼 `app/pushpush/index.html`.
- `knights-journey`는 기존 meta refresh(`/app/knights-tour`)를 유지.

### 2.3 상대 경로 보존

- 앱 HTML 내부의 상대 경로(`knights-tour/model.dae`, `styles.css`, `script.js`)는
  **문서 위치 기준**으로 동작해야 한다. `.gen/app` 구조가 기존 `_site/app` 구조와 동일하므로 그대로 유효.
- 절대 경로(`/assets/...`)는 root base(`/`)에서 그대로 동작.

### 2.4 PWA(perpetual)

- `site.webmanifest`, 아이콘, 폰트, 사전 빌드 JS/CSS를 손대지 않고 복사.
- `manifest`의 `start_url`/`scope`가 `/app/perpetual/` 기준인지 확인(기존 값 유지).
- 서비스 워커가 있다면 등록 경로/스코프 확인. 없으면 추가하지 않는다.

## 3. 앱 목록 화면 (신규 React)

- 라우트 `/app/`, 데이터는 `content.json`의 `apps`(title, date, permalink, visible).
- 카드 그리드(반응형 1/2/3열), 날짜 내림차순. `visible`만.
- 카드: 앱 이름, (선택) 한 줄 설명, 날짜(mono), 외부 이동 아이콘(`ArrowUpRight`).
- 설명 필드는 지금 없으므로 1차에서는 생략 가능. 추후 `_app` frontmatter에 `description` 허용.
- 앱 본체는 **동일 탭 이동**(정적 문서). 새 탭 강제하지 않는다.
- 앱 목록/카드 UI는 신규 디자인 시스템을 따른다(기존 인라인 스타일 사용 안 함).

## 4. 플레이어 `/player/` (신규 React)

- 빌드타임에 `assets/music/*` 목록을 manifest로 생성(파일명 = 트랙명).
- 기능 동등: 재생/일시정지, 이전/다음, 반복 모드(없음/전체/한곡), 시크, 시간 표시.
- `<audio>` 단일 엘리먼트 사용. 상태는 로컬 `useState`로 충분(전역 상태 불필요).
- Lucide 아이콘: `Play`, `Pause`, `SkipBack`, `SkipForward`, `Repeat`, `Repeat1`, `Volume2`(선택).
- 모바일: 하단 고정 미니 플레이어 + 트랙 리스트.
- 대용량 mp3는 `/assets/music/...`로 직접 서빙(번들 import 금지).

## 5. 개발/미리보기

- `vite-plugin-static-copy`가 dev 서버에서도 `/app`, `/assets`, `/contents`를 서빙하도록 설정.
- `.gen/app`은 `pnpm content` 산출물이므로 dev 시작 전에 생성.
- 앱 페이지는 React 라우터가 아닌 정적 파일이지만, 개발 중에도 URL(`/app/tetris`)로 접근 가능해야 한다.
  - 필요 시 Vite dev 미들웨어에서 `/app/<name>` → `.gen/app/<name>.html` rewrite.
  - 또는 앱 목록 링크를 `/app/<name>.html`로 두고, 운영에서 디렉터리 인덱스도 생성.
- 프로덕션 SSG 라우트에는 앱 본체를 포함하지 않는다(정적 복사로만 제공).

## 6. 리스크 / 확인 사항

- `_site/app/*.html`과 `_app` 원본의 경로 규칙이 완전히 일치하는지 앱별로 대조(특히 다중 파일 앱).
- `knights-journey`(빈/리다이렉트), `webrtc-chat`(시그널링 서버 의존)은 동작 확인이 어려우므로
  URL/파일 존재만 보증하고 기능 회귀는 범위 밖으로 명시.
- `perpetual`은 사전 빌드 산출물이므로 소스가 없다. **재빌드하지 말고 그대로 복사**한다.
- three.js/CDN 등 외부 스크립트는 그대로 둔다(번들링/버전업 금지).
- 앱으로 향하는 기존 링크(`/app/xxx`)가 404가 되지 않도록 verify-urls에 포함.
