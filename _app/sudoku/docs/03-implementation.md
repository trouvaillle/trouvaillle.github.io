# 구현 결과 — Neon Sudoku

## 1. 스택과 구조

- React 19 + TypeScript 7 + Vite 8
- `lucide-react` 아이콘, `three` 직접 사용(React Three Fiber 없음), `@fontsource-variable/outfit` 자체 번들
- 테스트: Vitest (`src/game/engine.test.ts`)
- Three.js 배경과 승리 연출은 `React.lazy`로 지연 로드되어 초기 번들에서 분리된다.

```text
_app/sudoku/
  app-meta.json            상위 빌드용 메타(제목, 날짜, permalink /app/sudoku/)
  vite.config.ts           base = app-meta.json의 permalink
  index.html               viewport 확대 금지, 다크 테마 메타
  run.sh                   로컬 dev 서버(기본 40001)
  docs/                    리서치, 계획, 구현 결과
  src/
    main.tsx, App.tsx, App.css, index.css
    game/
      types.ts             난이도/공통 타입, 난이도별 목표 힌트 수
      rng.ts, bits.ts      시드 PRNG, 셔플, 비트/피어 유틸
      solver.ts            countSolutions(limit), solveBoard
      grader.ts            사람 기법 논리 등급(Tier 0/1/2)
      generator.ts         랜덤 완성 그리드 → 대칭 파기 → 유일해/난이도 검증
      generator.worker.ts  Web Worker 생성
      reducer.ts           순수 게임 리듀서(입력, 메모, 지우개, 힌트, undo/redo, 일시정지, 완료)
      storage.ts           localStorage 저장/검증/복원, 통계, 설정
      format.ts            시간/기록 포맷
      engine.test.ts       엔진/리듀서 테스트 14개
    hooks/
      usePuzzleGenerator.ts  Worker 생성 + 메인 스레드 폴백
      useNoZoom.ts           확대/축소 제스처·단축키 차단
    components/
      Header, StatusPanel, Board, ControlPanel
      Modal, HelpModal, ConfirmModal, WinModal
      ThreeBackground, CelebrationFX
    lib/audio.ts           Web Audio 합성 효과음
```

## 2. 주요 동작

- **난이도**: Easy / Medium / Hard, 기본 Medium. 난이도 변경 시 진행 중이면 확인 모달을 띄운다.
- **생성**: 랜덤 완성 그리드에서 대칭으로 칸을 제거하고 유일해(`countSolutions(..., 2) === 1`)를 확인한다. Web Worker에서 생성하며 실패 시 메인 스레드에서 생성한다.
- **입력**: 숫자 패드/키보드 1–9, 연필 모드(후보 메모 토글), 지우개, 되돌리기/다시하기, 힌트. 오답은 빨간색과 흔들림, 실수 횟수 증가.
- **저장**: `neon-sudoku:v1:game`(게임/히스토리), `neon-sudoku:v1:stats`(승리 수/최고 기록), `neon-sudoku:v1:prefs`(사운드). 새로고침 후 진행 상황·메모·시간이 복원된다. `visibilitychange` 시 자동 일시정지, `pagehide` 시 즉시 저장.
- **완료**: 타이머 정지, 기록 저장, 승리 모달, Three.js 조각 폭발(InstancedMesh 164개 + 충격파 링 3개).
- **100% 화면**: `100dvh`, 스크롤 없음, viewport 확대 금지 + JS 제스처/단축키 차단, safe-area 패딩.
- **반응형**: 모바일 세로 단일 열, 데스크톱(≥1024px·높이≥600px) 3열, 가로로 눕힌 휴대폰(높이≤599px) 컴팩트 3열.
- **접근성**: 버튼/칸 ARIA 라벨, 모달 포커스 트랩·Escape 닫기, `prefers-reduced-motion`에서 장식 애니메이션/3D 연출 최소화.

## 3. 확인한 내용

- `npm run test`: 14개 테스트 통과.
- `npm run typecheck`, `npm run build`: 통과. 산출물 `dist/index.html`의 스크립트/스타일/아이콘 경로가 `/app/sudoku/...`이다.
- `./run.sh`로 40001 포트 dev 서버 실행, `http://localhost:40001/app/sudoku/` 200 응답.
- Playwright(headless Chromium)로 dev 서버에서 41개 항목 검사 통과:
  - 390×844, 360×640, 1440×900, 844×390에서 문서/요소 넘침 없음, 콘솔 오류 없음.
  - 정답 입력, 오답 표시와 실수 증가, 지우개, 되돌리기/다시하기, 연필 메모 2개 추가, 힌트, 일시정지/계속하기.
  - 새로고침 후 게임 ID·입력 값·경과 시간 유지.
  - Easy로 난이도 변경 확인 모달 → 새 Easy 퍼즐(힌트 42개), 도움말 모달 Escape 닫기.
  - 퍼즐 완성 → 승리 모달, Three.js 승리 캔버스 마운트, 승리 기록 저장, 새 퍼즐 시작.
- 상위 저장소에서 `pnpm typecheck`, `pnpm content`, `pnpm build`, `pnpm verify` 통과. `dist/app/sudoku/`와 `dist/app/sudoku.html`이 생성되었다.
- 정적 서버로 `dist/`를 서빙해 `/app/sudoku` → `/app/sudoku/` 리다이렉트, 프로덕션 번들에서 게임 생성·입력·저장 동작과 콘솔 오류 없음을 확인했다.
- 프로덕션 빌드의 390×844, 360×640, 1440×900에서 스크롤 없음, `postbuild`가 넣은 조회수 배지와 버튼/칸 겹침 없음을 확인했다. 세로 휴대폰 화면에서는 하단 패딩 32px로 배지 자리를 확보한다.
- 모달 기본 버튼이 투명하게 보이던 문제는 팔레트 CSS 변수를 `:root`로 옮겨 수정했고, 수정 후 스크린샷으로 확인했다.

## 4. 확인하지 못한 내용과 한계

- 이 환경에는 Chrome/iOS/Android 실기기가 없어 실제 모바일 브라우저의 터치 감도, 사운드, 진동, WebGL 성능은 확인하지 못했다. Playwright는 headless Chromium + 소프트웨어 렌더링(SwiftShader)으로 실행했다.
- 화면은 스크린샷으로 확인했으나 색 대비·애니메이션의 체감 품질은 실기기에서 다시 보는 것이 좋다.
- 상위 사이트 전체를 배포하지 않았고 커밋/푸시도 하지 않았다.
