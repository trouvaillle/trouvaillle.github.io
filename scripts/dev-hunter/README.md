# Dev Hunter 3D — 로컬 테스트 도구

`_app/dev-hunter` 게임의 브라우저 검증 도구. Chrome DevTools Protocol(CDP)로
헤드리스 Chrome을 조작하므로 별도 의존성이 없다 (Node 22+ 필요).

## 사전 준비

1. 스테이징: `pnpm content` (repo root) → `stage/` 생성
2. 정적 서버: `stage/`를 루트로 서빙 (예: `python -m http.server 8100` 을
   `stage/` 안에서 실행, 또는 다른 포트/호스트로 서빙하고 아래 환경변수로 지정).
   `favicon.png`는 postbuild가 빌드 산출물(`dist/`)에 복사하므로 `stage/`만
   서빙하면 파비콘 404가 잡힐 수 있다 — `stage/`에 복사하거나 `dist/`를 서빙할 것.
   대량 에셋을 한 번에 로드하므로 연결 대기열이 큰 서버(예: `ThreadingHTTPServer`
   의 `request_queue_size` 상향)가 안정적이다.
3. 헤드리스 Chrome (신선한 프로필 필수 — 캐시 잔존 시 구버전 파일이 보일 수 있음):

   ```sh
   chrome --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader \
     --remote-debugging-port=9223 --user-data-dir=<temp-dir>
   ```

   - `chrome`은 PATH에 있는 실행 파일명 (Windows: `chrome.exe`).
   - `--user-data-dir`은 일회용 임시 디렉토리 (`mktemp -d` 등).

## 도구

| 파일 | 설명 |
| --- | --- |
| `cdp-regression.mjs` | 전체 회귀: 메뉴 탭/페이지 핏, 차고, 주행, 조향 방향(키보드·드래그), HUD 겹침 검사, 일시정지, 음소거, 결과, 모바일 세로/가로, 콘솔·네트워크 에러 |
| `cdp-shots.mjs` | 스크린샷: 데스크톱 홈/차고/도움말/주행, 모바일 세로 홈/차고/주행, 가로 홈/주행 → `.cache/dev-hunter-shots/` |

## 실행

```sh
node scripts/dev-hunter/cdp-regression.mjs [cdpPort]   # 기본 9223
node scripts/dev-hunter/cdp-shots.mjs [cdpPort]
```

- 게임 URL이 기본값(`http://127.0.0.1:8100/app/dev-hunter.html`)과 다르면
  `DEVHUNTER_URL` 환경변수로 지정한다.
- 회귀 스크립트는 마지막에 `console errors:` / `failed requests:` 개수를 출력한다.
  둘 다 0이어야 정상이다.
