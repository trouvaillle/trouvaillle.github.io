# 10. 빌드 성능

빌드 구간을 나눠 측정하고, 병목만 줄인다. 측정 환경: WSL2, 프로젝트가 Windows 드라이브
(`/mnt/b`, drvfs)에 있고, Node 22.12.0 / pnpm 12.16.1 / nproc 16.

## 1. 구간별 측정

| 구간 | 변경 전 | 변경 후 |
| --- | --- | --- |
| `pnpm content` (콜드) | 32.5s | 32.5s (병렬 8) |
| `pnpm content` (웜, 변경 없음) | 32.5s | **0.9s** (해시 캐시 적중 50/50, 실행 벽시계 17s) |
| Vite 클라이언트 빌드 | 19.0s | 18.9s |
| SSR 빌드 | 0.6s | 0.4s |
| 72개 페이지 렌더 | 12s | 12s |
| 정적 자산 복사 (114MB) | 7.2s (`cp -a`) / 플러그인 내부에서 수십 초 | 17s (`fs.cp`, 병렬) |
| `vite-react-ssg` CLI 로드 | **117s** (jsdom ESM 로드) | 50s (아래 4절) |
| `pnpm build:site` | 2m46s | 1m8s |
| 전체 `pnpm build` | 3m56s | **1m54s** |

전체 시간이 크게 줄지 않은 이유는 CLI 로드 117초가 환경(파일 시스템) 때문이고, 나머지 구간은
줄었기 때문이다. CI(Ubuntu, ext4)에서는 이 로드 지연이 없다.

## 2. 적용한 변경

1. **글 렌더 캐시** (`scripts/content.ts`)
   - `sha1(CACHE_VERSION + 경로 + 본문)` 키로 렌더된 HTML을 `.cache/content/<key>.json`에 저장.
   - 적중 시 Liquid/Math/Shiki를 건너뛴다. 이미지 검증은 그대로 수행한다.
   - `.cache/`는 gitignore. CI는 `actions/cache`로 `.cache/content`를 복원한다.
2. **글 컴파일 병렬화**: `mapLimit(postFiles, 8, compilePost)`. Shiki 프로세서는 공유한다.
3. **중복 `pnpm content` 제거**
   - `build` = `pnpm content && pnpm build:site`
   - `build:site` = `vite-react-ssg build && pnpm site:postbuild`
   - `build.sh`와 워크플로는 `pnpm content` 1회 + `pnpm build:site`만 실행한다.
4. **정적 자산 복사를 postbuild로 이동**
   - 빌드 중에는 `vite-plugin-static-copy`를 쓰지 않는다(dev 서버에서만 사용).
   - `scripts/postbuild.ts`가 `assets`, `contents`, `stage/app`, `favicon.png`, `robots.txt`,
     소유확인 파일을 `fs.cp`로 병렬 복사한다.
   - 기존에는 플러그인이 `dist/app/stage/app/**`에 중복 복사하던 쓰레기가 있었다. 지금은 없다.
5. **Vite/SSG 설정**
   - `build.reportCompressedSize: false` (gzip 크기 계산 생략)
   - `minify: "esbuild"`, `cssMinify: "esbuild"`, `assetsInlineLimit: 4096`
   - `ssgOptions`: `formatting: "none"`, `beastiesOptions: false`, `concurrency: 20`,
     `dirStyle: "nested"`, `includedRoutes`는 `content.json`의 `renderPaths`만 사용
6. **`node-linker=hoisted`** (`.npmrc`)
   - pnpm의 깊은 `.pnpm` 심볼릭 링크 대신 평평한 `node_modules`를 쓴다.
   - 이 환경에서 `jsdom` import가 80초 → 0.6초로 줄었다(단, SSG CLI는 여전히 느리다: 4절).

## 3. 캐시 무효화 규칙

- 본문·경로가 바뀌면 키가 바뀐다.
- 렌더러(플러그인/설정)를 바꾸면 `CACHE_VERSION`을 올린다.
- 캐시를 버리려면 `rm -rf .cache` 후 `pnpm content`.

## 4. 이 환경의 특이사항 (WSL + `/mnt/b`)

`vite-react-ssg` CLI는 시작할 때 `jsdom`을 정적으로 import한다. 심볼릭 링크가 깊은 pnpm
레이아웃에서는 `strace` 기준 **약 15,000회 시스템 콜, 평균 5ms**가 발생해 75초를 기다렸다.
프로세스 CPU 사용은 2초 남짓이라 코드 문제가 아니라 드라이브 지연이다.

- `node-linker=hoisted` 적용 전: `time node node_modules/vite-react-ssg/bin/vite-react-ssg.js --help` → 약 113초
- 적용 후: 같은 명령 → 약 50초, root에서 `node -e "import('jsdom')"` → 0.6초
- CI(Ubuntu, ext4)는 이 지연이 없다. 로컬에서만 발생하는 비용으로 본다.
- CLI를 esbuild로 단일 파일 번들하면 1초로 줄지만, jsdom의 `cssstyle`/`parse5` 내부가
  번들에서 깨져 사용하지 않는다.

## 5. 재측정 방법

```bash
export PATH="$PWD/.tools/bin:$PATH"   # 로컬 Node 22
rm -rf .cache && time pnpm content    # 콜드
time pnpm content                     # 웜
rm -rf dist && time pnpm build
pnpm verify
```

`scripts/content.ts` 로그의 `(render cache: N hit / M miss)`로 캐시 상태를 확인한다.
