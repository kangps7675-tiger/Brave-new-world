## 무엇을 왜

스레드 링크로 들어온 사람이 5~10초 빈 화면을 보고 나갔다는 지적에서 시작했습니다. 첫 화면 오른쪽 속보 데스크가 비어 있던 시간을 줄이고, 빈 자리를 종이 뼈대로 채우고, 구경만 하고 나가는 사람에게 메일 신청 문을 먼저 보이게 했습니다.

### 1. 서버 — 첫 응답이 RSS를 기다리지 않습니다

- `resolveNewsStream`이 캐시 사본을 받으면 **번역을 응답 앞에서 기다리지 않습니다**. 예전에는 `lang=ko` 요청이 D1 사본의 제목을 다시 옮기느라 10초 가까이 묶였습니다. 이제 응답은 지금 사본으로 나가고, 번역은 `repairLocalizationInBackground`가 뒤에서 채워 메모리·D1을 갈아 끼웁니다(같은 캐시 키로 한 번만).
- D1 읽기에 0.7초(`NEWS_CACHED_READ_BUDGET_MS`), 새로 긁을 때 1초(`NEWS_FIRST_RESPONSE_BUDGET_MS`) 예산을 뒀습니다. 캐시가 비어 있으면 `pending: true`인 「모으는 중」 페이로드를 먼저 내려보내고, 빌드는 백그라운드에 남겨 다음 요청이 받습니다. 약속은 취소하지 않습니다.
- `/api/news-stream`은 `pending` 응답에 `Cache-Control: no-store`와 `X-News-Pending: 1`을 붙입니다. 브라우저가 빈 사본을 붙들지 않게 하려는 것입니다.
- 워밍(`/api/news-stream/warm`)은 여덟 벌을 한 줄로 빌드하던 것을 기본 판(`lang=ko`) 먼저, 나머지는 둘씩 병렬로 바꿨습니다. 크론 한 번에 D1 사본이 갱신되게 하려는 것입니다.

### 2. 화면 — 빈 목록 문구 대신 양피지 뼈대

- `NewsFeedSkeleton`을 새로 두고, 속보 데스크(`LiveFlashDesk`)와 인텔 시트(`BottomIntelStack`)가 첫 묶음을 기다리는 동안 카드 자리를 종이 상자로 세웁니다. 화면 읽기 프로그램에는 「속보를 모으는 중…」 한 줄만 읽힙니다.
- 인텔 시트의 필터 0건에는 이유를 적고 돌아갈 문을 붙였습니다. 전장·장르 필터면 「전체 보기로 돌아가기」, 검색어면 「검색 지우기」입니다.
- `pending` 응답을 받으면 기본 폴링(2분 30초)을 기다리지 않고 4초 간격으로 최대 여섯 번 더 묻습니다.

### 3. 메일 신청 동선

- 상단 바에 「매일 아침 메일」 버튼(데스크톱)을 넣고, 속보 데스크 목록 위에 「매일 아침 메일로 받기」 줄을 걸었습니다. 둘 다 한 번에 `BriefingSignupDialog`를 엽니다.
- 창 안은 랜딩과 같은 폼(`LandingSignup`)입니다. 같은 `/api/email/subscribe`, 같은 동의 문구, 같은 확인 링크 이중 동의입니다. Escape·닫기·초점 가둠은 `useDialog`가 맡습니다.
- 폼은 창을 열 때만 받습니다(동적 import) — 첫 화면 청크에 랜딩 폼을 싣지 않습니다.

## 검증

- `npm test`: 465 파일 · 4305 테스트 통과 (새 테스트 12개 포함)
- `npm run lint`: 통과(경고만)
- `verify:maplibre` · `verify:ui-tokens` · `verify:product-spec` · `verify:workers-assets` · `verify:security`: 모두 통과
- 타입체크: 바뀐 파일과 그 import 그래프(`GlobeDashboard.tsx`, `BottomIntelStack.tsx`, NewsStream·워밍 라우트, 새 컴포넌트) `tsc --noEmit` 통과. 이 작업 환경은 프로세스당 메모리 상한(2GB) 때문에 저장소 전체 타입체크가 OOM으로 끝나, 전체 검사는 CI에 맡깁니다.
- 실측(유닛 하네스, `src/lib/news/newsStreamService.test.ts`): 느린 번역이 걸린 D1 사본과 10초짜리 새 빌드를 흉내 낸 조건에서 응답이 40~50ms에 나오고, 빌드는 백그라운드에서 이어져 다음 요청이 결과를 받습니다. 예전에는 두 경우 모두 빌드를 기다렸습니다.
- 화면 실측은 못 했습니다. 이 환경에서 `next dev`가 컴파일 중 메모리 상한에 걸려 뜨지 않았고(`--turbo`는 node_modules 심볼릭 링크 때문에 실패), Vercel 프리뷰와 e2e로 확인 부탁드립니다.

## 건드리지 않은 것

동시에 작업 중인 PR과 겹치지 않게 `MobileHomeView.tsx`·`MobileEventFeed.tsx`·`MobileTodayCards.tsx`·`MobileDeepReportView.tsx`와 보고서 프롬프트 파일은 손대지 않았습니다. 최신 `origin/main`(`bd6ecd2`, #619·#620·#621 머지 뒤) 위로 리베이스했고 충돌은 없었습니다.

머지는 하지 않았습니다. CI 5종 초록불까지 확인한 뒤 판단 부탁드립니다.
