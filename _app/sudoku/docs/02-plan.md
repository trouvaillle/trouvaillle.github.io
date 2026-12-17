# 개발 계획 — Neon Sudoku

## 1. 제품 목표

- 한 화면에서 바로 플레이하는 모던 스도쿠. 설치나 서버 없이 브라우저에서 동작한다.
- 모바일 우선. 작은 세로 화면, 큰 세로 화면, 데스크톱, 가로로 눕힌 휴대폰에서도 스크롤 없이 조작할 수 있다.
- "네온 아케이드" 감성의 어두운 글래스 UI, Lucide 아이콘, Three.js 3D 배경과 물리 기반 승리 연출.

### 범위

포함:

- Easy / Medium / Hard 난이도 선택, 기본 Medium
- 랜덤 스도쿠 생성(유일해 보장), Web Worker 생성
- 하단 컨트롤러에서 숫자·연필·지우개를 먼저 고르고 보드 칸을 눌러 입력하는 방식
- 고른 숫자와 같은 숫자 강조, 충돌 및 오답 표시, 실수 · 힌트 횟수
- 타이머, 일시정지, 진행률, 난이도별 최고 기록/승리 횟수
- localStorage 자동 저장 및 복원, 사운드 on/off 저장
- 승리 모달, 3D 폭발 연출, 도움말 모달, 새 게임 확인 모달
- 키보드 조작, ARIA, reduced-motion 대응
- 100% 뷰포트, 확대/축소 차단

제외:

- 서버, 로그인, 온라인 랭킹, 멀티플레이
- 별도 2D 물리 엔진, 상태 관리 라이브러리, CSS 프레임워크
- 스도쿠 변형(킬러, X-Sudoku 등)

## 2. UX 흐름

1. 첫 방문 → Medium 퍼즐을 Worker에서 생성 → 보드가 3D 회전하며 등장. 선택된 숫자는 없다.
2. 하단 숫자 선택(또는 키보드 1–9) → 보드에서 같은 숫자가 하이라이트. 같은 숫자를 다시 누르면 해제.
3. 편집 가능한 칸 탭 → 고른 숫자가 입력됨. 같은 숫자로 다시 탭하면 지워짐. 고정 칸 탭은 무시. 숫자를 고르지 않으면 탭도 아무 동작 없음.
4. 연필 버튼(또는 N) → 연필 모드. 숫자를 고른 뒤 칸을 탭하면 3×3 후보 메모가 흐린 작은 글씨로 토글된다(같은 숫자로 다시 탭하면 해제).
5. 지우개 버튼(또는 E) → 지우개 모드. 편집 가능한 칸을 탭하면 값과 메모를 삭제(이미 빈 칸이면 변화 없음). 실행 취소/다시 실행으로 되돌리기.
6. 힌트 → 후보가 가장 적은 칸에 정답을 채우고, 힌트 횟수 증가.
7. 난이도 변경/새 게임 → 진행 중이면 확인 모달 → 새 랜덤 퍼즐 생성.
8. 완성 → 타이머 정지, 최고 기록 갱신, 승리 모달 + 3D 조각 폭발.
9. 새로고침 → 저장된 퍼즐/입력/메모/시간/기록 복원. 승리한 게임은 새 퍼즐로 시작.

### 레이아웃

- **데스크톱 (넓은 화면)**: 헤더 아래 3열 — 왼쪽(타이머, 통계, 새 게임, 팁), 가운데(보드 + 진행률), 오른쪽(입력 모드 표시, 숫자 패드, 도구 모음).
- **모바일/태블릿 세로**: 헤더 → 컴팩트 상태바(타이머, 실수, 힌트, 새 게임) → 보드 → 도구 모음 → 숫자 패드. 보드 크기는 남은 높이와 너비 중 작은 값에 맞춘다.
- **가로로 눕힌 휴대폰/낮은 화면**: 헤더를 슬림하게 하고 상태 · 보드 · 조작부를 3열로 배치한다.
- 헤더: 로고, Easy/Medium/Hard 세그먼트, 사운드 토글, 도움말.
- 보드 위 오버레이: 로딩(생성 중), 실패(다시 시도), 일시정지(숫자 가림 + 계속하기).

## 3. 화면 상태와 데이터

### 게임 상태

