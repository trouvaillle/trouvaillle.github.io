# 03. 콘텐츠 파이프라인

Markdown을 **Node 빌드 시점**에 HTML/manifest로 컴파일한다. 클라이언트는 파서를 포함하지 않는다.

## 1. 입출력

```
입력
  _posts/**/*.md
  category/*.md            (구 카테고리 정의; 전환 후 메타데이터로 흡수)
  _app/**                  (게임/앱 정적 HTML + 자산)
  assets/music/*           (플레이어 목록)

출력
  src/generated/content.json      글/카테고리/앱/음악 manifest
  src/generated/content.d.ts      타입
  .gen/app/**                     프론트매터 제거된 앱 HTML + 자산 스테이징
```

## 2. 스캔 규칙

- 글: `_posts/**/*.md` 중 파일명이 `YYYY-MM-DD-<slug>.md`인 것만 글. (`NVIDIA.md` 등 제외)
- `date`: frontmatter `date` 우선, 없으면 파일명 날짜.
- `slug`: 파일명에서 날짜/확장자 제거.
- `categories`: 공백 구분 문자열 → `string[]`. URL은 `categories.join('/')`.
- `permalink`: `/${categories.join('/')}/${slug}/` (기존 규칙과 동일).
- `visible`: `false`면 목록/사이트맵/피드에서 제외하되 상세 URL은 생성(정책 확정 필요).
- 카테고리 트리: 모든 글의 `categories`에서 파생. `/category/<cat>/`, `/category/<parent>/<child>/`
  노드는 해당 카테고리 글 + 하위 카테고리 목록을 가진다.

## 3. frontmatter 스키마 (zod, 빌드타임)

```ts
const PostFrontmatter = z.object({
  layout: z.literal("post").optional(),
  title: z.string(),
  date: z.coerce.date(),
  categories: z.union([z.string(), z.array(z.string())]).transform(toArray),
  comments: z.boolean().default(true),
  visible: z.union([z.boolean(), z.enum(["true", "false"])]).transform(toBool).default(true),
  modified_date: z.coerce.date().optional(),
  draft: z.boolean().optional(),
});
```

- 검증 실패 시 **빌드 실패**(경고 후 진행 금지). 어떤 파일의 어떤 필드인지 메시지에 포함.
- 알 수 없는 필드는 허용하되(warn) 무시.

## 4. Liquid shim (글 무편집 호환)

현재 본문의 Liquid 사용은 사실상 두 가지뿐이다.

| 원본 | 처리 |
| --- | --- |
| `{{ "/assets/..." \| relative_url }}` | `base + "/assets/..."` 문자열로 치환 |
| `{{ "/contents/..." \| relative_url }}` | 동일 |
| `{% raw %} ... {% endraw %}` | 태그만 제거, 내부 텍스트(`{{ system_prompt }}`)는 그대로 보존 |
| 그 외 `{% ... %}` | **빌드 에러**로 처리하고 목록화(현재 0건) |

구현은 Markdown 파싱 **이전**에 문자열 전처리로 수행한다.

```ts
function liquidShim(src: string, base = "") {
  return src
    .replace(/\{%-?\s*raw\s*-?%\}/g, "")
    .replace(/\{%-?\s*endraw\s*-?%\}/g, "")
    .replace(/\{\{\s*"([^"]+)"\s*\|\s*relative_url\s*\}\}/g, (_, p) => `${base}${p}`)
    .replace(/\{%-?.*?-?%\}/g, (m) => {
      throw new Error(`Unsupported Liquid tag: ${m}`);
    });
}
```

> raw 블록 안의 `{{ }}`는 치환되면 안 되므로, raw 구간을 먼저 토큰으로 보호한 뒤 나머지를 치환하고 복원한다.

## 5. Markdown → HTML

```ts
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeSlug from "rehype-slug";
import rehypeShiki from "@shikijs/rehype";
import rehypeStringify from "rehype-stringify";

const md = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSlug)
  .use(rehypeShiki, { theme: "github-dark", /* 듀얼 테마 */ })
  .use(rehypeStringify, { allowDangerousHtml: true });
```

### kramdown과의 차이 / 대응

| 항목 | kramdown | 대응 |
| --- | --- | --- |
| GFM 표/취소선/체크박스 | 지원 | `remark-gfm` |
| raw HTML | 통과 | `rehype-raw` (dangerous 허용) |
| 각주 | 지원 | `remark-gfm` 각주 또는 `remark-footnotes` |
| heading id | kramdown 규칙 | `rehype-slug`(+ 필요 시 커스텀 slugger) |
| smart quotes/entity | kramdown 옵션 | 기본 비활성. 기존 글에 영향 없는지 샘플 검증 |
| 코드 하이라이트 | Rouge | Shiki로 교체. 언어 누락 시 plaintext 폴백 |
| 수식 | MathJax | 1차는 기존처럼 MathJax CDN 로드 유지 |

- **목표는 픽셀 동일이 아니라 의미 동일**이다(디자인은 신규). 링크/이미지/코드/수식/구조가 깨지지 않으면 된다.
- 앵커 링크 호환을 위해 heading id를 기존 `_site` 출력과 비교하는 스냅샷 테스트를 둔다(불일치 목록만 보고).

## 6. 파생 데이터

| 필드 | 계산 |
| --- | --- |
| `html` | Markdown 렌더 결과(빌드타임) |
| `excerpt` | 본문 텍스트 strip 후 200자 (기존 홈과 동일한 체감) |
| `readingTime` | 단어수/180 (기존 규칙 유지) |
| `toc` | h2~h3 추출 → `{ id, text, level }[]` |
| `headings` | `rehype-slug` id와 동일 소스 |
| `prev`/`next` | 날짜 정렬 기준 인접 글(공개 글만) |
| `related` | 같은 1차 카테고리 최신 3~5개 (태그 없음) |

## 7. 타입 (예시)

```ts
export interface Post {
  slug: string;
  title: string;
  date: string;          // ISO
  modifiedDate?: string;
  categories: string[];  // ['study','ai-engineering']
  permalink: string;     // '/study/ai-engineering/ai-engineering-1-2/'
  html: string;
  excerpt: string;
  readingTime: number;
  toc: { id: string; text: string; level: number }[];
  visible: boolean;
  comments: boolean;
}

export interface CategoryNode {
  path: string;          // 'study/ai-engineering'
  name: string;
  count: number;
  posts: string[];       // permalinks
  children: CategoryNode[];
}

export interface AppEntry {
  slug: string;
  title: string;
  date: string;
  permalink: string;     // '/app/tetris'
  href: string;          // '/app/tetris.html'
  visible: boolean;
}

export interface MusicTrack { name: string; src: string; }
```

## 8. 개발/빌드 동작

- `pnpm content` : 1회 컴파일.
- `pnpm content --watch` : `chokidar` 없이 Node `fs.watch`로 `_posts`, `_app`, `assets/music` 감시
  (의존성 최소화). 변경 시 manifest 재생성 → Vite HMR.
- manifest는 **결정적 정렬**(날짜 desc, slug asc)로 생성해 불필요한 diff를 막는다.
- 캐시: 빌드타임 결과를 `.cache/content/`에 파일 해시 기반 저장(선택, 빌드 시간 단축).

## 9. 실패 정책

- frontmatter 스키마 오류, 지원하지 않는 Liquid, 존재하지 않는 이미지 참조 → **빌드 실패**.
- 이미지 참조 검사: `src="/assets/..."`, `/contents/...`, 상대경로를 수집해 실제 파일 존재 확인.
- 실패 메시지에 `file:line`과 수정 힌트를 포함.
