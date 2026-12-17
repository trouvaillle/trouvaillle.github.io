# 리서치 노트 — Neon Sudoku

- 작성일: 2026-12-16
- 목표: React.js + TypeScript 기반의 빠르고 화려한 웹 스도쿠. 화면은 클라이언트 영역 100%를 채우고 확대/축소를 막는다. Lucide 아이콘과 Three.js 3D 효과를 사용한다.
- 추가 요구사항: 난이도 Easy / Medium / Hard (기본 Medium), 랜덤 퍼즐, 새로고침 후에도 유지(localStorage), 연필(메모) · 지우개, 모바일 최적화 UI/UX. 2D 물리 의존성은 Three.js로 대체 가능하면 추가하지 않는다.

## 1. 기술 스택 적합성

| 항목 | 확인 내용 | 결정 |
| --- | --- | --- |
| 빌드 | Vite 공식 가이드가 `react-ts` 템플릿을 제공한다. Vite는 TypeScript Web Worker를 `new Worker(new URL('./x.ts', import.meta.url), { type: 'module' })` 형식으로 지원한다. | Vite + React + TypeScript |
| 아이콘 | `lucide-react`는 아이콘마다 React 컴포넌트를 제공하고 ES Module이라 tree-shaking이 된다. 이름 있는 import만 번들에 포함된다. | `lucide-react` 사용 |
| 3D | Three.js 공식 문서는 `InstancedMesh`(반복 오브젝트를 한 draw call로), `setAnimationLoop`, 리소스 `dispose`를 권장한다. React Three Fiber는 React 19와 짝을 이루지만 추가 렌더러 계층이 필요하다. | Three.js를 직접 사용, `React.lazy`로 지연 로드 |
| 폰트 | 외부 CDN 없이 동작하도록 `@fontsource-variable/outfit`을 self-host 한다. 한글은 시스템 폰트로 자연스럽게 대체한다. | 자체 번들 폰트 |
| 테스트 | Vitest로 순수 엔진(생성/판정/리듀서)을 검증한다. | Vitest 단위 테스트 + Playwright 화면 점검 |

## 2. 스도쿠 생성과 난이도

### 2.1 생성 파이프라인

1. 비트마스크 + MRV(후보가 가장 적은 빈 칸 우선) 백트래킹으로 완성 그리드를 무작위 생성한다.
2. 40개의 대칭 칸 쌍(가운데 칸 포함)을 무작위 순서로 순회하며 숫자를 지운다.
3. 한 쌍을 지울 때마다 해의 개수를 최대 2까지만 세어 **정확히 1개**일 때만 지운다. 두 번째 해를 찾는 즉시 중단하므로 빠르다.
4. 목표 힌트 수에 도달하면 멈춘다.

이 "채우고 파기(fill-and-dig) + 유일해 검사(limit=2)" 방식은 여러 공개 구현에서 공통으로 쓰는 표준 접근이다.

### 2.2 난이도는 힌트 수만으로 정하지 않는다

검색 결과들은 난이도를 "필요한 논리 기법"으로 평가해야 한다고 말한다. 그래서 다음 두 축을 함께 쓴다.

- **힌트 수 목표**: Easy 42, Medium 34, Hard 28 (대칭 제거라 실제 값은 ±2 정도 다를 수 있음).
- **논리 풀이 등급**: 사람이 쓰는 기법만으로 풀어 본다.
  - Tier 0: Naked single, Hidden single
  - Tier 1: Locked candidates(pointing/claiming), Naked pair, Hidden pair
  - Tier 2: 위 기법만으로 막힘 (고급 기법 또는 추측 필요)

생성기는 난이도별 허용 등급과 목표 힌트 수를 만족하는 퍼즐을 몇 번 시도해 고른다. 모든 퍼즐은 유일해를 보장한다. 세부 목표치는 구현 후 벤치마크로 조정한다.

### 2.3 힌트와 실수 처리

- 힌트는 현재 보드에서 후보가 가장 적은 칸에 정답을 채운다.
- 오답은 정답과 비교해 표시하고 실수 횟수를 올린다. 오답도 보드에 남으며 지우개/덮어쓰기/실행 취소로 고칠 수 있다.
- 힌트 사용 횟수는 따로 센다.

## 3. 물리 연출: 별도 2D 물리 엔진을 쓰지 않는다

사용자는 "2D physics 의존성 사용 가능, Three.js로 다 해결되면 그걸로"라고 했다. 승리 연출은 다음처럼 Three.js 안에서 직접 계산한다.

- `InstancedMesh` 박스/팔면체 조각 150여 개를 한 번에 그린다.
- 각 조각은 속도, 각속도, 중력, 바닥 반발 계수, 마찰을 가진다. 매 프레임 위치/회전을 적분하고 바닥에서 튕긴다.
- 두 개의 링이 퍼지는 충격파를 더한다.
- 외부 물리 라이브러리와 추가 번들 비용이 없다.

배경은 느리게 떠다니는 3D 결정/토러스/박스, 별 점, 포인터 패럴랙스로 구성한다.

## 4. 성능 원칙

