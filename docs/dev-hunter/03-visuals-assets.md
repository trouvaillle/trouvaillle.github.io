# 03. 비주얼 & 자산 시스템

## 1. 오픈소스 자산

모든 3D/텍스처 자산은 **CC0(퍼블릭 도메인)** 이며 저장소에 직접 포함되어 있다. 런타임
CDN 의존이 없어 GitHub Pages 오프라인/장애 상황에서도 동작한다.

### 1.1 3D 모델 — Kenney (CC0)

| 팩 | 경로 | 사용 |
| --- | --- | --- |
| Car Kit | `models/car/` | 플레이어 4종 + 트래픽 15종, GLB 17개 |
| City Kit (Commercial) | `models/city-commercial/` | 고층 빌딩, 스카이라인, 어닝 |
| City Kit (Suburban) | `models/city-suburban/` | 저층 주택, 나무, 화분 |
| City Kit (Industrial) | `models/city-industrial/` | 공장, 굴뚝, 탱크 |
| City Kit (Roads) | `models/city-roads/` | 가로등, 표지판, 공사 자재 |
| Retro Urban Kit | `models/retro-urban/` | 벤치, 쓰레기통, 덤불, 담장 |
| Nature Kit | `models/nature/` | 나무, 바위, 풀 |
| Racing Kit | `models/racing/` | 빌보드, 체커 깃발, 현대 가로등, 관중석 |

- 총 **GLB 107개**, 약 **9.2 MB**.
- Car Kit의 `car/Textures/colormap.png`는 GLB가 상대 경로로 참조하므로 함께 배포한다.
- 원본 팩: <https://kenney.nl/assets> (CC0 1.0). 개별 모델의 저작자 표시는 필요 없지만
  `docs/dev-hunter/07-credits.md`와 인게임 크레딧에 출처를 남긴다.

### 1.2 텍스처 — Poly Haven (CC0)

| 키 | 파일 | 용도 |
| --- | --- | --- |
| `sky` | `textures/sky.jpg` (1024×512) | `scene.environment` 반사/환경 조명 |
| `asphalt` | `textures/asphalt_diff.jpg` | 도로 알베도 |
| `asphaltNormal` | `textures/asphalt_normal.jpg` | 도로 노멀 |
| `asphaltRough` | `textures/asphalt_rough.jpg` | 도로 러프니스 |
| `concrete` / `concreteNormal` | `textures/concrete_*.jpg` | 보도/연석 |
| `grass` / `grassNormal` | `textures/grass_*.jpg` | 잔디 |

- 총 약 **5.7 MB**. 원본: <https://polyhaven.com/> (CC0).
- `sky.jpg`는 Goegap Road HDRI를 1k로 축소한 파노라마. 하늘 배경으로 직접 쓰지 않고
  **환경 반사/간접광**으로만 사용한다.

### 1.3 엔진

