# 09. 리스크 & 열린 질문

## 1. 리스크

| 리스크 | 영향 | 완화 |
| --- | --- | --- |
| URL 호환 누락 | SEO/백링크/댓글 유실 | Phase 0 인벤토리 + `verify-urls` CI 게이트(누락 0) |
| utteranc.es 스레드 분리 | 기존 댓글 안 보임 | pathname 완전 일치, 대표 글 수동 검증 |
| Markdown 렌더 차이 | 코드/표/이미지/수식 깨짐 | 대표 글 스냅샷, raw HTML 허용, MathJax 유지 |
| Liquid 잔재 | 이미지 경로 깨짐/빌드 실패 | shim + 미지원 태그는 빌드 에러로 조기 발견 |
| 앱 경로/자산 손실 | 게임/앱 404 또는 리소스 실패 | `_site/app`과 `.gen/app` 구조 1:1 대조, 이중 경로 |
| `perpetual` 재빌드 | 사전 빌드 자산 파손 | 소스 없음 → 그대로 복사만, 빌드 금지 |
| 대용량 assets(114MB) | CI/클론 느림, 리포 비대 | shallow clone+캐시, 필요 시 LFS/CDN 분리(별도 결정) |
| SSG 도구 호환 | 빌드 실패/유지보수 이슈 | Phase 1 스파이크, 실패 시 Vike 전환 |
| GitHub Pages 소스 전환 | 배포 중단 | legacy 브랜치/tag + 설정 롤백 리허설 |
| 런타임 의존성 증가 | 번들/유지비 증가 | 런타임 5개 제한, 빌드타임 분리, PR에서 검토 |
| 디자인 전면 교체 | 사용자 혼란/회귀 | 신규 IA 명확화, 라이트/다크/반응형 QA, 404/내비 점검 |
| FOUC(테마) | 다크에서 흰 화면 번쩍임 | head 인라인 스크립트 + `color-scheme` |
| 광고 정책/배치 | AdSense 심사/UX | 글 하단/목록에 비침습 배치, 404/에러에 광고 없음 |

## 2. 확정이 필요한 질문

1. **hidden 글 정책**: `visible:false` 7개를 (a) URL 유지 + noindex(권장) / (b) 404 / (c) 공개?
2. **앱 재작성 범위**: 이번에는 정적 유지로 확정? 추후 React 통합 계획이 있는지.
3. **플레이어 음원**: 114MB 자산을 계속 리포에 둘지, LFS/CDN으로 분리할지.
4. **검색 기능**: 초기 범위에서 제외(권장). 추후 Pagefind(정적 검색) 도입 여부.
5. **댓글**: utteranc.es 유지 확정? (대안: giscus)
6. **광고**: AdSense 위치/개수 정책, 유지 여부.
7. **폰트 호스팅**: self-host WOFF2 vs Pretendard CDN.
8. **도메인**: `trouvaillle.github.io` 유지(커스텀 도메인 없음) 확정.
9. **앱 설명 필드**: `_app` frontmatter에 `description` 추가 허용 여부(앱 카드 품질).
10. **홈 구성**: 프로필 히어로 + 앱 + 최근 글 구성이 최종안인지(섹션 순서/노출 수).

## 3. 비목표 (이번 범위 제외)

- 앱/게임의 React 재작성, UI 리디자인.
- 댓글 시스템 교체, 검색 도입, 다국어(i18n).
- 백엔드/DB/인증이 필요한 기능.
- 기존 디자인과의 시각적 동일성. (의도적으로 폐기)
- 마이그레이션 중 콘텐츠 본문 편집(자동 변환으로만 처리).

## 4. 결정 로그 (Decision Log)

| 날짜 | 결정 | 비고 |
| --- | --- | --- |
| 2026-12-13 | Jekyll → pnpm+Vite+React+TS, SSG | URL/SEO 호환 |
| 2026-12-13 | SSG + SPA 하이브리드 채택 | prerender + 클라이언트 전환 |
| 2026-12-13 | 배포는 루트 사용자 사이트 `https://trouvaillle.github.io/` | base `/`, fallback `pathSegmentsToKeep=0` |
| 2026-12-13 | UX/UI 그린필드, 기존 유산 폐기 | 새로 설계 |
| 2026-12-13 | 아이콘 Lucide | bootstrap-icons 제거 |
| 2026-12-13 | 의존성 최소주의(런타임 5개 이내) | 검증된 라이브러리만 |
| 2026-12-13 | 톤: monotone + 최소 navy/blue/sky | flat/professional |
| 2026-12-13 | 다크/라이트 지원, 기본 시스템 설정 | localStorage 오버라이드 |
| 2026-12-13 | 앱은 정적 HTML 유지 | WebGL/Worker/PWA 보존 |