```ts
type GameStatus = 'loading' | 'playing' | 'paused' | 'won' | 'error';

interface Snapshot {
  board: number[];      // 81칸, 0 = 빈 칸
  notes: number[];      // 81칸, 9비트 후보 마스크
  mistakes: number;
  hintsUsed: number;
}

interface GameState {
  gameId: string | null;
  difficulty: 'easy' | 'medium' | 'hard';
  puzzle: number[];
  solution: number[];
  board: number[];
  notes: number[];
  selectedDigit: number | null; // 하단에서 고른 현재 숫자
  tool: 'number' | 'notes' | 'erase';
  mistakes: number;
  hintsUsed: number;
  elapsedMs: number;
  status: GameStatus;
  history: Snapshot[];
  future: Snapshot[];
  lastEvent: { type: InputEventType; cell?: number; seq: number } | null;
  error: string | null;
}
```

- 리듀서는 순수 함수로 두고, 타이머 틱 · Worker 응답 · 저장 · 통계 · 사운드 · 진동은 App/훅에서 처리한다.
- 보드/메모는 81칸 고정 길이 배열. 히스토리는 최대 60개 스냅샷으로 제한한다.

### localStorage 키

| 키 | 내용 |
| --- | --- |
| `neon-sudoku:v1:game` | 현재 게임 상태, 히스토리, 저장 시각 |
| `neon-sudoku:v1:stats` | 난이도별 승리 횟수, 최고 시간, 최고 기록 당시 실수 횟수 |
| `neon-sudoku:v1:prefs` | 사운드 on/off |

- 저장은 디바운스(약 350ms)하고, 읽을 때 스키마/길이/값을 검증한다. 손상 시 무시.
- `pagehide` 시 즉시 저장한다.
- 승리 상태로 저장된 게임은 다음 방문에서 새 게임으로 시작한다.

## 4. 엔진 설계

```text
src/game/
  types.ts         공통 타입, 난이도 설정, 상수
  rng.ts           mulberry32 시드 PRNG, 시드 생성, 셔플
  bits.ts          비트 유틸, box 인덱스, 유닛/피어 테이블
  solver.ts        countSolutions(limit), solveBoard
  grader.ts        사람 기법 논리 풀이(Tier 0/1/2)
  generator.ts     완성 그리드, 대칭 파기, 난이도별 생성
  reducer.ts       게임 상태 리듀서 + 선택자/헬퍼
  storage.ts       저장/복원/통계/설정
  generator.worker.ts  Worker 메시지 처리
```

### 난이도 목표

| 난이도 | 목표 힌트 수 | 논리 등급 목표 | 비고 |
| --- | --- | --- | --- |
| Easy | 42 (38–47) | Tier 0 (싱글만) | 실패 시 더 많은 힌트로 재시도 |
| Medium | 33 (29–38) | Tier 1 이하 | 목표 달성 실패 시 가장 근접한 후보 |
| Hard | 28 (24–33) | Tier 2 선호, 또는 힌트 27 이하의 Tier 1 | 유일해 항상 보장 |

단위 테스트 기준 생성 시간은 Easy 약 3ms, Medium 약 2ms, Hard 약 6ms이다. Medium 테스트 시드는 모두 Tier 0(힌트 32–33개), Hard는 모두 Tier 2로 나왔다.

### 입력 규칙

- 컨트롤러가 먼저다. 하단에서 숫자를 누르면 `selectedDigit`이 되고 보드의 같은 숫자 칸이 하이라이트된다. 같은 숫자를 다시 누르면 해제된다.
- 편집 가능한 칸(고정 숫자가 아닌 칸)을 누르면 현재 도구가 적용된다. 고정 숫자 칸은 어떤 도구로도 수정되지 않는다.
- 숫자 모드: `selectedDigit`이 없으면 칸을 눌러도 아무 동작 없다. 값이 있으면 이 칸의 숫자와 `selectedDigit`이 같을 때만 지워지고(값·메모 삭제), 아니면 고른 숫자로 덮어쓴다.
- 숫자 배치 시 해당 칸 메모 삭제 + 같은 행/열/박스의 메모에서 그 숫자 제거.
- 연필 모드: `selectedDigit`이 없으면 칸을 눌러도 아무 동작 없다. 숫자를 고른 뒤 칸을 누르면 그 숫자 비트를 토글한다(이미 있으면 해제). 값이 있던 편집 가능 칸이면 값을 지우고 메모를 쓴다. 메모는 칸 안 3×3 격자에 흐린 작은 글씨로 표시한다.
- 지우개 모드: 숫자 선택 없이도 동작한다. 편집 가능한 칸을 누르면 값과 메모를 모두 지운다. 이미 빈 칸이면 히스토리/이벤트 없이 그대로 둔다(멱등).
- 오답 배치: 실수 +1, 오답/충돌 칸은 빨간색 + 흔들림. 정답 배치: 팝 애니메이션.
- 실행 취소/다시 실행: 보드, 메모, 실수, 힌트 횟수를 함께 복원. 새 입력 시 다시 실행 스택 비움. 완료/일시정지/로딩 중에는 비활성.
- 완료 판정: 모든 칸이 정답과 같음. (정답이 유일하므로 오답이 하나라도 있으면 완료 불가)

