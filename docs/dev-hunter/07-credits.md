# 07. 크레딧 & 라이선스

## 1. 3D 모델

| 팩 | 저작자 | 라이선스 | 사용 경로 |
| --- | --- | --- | --- |
| Car Kit | Kenney | CC0 1.0 | `models/car/` |
| City Kit — Commercial | Kenney | CC0 1.0 | `models/city-commercial/` |
| City Kit — Suburban | Kenney | CC0 1.0 | `models/city-suburban/` |
| City Kit — Industrial | Kenney | CC0 1.0 | `models/city-industrial/` |
| City Kit — Roads | Kenney | CC0 1.0 | `models/city-roads/` |
| Retro Urban Kit | Kenney | CC0 1.0 | `models/retro-urban/` |
| Nature Kit | Kenney | CC0 1.0 | `models/nature/` |
| Racing Kit | Kenney | CC0 1.0 | `models/racing/` |

- 출처: <https://kenney.nl/assets>
- CC0 1.0: <https://creativecommons.org/publicdomain/zero/1.0/>
- 개별 모델의 저작자 표시는 법적으로 필요하지 않지만, 인게임 크레딧과 이 문서에 출처를
  남긴다. 모델을 재배포/수정해도 동일하게 CC0다.

## 2. 텍스처

| 자산 | 저작자 | 라이선스 | 파일 |
| --- | --- | --- | --- |
| Asphalt PBR | Poly Haven | CC0 | `textures/asphalt_{diff,normal,rough}.jpg` |
| Grass PBR | Poly Haven | CC0 | `textures/grass_{diff,normal}.jpg` |
| Concrete PBR | Poly Haven | CC0 | `textures/concrete_{diff,normal}.jpg` |
| Goegap Road HDRI (1k) | Poly Haven | CC0 | `textures/sky.jpg` |

- 출처: <https://polyhaven.com/>
- CC0 1.0. 원본은 4k/8k이지만 웹 페이로드를 위해 1k JPEG로 축소했다.
- HDRI는 하늘 배경으로 직접 그리지 않고 `scene.environment`(간접광/반사)로만 사용한다.

## 3. 엔진 / 라이브러리

| 라이브러리 | 버전 | 라이선스 | 경로 |
| --- | --- | --- | --- |
| three.js | 0.187.0 | MIT | `vendor/three/three.module.js`, `three.core.js` |
| GLTFLoader | 0.187.0 | MIT | `vendor/three/examples/jsm/loaders/` |
| EffectComposer / RenderPass / UnrealBloomPass / ShaderPass / OutputPass | 0.187.0 | MIT | `vendor/three/examples/jsm/postprocessing/` |

- three.js 저작권: © 2010-2025 three.js authors, MIT License.
- MIT 고지는 `vendor/three/`의 배포물에 포함되어 있으며, 저장소 루트의 라이선스 정책을 따른다.

## 4. 사운드

- 모든 효과음은 `src/audio.js`의 **절차적 WebAudio 합성**이다. 샘플 파일이 없으므로
  외부 음원 라이선스가 없다.
- 엔진: 톱니/사각 오실레이터 + 저역통과 필터 + 노이즈.
- 풍절음: 루프 노이즈 + 로우패스, 속도에 비례.
- 충돌/픽업/체크포인트/UI: 짧은 오실레이터 엔벨로프.
- BGM은 사용하지 않는다(`CONFIG.musicEnabled = false`).

## 5. 폰트

- 웹폰트를 포함하지 않는다. `Bahnschrift`, `Oswald`, `Segoe UI`, `Cascadia Code` 등
  **시스템 폰트 스택**을 사용하므로 폰트 라이선스/다운로드 비용이 없다.
- 폴백은 `system-ui`, `sans-serif`, `monospace`.

## 6. 코드

- `_app/dev-hunter/**`의 HTML/CSS/JS는 이 저장소의 일부로 작성되었다.
- 레거시 `main.js`/`buildingThemes.js`는 참고 후 폐기했고, 신규 코드는 `src/`에 있다.
- 인게임 크레딧 패널(시작 화면 → CREDITS)에 모델/텍스처/엔진 출처를 요약해 노출한다.

## 7. 재배포 체크리스트

- [x] 모든 3D 모델 CC0
- [x] 모든 텍스처 CC0
- [x] three.js MIT 고지 유지
- [x] 외부 CDN/폰트/음원 런타임 의존 없음
- [x] 인게임 크레딧 + 문서 크레딧 제공
