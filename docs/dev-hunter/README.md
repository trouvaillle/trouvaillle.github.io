# Dev Hunter 3D — 문서

`/app/dev-hunter`의 3D 아케이드 드라이빙 게임을 **레거시 단일 파일 데모에서 프로덕션형
엔드리스 러너**로 재구축한 기록이다. 코드는 `_app/dev-hunter/`에 있고, 빌드 시 정적 자산으로
`/app/dev-hunter/**`에 그대로 스테이징된다.

## 문서 목록

| 문서 | 내용 |
| --- | --- |
| [01-analysis.md](./01-analysis.md) | 레거시 `main.js` 분석, 구조/게임성/비주얼 문제 |
| [02-game-loop.md](./02-game-loop.md) | 새 코어 루프, 시간·점수·콤보·부스트 경제, 튜닝 표 |
| [03-visuals-assets.md](./03-visuals-assets.md) | 오픈소스 모델/텍스처, 지구(district) 팔레트, 씬 구성 |
| [04-hud-ux.md](./04-hud-ux.md) | HUD 스펙, 화면 상태, 반응형/터치/접근성 |
| [05-architecture.md](./05-architecture.md) | 모듈 구조, 상태 머신, 고정 타임스텝, 데이터 흐름 |
| [06-performance.md](./06-performance.md) | 품질 티어, 드로우 콜/메모리, 적응형 품질 |
| [07-credits.md](./07-credits.md) | 라이선스와 출처, 재배포 주의점 |
| [08-roadmap.md](./08-roadmap.md) | 남은 개선 아이디어 |

## 한눈에 보기

- **장르**: 4차선 엔드리스 드라이빙, 45초 시작 타이머 + 체크포인트 연장.
- **기술**: three.js `0.187.0` (자체 호스팅), ES 모듈, 빌드 도구 없음.
- **자산**: Kenney CC0 GLB 107개, Poly Haven CC0 텍스처 8장.
- **입력**: 키보드, 포인터 드래그, 터치 버튼, 게임패드.
- **오디오**: 샘플 없는 절차적 WebAudio 신스.
- **품질**: high/medium/low 자동 강등, 고정 `1/120` 시뮬레이션 스텝.

## 실행

```bash
pnpm content           # _app/** → stage/app/** 스테이징
cd stage
python -m http.server 8100
# http://localhost:8100/app/dev-hunter.html
```

퍼머링크가 `/app/dev-hunter`(슬래시 없음)이므로 반드시 `/app/` 루트에서 열어야 한다.
`_app/dev-hunter/index.html`을 파일로 직접 열면 `dev-hunter/...` 상대 경로가 깨진다.