## 5. 시각 디자인

### 토큰

- 배경: `#060814` → `#0c1026` → `#120a24` 그라데이션 + 보라/시안 글로우.
- 표면: 반투명 네이비 글래스, 1px 밝은 보더, blur, 깊은 그림자.
- 텍스트: `#f5f7ff`, 보조 `#98a4cc`.
- 난이도별 액센트:
  - Easy: 민트 `#5ef2c0` → 스카이 `#45c7ff`
  - Medium: 시안 `#62e8ff` → 바이올렛 `#9b7bff`
  - Hard: 앰버 `#ffb454` → 핑크 `#ff6b9d`
- 의미색: 오류 `#ff5c7a`, 성공 `#5cf2b5`, 최고 기록 `#ffd166`.
- 폰트: Outfit Variable(라틴/숫자), 한글은 시스템 산세리프. 타이머/숫자는 `font-variant-numeric: tabular-nums`.

### 보드

- 9×9 타일 그리드, 타일 간 얇은 간격, 3×3 경계는 오버레이 라인으로 강조.
- `container-type: inline-size`로 보드 크기에 비례해 숫자/메모/라운드 크기를 조정(`cqw`).
- 상태별 스타일: 고정 숫자, 사용자 숫자, 고른 숫자와 같은 칸 하이라이트, 오류, 힌트, 후보 메모(흐린 작은 글씨의 3×3 격자).
- 첫 등장: 원근감 있는 회전 + 페이드 인. 칸 등장은 약한 stagger.
- 입력 애니메이션: 숫자 팝, 메모 팝, 오류 흔들림, 힌트 펄스.

### 3D 배경 (`ThreeBackground`)

- 지연 로드. WebGL 실패 시 조용히 CSS 배경만 사용.
- 투명 캔버스, 카메라 z≈12, fov 50.
- 가장자리의 큰 형상 5개(토러스, 토러스매듭, 이코사헤드론, 옥타헤드론, 박스) + `InstancedMesh` 작은 큐브 26개 + 점 별.
- 화면 비율에 따라 가장자리 위치를 정규화해 모바일에서도 프레임 안에 배치.
- 포인터 패럴랙스(부드러운 보간), 느린 회전/부유. 탭 숨김 시 정지.

### 승리 연출 (`CelebrationFX`)

- 승리 모달이 열릴 때만 마운트. z-index는 모달 바로 아래, `pointer-events: none`.
- `InstancedMesh` 164개(큐브 110 + 팔면체 54). 중앙 폭발 + 좌우 하단 캐논 발사.
- 물리: 중력 -11.5, 화면 하단에 맞춘 바닥에서 반발 0.56과 마찰, 각속도 감쇠, 최대 약 9.5초 후 정지.
- 충격파 링 3개(스케일 확장 + 페이드).
- reduced-motion이면 캔버스를 만들지 않는다.

### 사운드

- Web Audio API로 합성(외부 음원 없음). 입력, 메모, 오류, 힌트, 실행 취소, 새 게임, 승리 팡파르.
- 사운드 토글은 헤더에 있으며 설정을 저장한다. 첫 사용자 제스처 이후 AudioContext를 만든다.
- 오류 시 짧은 진동(`navigator.vibrate`)을 지원 기기에서만 사용.

## 6. 반응형 · 확대 금지

- `index.html` viewport: `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover`.
- `html, body, #root`: 100% 크기, overflow hidden, overscroll-behavior none, text-size-adjust 100%.
- `.app`: `height: 100dvh` (fallback `100vh`), `width: 100%`, `touch-action: none`, 안전 영역 패딩.
- JS: `gesturestart`, 멀티터치 `touchmove`, `Ctrl/Cmd + wheel`, `Ctrl/Cmd + +/-/0` 차단.
- 컨테이너 쿼리 단위로 보드 크기 자동 계산. 미디어 쿼리로 데스크톱/모바일/컴팩트 가로 레이아웃 전환.
- 확대 차단은 접근성 권장사항과 충돌하므로 요구사항 우선으로 적용하고 문서에 남긴다.

