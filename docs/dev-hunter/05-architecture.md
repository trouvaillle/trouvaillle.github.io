# 05. 아키텍처

## 1. 모듈 구조

```
_app/dev-hunter/
├─ index.html            # HUD/메뉴 마크업 + import map + 엔트리
├─ main.js               # 부트스트랩: WebGL 확인, Game 생성, 오류 패널
├─ style.css             # HUD/메뉴/반응형 스타일 (빌드 시 그대로 서빙)
├─ src/
│  ├─ config.js          # 튜닝 상수, 자산 카탈로그, 지구/차량 데이터
│  ├─ utils.js           # clamp/lerp/damp, seededRandom, 포맷터, 그림자 헬퍼
│  ├─ assets.js          # GLB/텍스처 병렬 로딩, 재질 튜닝, clone/fit
│  ├─ input.js           # 키보드/포인터/터치/게임패드 → 액션 이벤트
│  ├─ audio.js           # 절차적 WebAudio(엔진/풍절음/충돌/픽업/UI)
│  ├─ effects.js         # 파티클 필드 + EffectComposer 체인
│  ├─ hud.js             # DOM HUD, 속도계/미니맵 캔버스, 화면/카드/알림
│  ├─ vehicles.js        # GLB 차량 팩토리, 바퀴/브레이크/언더글로우
│  ├─ world.js           # 스카이/조명/타일/건물/게이트/지구 팔레트
│  └─ game.js            # 상태 머신, 고정 스텝 루프, 물리/점수/카메라
├─ models/               # Kenney GLB 107개
├─ textures/             # Poly Haven 텍스처 8장
└─ vendor/three/         # three.js 0.187 + 사용 애드온
```

### 1.1 의존 방향

```
main.js
  └─ game.js
       ├─ config.js, utils.js
       ├─ assets.js ──► three
       ├─ world.js ───► assets/config/utils
       ├─ vehicles.js ► assets/config
       ├─ hud.js ─────► config/utils
       ├─ input.js
       ├─ audio.js
       └─ effects.js ► three/addons
```

- `game.js`만이 모든 서브시스템을 조립한다. `world`/`vehicles`/`hud`는 서로를 모른다.
- `config.js`는 순수 데이터/순수 함수만 가진다. DOM/three에 의존하지 않는다.
- `config.js`는 **TS 문법 없이** 순수 JS로 유지한다. 스테이징이 변환 없이 그대로 서빙하기 때문이다.

## 2. 부트 시퀀스

1. `main.js`가 `#game-canvas` 존재와 WebGL2 지원을 확인한다.
2. `new Game({canvas})` → `game.init()`.
3. `init()` 순서:
   `detectQuality` → `setupRenderer` → `setupScene` → `setupPost` → `setupHud` →
   `bindInput` → `AssetLibrary.load()` → `World.init()` → `CarFactory` →
   `buildPickupTemplates` → 프리뷰 차량 → `state='menu'`.
4. 실패는 `main.js`의 `.error-panel`에 스택과 함께 표시하고, 자산 일부 실패는
   `assets.failed[]`에 기록한 뒤 계속 진행한다(누락 모델은 박스 폴백).
5. `requestAnimationFrame` 루프 시작.

## 3. 상태 머신

```js
this.state = 'loading' | 'menu' | 'countdown' | 'playing' | 'paused' | 'over';
```

- 전이는 `startRun()`, `pause()`, `resume()`, `quitToMenu()`, `endRun()`에서만 일어난다.
- `update(dt)`는 상태별로 다른 일을 한다.
  - `countdown`: 타이머 감소, 월드/카메라만 갱신
  - `menu`: 프리뷰 카 회전, 턴테이블 카메라
  - `playing`: 전체 시뮬레이션
  - `paused`/`over`: 시뮬레이션 정지(렌더/HUD는 계속)
- `visibilitychange`로 탭을 벗어나면 자동 일시정지.

## 4. 고정 타임스텝

```js
const STEP = 1 / 120;
loop(now) {
  const delta = Math.min(0.1, (now - last) / 1000);  // 100ms 클램프
  acc += delta;
  let steps = 0;
  while (acc >= STEP && steps < 10) {
    update(STEP);
    acc -= STEP;
    steps += 1;
  }
  if (steps === 10) acc = 0;   // 스파이크 후 폭주 방지
  postFX.render(delta);
  requestAnimationFrame(loop);
}
```