- Three.js는 `React.lazy` + 동적 import로 초기 번들에서 분리한다.
- Web Worker에서 퍼즐을 생성해 메인 스레드를 막지 않는다. Worker 생성 비용을 줄이기 위해 인스턴스를 재사용한다.
- `InstancedMesh`와 `setPixelRatio(Math.min(devicePixelRatio, 2))` 이하로 draw call과 픽셀 비용을 제한한다.
- 애니메이션 루프 안에서 React 상태를 갱신하지 않고, 재사용 객체의 행렬만 수정한다.
- 탭이 숨겨지면 게임 타이머를 자동 일시정지하고 Three.js 루프도 멈춘다.
- 언마운트 시 `setAnimationLoop(null)`, geometry/material `dispose`, `renderer.dispose`, `forceContextLoss`로 GPU 자원을 정리한다.
- `prefers-reduced-motion`이면 3D 루프와 장식 애니메이션을 끈다.

## 5. 화면과 접근성

- 100% 화면: `html, body, #root`에 `width/height: 100%`, 앱은 `100dvh`(fallback `100vh`)와 `overflow: hidden`. `env(safe-area-inset-*)`를 패딩에 반영한다. 모바일 브라우저 툴바 변화에 대응하도록 `dvh`를 쓴다.
- 확대/축소 금지(명시 요구): viewport meta의 `maximum-scale=1, user-scalable=no`, `touch-action: none`, `gesturestart`/멀티터치/`Ctrl+휠`/`Ctrl + +/-` 차단을 함께 적용한다. 접근성상 확대를 막는 것은 일반적으로 권장되지 않으므로, 이 제약은 요구사항에 따른 의도적 트레이드오프로 문서화한다.
- 모바일 우선: 한 화면에 헤더 · 상태바 · 보드 · 조작부가 모두 들어오게 하고, 화면 높이가 부족하면 보드가 컨테이너 크기에 맞춰 줄어든다. 가로 모드의 낮은 화면은 별도 컴팩트 레이아웃을 쓴다.
- 키보드: 숫자 1–9(숫자 선택, 다시 누르면 해제), E/Backspace/Delete/0 지우개 모드, N 연필 모드, H 힌트, Ctrl+Z / Ctrl+Shift+Z(또는 Ctrl+Y) 실행 취소/다시 실행, P 일시정지, Esc 닫기/숫자 선택 해제.
- ARIA: 보드는 `role="grid"`, 칸은 `role="gridcell"` + 읽기용 라벨, 숫자 키는 `aria-pressed`로 선택 상태를 알린다. 모든 아이콘 버튼은 `aria-label`을 갖고, 모달은 `role="dialog"` + `aria-modal` + 포커스 트랩 + Esc 닫기를 지원한다.
- 숫자 소진 표시: 정답 9개가 모두 채워진 숫자는 숫자/지우개 모드에서 회색 비활성 키로 표시하고 선택을 자동 해제한다. 연필 모드에서는 후보 메모용으로 계속 선택할 수 있다.
- 모바일 터치 목표는 최소 40px 이상으로 잡는다.
- 자동 저장: 보드, 메모, 난이도, 실수/힌트 횟수, 경과 시간, 실행 취소 기록, 통계, 사운드 설정을 localStorage에 저장한다. 손상된 데이터는 무시하고 새 퍼즐을 만든다.

## 6. 출처

아래 자료는 2026-12-16에 확인했다.

- Vite — Getting Started: https://vite.dev/guide
- Vite — Features / Web Workers: https://vite.dev/guide/features
- Lucide — Getting started (React): https://lucide.dev/guide/react/getting-started
- React Three Fiber — Installation: https://r3f.docs.pmnd.rs/getting-started/installation
- React Three Fiber — Scaling performance: https://r3f.docs.pmnd.rs/advanced/scaling-performance
- Three.js — InstancedMesh: https://threejs.org/docs/pages/InstancedMesh
- Three.js — WebGLRenderer (setAnimationLoop, setSize): https://threejs.org/docs/pages/WebGLRenderer
- Three.js — How to dispose of objects: https://threejs.org/manual/pages/how-to-dispose-of-objects
- Three.js — Cleanup: https://threejs.org/manual/pages/cleanup.html
- DEV — A daily Sudoku with no server: seeded RNG, uniqueness checks and a human-style difficulty grader: https://practicaldev-herokuapp-com.freetls.fastly.net/cx858888prog/a-daily-sudoku-with-no-server-seeded-rng-uniqueness-checks-and-a-human-style-difficulty-grader-1ljh
- GitHub ebal/brain — Sudoku spec (difficulty by techniques): https://github.com/ebal/brain/blob/main/specs/Sudoku-SPEC.md
- iamreetesh.com — Building @reetesh/sudoku-engine: https://iamreetesh.com/blog/building-sudoku-engine
- web.dev — The viewport and its units: https://web.dev/blog/viewport-units
- MDN — prefers-reduced-motion: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- W3C WAI — C39: Using prefers-reduced-motion: https://www.w3.org/WAI/WCAG22/Techniques/css/C39
- MDN — Worker() constructor: https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker
- 100 Three.js Tips That Actually Improve Performance (2026): https://www.utsubo.com/blog/threejs-best-practices-100-tips
- web.dev / Chrome — Motion guidance (reduced motion, flashing limits): https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/motion