## 7. 구현 순서

1. 프로젝트 스캐폴딩(Vite, TypeScript, 의존성, tsconfig, 스크립트).
2. 엔진(rng, bits, solver, grader, generator) + 단위 테스트로 유일해/난이도 검증.
3. 리듀서, 저장소, Worker, 생성 훅.
4. UI 컴포넌트(Board, Numpad, Actions, Status, Modals)와 스타일.
5. Three.js 배경/승리 연출, 사운드, 진동, no-zoom 훅.
6. 타입체크 · 테스트 · 프로덕션 빌드.
7. Playwright로 모바일/데스크톱/가로 화면 스크린샷 및 핵심 흐름(입력, 메모, 지우개, 새로고침 유지, 난이도, 승리) 점검 후 수정.
8. 구현 결과 문서화 및 최종 보고.

## 8. 검증 계획

- `npm run typecheck` — TypeScript 오류 0.
- `npm run test` — 생성기 유일해, 정답 유효성, 난이도 등급, 리듀서 동작(숫자 선택/칸 탭 입력/같은 숫자 해제/연필 메모/지우개 멱등/고정 칸 불변/힌트/실행 취소/완료).
- `npm run build` — 프로덕션 번들 성공, Three.js 지연 청크 분리 확인.
- Playwright — 390×844, 360×640, 1440×900, 844×390에서 스크롤 없음/보드/숫자 패드/도구 접근성, 콘솔 오류 없음, localStorage 복원, 완료 모달.
- 수동 한계: 실제 iOS/Android 기기와 WebGL 성능은 이 환경에서 확인할 수 없으면 보고서에 명시한다.

## 9. 리스크와 대응

| 리스크 | 대응 |
| --- | --- |
| Hard 퍼즐에서 목표 등급/힌트 수를 못 맞춤 | 시도 횟수 안에서 가장 근접한 유일해 퍼즐 선택, 테스트로 분포 확인 |
| Worker 미지원/실패 | 메인 스레드 동기 생성으로 폴백 |
| WebGL 미지원/컨텍스트 손실 | 캔버스 생성 실패 시 CSS 배경만 유지, 승리 모달은 정상 동작 |
| 작은 화면에서 조작부가 넘침 | 컨테이너 높이 기반 보드 축소 + 미디어 쿼리로 패딩/버튼 높이 축소 + 컴팩트 가로 레이아웃 |
| localStorage 손상/용량 | 스키마 검증, try/catch, 히스토리 60개 제한 |
| 빠른 연속 입력/모달 포커스 | 키보드 핸들러가 모달/입력 상태를 확인, 모달 포커스 트랩 |
| 모달이 `body` 포털이라 CSS 변수 미상속 | 팔레트 변수를 `:root`에 선언 |
| 상위 사이트 조회수 배지가 모바일 하단 도구와 겹침 | 세로 휴대폰 화면(≤1023px)에서 하단 패딩을 32px로 확보 |

## 10. 로컬 실행과 상위 빌드 연동

- 로컬 개발: `./run.sh` (기본 포트 40001, `PORT` 환경 변수로 변경 가능). Vite dev 서버가 `http://localhost:40001/app/sudoku/`로 뜬다.
- `vite.config.ts`는 `app-meta.json`의 `permalink`(`/app/sudoku/`)를 `base`로 사용하므로 모든 에셋 경로가 `/app/sudoku/assets/...`로 생성된다.
- 상위 저장소의 `scripts/content.ts`는 `_app/<name>/app-meta.json`이 있는 디렉터리를 빌드 가능한 하위 앱으로 인식한다.
  - `node_modules/vite`가 없으면 `npm ci` 후 `npm run build`를 실행한다.
  - 결과 `dist/`를 `stage/app/<name>/`으로 복사하고, `/app/<name>` 접근용 `stage/app/<name>.html` 리다이렉트 파일을 만든다.
  - `_app` 재귀 탐색 시 빌드 가능한 앱 디렉터리는 건너뛰어 소스/설정 파일이 그대로 복사되지 않게 한다.
  - `content:watch`는 `node_modules`, `dist`, `.git`, `.vite`, `.cache` 변경을 무시한다.
- 상위 `pnpm build` → `pnpm content`가 스도쿠를 빌드·스테이징하고, SSG 빌드와 `postbuild`(조회수 배지, sitemap 등)를 거쳐 `dist/app/sudoku/`와 `dist/app/sudoku.html`이 만들어진다.