- three.js **0.187.0** (MIT), `vendor/three/`에 자체 호스팅.
- 사용 애드온: `GLTFLoader`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`,
  `ShaderPass`, `OutputPass`.
- import map으로 `three` / `three/addons/`을 매핑해 소스는 표준 import 문을 쓴다.

```html
<script type="importmap">
{
  "imports": {
    "three": "./dev-hunter/vendor/three/three.module.js",
    "three/addons/": "./dev-hunter/vendor/three/examples/jsm/"
  }
}
</script>
```

## 2. 자산 파이프라인 (`src/assets.js`)

1. **병렬 로딩**: `GLTFLoader` + `TextureLoader`를 하나의 `LoadingManager`에 묶어 진행률을
   로더 바에 표시한다. 실패한 자산은 `failed[]`에 모아 게임을 중단하지 않는다.
2. **킷별 머티리얼 튜닝**: 차량은 금속성 0.42/거칠기 0.3, 건물은 0.05/0.78, 자연물은
   0/0.9처럼 팩 단위로 PBR 값을 보정한다. `DoubleSide`는 `FrontSide`로 바꿔 오버드로우를 줄인다.
3. **템플릿 공유**: GLB는 한 번만 파싱하고 `clone(true)`로 인스턴스를 만든다. 지오메트리와
   머티리얼은 공유되므로 수백 개의 건물이 있어도 GPU 메모리는 거의 늘지 않는다.
4. **정규화 배치**: `fitModel`/`spawnModel`이 모델의 바운딩 박스를 계산해
   - 차량: 목표 **폭**에 맞춘 뒤 길이 방향으로 늘려 실제 차량 비율을 유지
   - 건물/소품: 목표 **높이**에 맞추고 바닥이 `y=0`에 닿도록 오프셋
5. **방향 규약**: Kenney 차량은 **+Z가 전방**이다. 플레이어/트래픽 모두 +Z로 달리므로
   별도 회전 없이 사용한다. 바퀴는 이름이 `/wheel/i`인 노드를 찾아 X축으로 회전시킨다.

## 3. 씬 구성 (`src/world.js`)

### 3.1 하늘과 대기

- 반지름 760m의 **셰이더 스카이 돔**을 카메라가 아니라 플레이어 Z에 고정한다.
  - 상단/하단 색, 태양 방향, 태양 색을 유니폼으로 받아 지구별로 보간한다.
  - 태양 원반(`pow(dot,420)`)과 넓은 헤일로(`pow(dot,14)`)를 더해 사진 같은 하늘을 만든다.
- `THREE.Fog(색, 70, 520)`으로 원경을 부드럽게 소멸시킨다. 지구 전환 시 안개색도 보간된다.
- 조명: `HemisphereLight` + `DirectionalLight`(태양, 그림자) + 약한 보색 `fill`.
- 태양/그림자 카메라는 플레이어를 따라 이동해 260m 그림자 범위를 유지한다.

### 3.2 타일 스트리밍

- 도로 타일 길이 **60m**. 플레이어 앞 `ceil(520/60)+2 ≈ 11타일`, 뒤 2타일만 유지한다.
- 각 타일은 다음을 포함한다.
  - 아스팔트 PBR 평면 + **절차적 도로 데칼**(512×2048 캔버스: 차선, 중앙선, 타이어 마모,
    타르 자국, 화살표)
  - 양쪽 보도/연석/잔디
  - 가로등 2개(도로 위로 팔을 뻗도록 회전)
  - 가로수 1~10그루(지구별)
  - 건물 1~3동 + 원경 스카이라인 1동
  - 지구별 소품(어닝, 벤치, 콘, 굴뚝, 바위 등)
- 타일 인덱스 기반 `seededRandom`을 사용해 **같은 구간은 항상 같은 배치**가 나온다.
- 플레이어 뒤로 벗어난 타일은 `scene.remove`로 제거한다.

### 3.3 지구 팔레트

| 지구 | 안개 | 하늘 상/하 | 태양 | 주변광 | 건물 높이 |
| --- | --- | --- | --- | --- | --- |
| DOWNTOWN | `#9db4cc` | `#2f6fb5` / `#bfd8ef` | `#fff2dd` | `#5a7ea8` | 16–34m (타워 58–104m) |
| RESIDENTIAL | `#b8c8bd` | `#3d7fb0` / `#d8e4d8` | `#ffeccd` | `#6a8570` | 8–18m |
| INDUSTRIAL | `#aba393` | `#4a5a68` / `#d6c2a2` | `#ffd7a3` | `#6d5f4c` | 11–26m |
| CENTRAL PARK | `#accbb2` | `#3b87bf` / `#cfe6cd` | `#fff6dc` | `#6f9a72` | 10–18m (건물 거의 없음) |
| NEON MARKET | `#b5a4cc` | `#2f4f8f` / `#d8b7d8` | `#ffd6ef` | `#5b4a78` | 10–22m |

### 3.4 체크포인트 게이트

- 500m마다 양쪽 기둥 + 상단 빔 + `CHECKPOINT / +12 SEC` 배너를 세운다.
- 배너/글로우는 `MeshBasicMaterial` + `toneMapped:false`로 블룸이 확실히 걸리게 한다.
- 지구 경계에는 `DISTRICT` 사인을 세워 전환을 예고한다.
- 카메라 뒤로 지난 게이트는 제거한다.

## 4. 차량 비주얼

- **플레이어 4종**: AERO SEDAN(밸런스), TRACK R(그립), NOVA X(최고속도), LUX SUV(안정).
  카탈로그의 `grips` 값이 조향 응답에 반영된다.
- **트래픽 15종**: 세단/스포츠/해치백/SUV/럭셔리 SUV/택시/밴/배달/트럭/평판 트럭/
  쓰레기차/경찰/구급차/소방차/미래형 레이스카. 가중치 랜덤으로 배치한다.
- 바퀴 회전은 속도에 비례, 브레이크 시 브레이크등 머티리얼을 점등, 충돌 시 차체가
  회전/넉백된다. 플레이어 차량에는 지면 그림자 대신 **언더글로우** 스프라이트가 붙는다.

## 5. 포스트 프로세싱 (`src/effects.js`)

`RenderPass → UnrealBloomPass(임계 0.82) → FX ShaderPass → OutputPass`

FX 셰이더가 한 번에 처리하는 것:

- 중심점 기준 **방사형 스피드 블러** (속도/부스트에 비례)
- 부스트 시 **색수차**
- 방사형 **스피드 라인**
- **비네트**
- 피격 시 가장자리 **붉은 펄스**
- 부스트 시 청록 **틴트**
- 미세 **필름 그레인**

`OutputPass`가 ACES 톤매핑과 sRGB 변환을 담당한다. 파티클은 별도의 `Points` 시스템으로
충돌/픽업/부스트/오프로드 흙먼지를 표현한다.