- 물리/점수/충돌은 항상 `1/120` 초 단위로 계산 → 프레임레이트 독립.
- 렌더는 가변 델타로 1회. 10스텝을 넘기면 누적 시간을 버려 "죽음의 나선"을 막는다.
- 탭 복귀/창 드래그로 생기는 큰 델타는 100ms로 제한한다.

## 5. 핵심 데이터 흐름

### 5.1 입력 → 주행

```
keydown/pointer/gamepad
  → Input.keys / pointerSteer / gamepadSteer
  → Input.steer, brake, boost (getter)
  → Game.updatePlayer(dt)
  → run.x, run.speed, run.z, run.boostActive
```

- 액션 이벤트(`pause`, `restart`, `mute`, `confirm`, `boostPressed`)는 `Input.on()`으로 구독한다.
- `bindInput`은 `Game`이 소유하므로 UI/HUD는 입력을 직접 만지지 않는다.

### 5.2 시뮬레이션 → HUD

```
Game.updateHud()
  → hudState()  // 카메라/씬과 무관한 순수 스냅샷
  → Hud.update(state)
      → DOM text/width/class
      → drawSpeedo(state)
      → drawMinimap(state)
```

`hudState()`는 `traffic`/`pickups`를 플레이어 기준 상대 Z로 변환해 넘긴다. HUD는 씬을
직접 순회하지 않으므로 렌더 스레드와 결합되지 않는다.

### 5.3 월드 스트리밍

```
World.update(playerZ, dt, time)
  → ensureTiles(playerZ)     // 앞 11 / 뒤 2 타일 유지
  → ensureGate(...)          // 500m 단위
  → ensureDistrictSign(...)  // 720m 경계
  → 스카이/태양/안개 위치·색 갱신
  → 지난 타일/게이트 제거
```

## 6. 빌드/스테이징

이 앱은 **번들러를 사용하지 않는다.** `pnpm content`가 `_app/**`를 `stage/app/**`로
복사하고, Vite는 정적 파일로 `dist/app/**`에 넘긴다.

- 엔트리 frontmatter의 `permalink: /app/dev-hunter`(슬래시 없음)에 따라
  `_app/dev-hunter/index.html` → `stage/app/dev-hunter.html`로 평탄화된다.
- 같은 디렉터리의 HTML이 아닌 자산은 `stage/app/dev-hunter/**`로 복사된다.
  `.js/.css/.html/.md` 등 텍스트 자산은 frontmatter가 있으면 제거된다.
- `/app/dev-hunter/` 요청을 위해 `stage/app/dev-hunter/index.html`에 **meta refresh 별칭**이
  생성된다. 따라서 모든 상대 URL은 `/app/dev-hunter.html` 기준(`./dev-hunter/...`)이다.
- `src/*.js`는 `import.meta.url` 기준으로 `../models/`, `../textures/`를 찾으므로
  파일 위치가 바뀌어도 안전하다.

## 7. 오류 처리

| 상황 | 처리 |
| --- | --- |
| WebGL2 없음 | 부팅 중단 + `.error-panel` 안내 |
| 자산 일부 404 | `failed[]` 기록, `console.warn`, 게임 계속 |
| 모델 누락 | `CarFactory`/`World`가 `null` 반환, 차량은 박스 폴백 |
| 치명적 예외 | `unhandledrejection` → `.error-panel` |
| 탭 비활성 | 자동 일시정지 + 오디오 suspend |

## 8. 확장 포인트

- **차량 추가**: `MODELS.cars` + `CAR_SIZES` + `CAR_CATALOG`/`TRAFFIC_TYPES`에 항목 추가.
- **지구 추가**: `DISTRICTS`에 팔레트/건물/소품 배열 추가. `DISTRICT_LENGTH`로 길이 조절.
- **아이템 추가**: `buildPickupTemplates`/`spawnPickup`/`collectPickup`에 타입 분기.
- **HUD 확장**: `hudState()`에 필드 추가 → `Hud.update()`에서 소비.
