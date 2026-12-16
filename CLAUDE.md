# CLAUDE.md

이 프로젝트(VerdictGlobe, 2026-12-16까지 임시 이름은 conflict-view)에서 에이전트가 작업할 때 지켜야 할 규칙.

## 이 문서 갱신 (상시, 2026-12-15)

코드의 방향이나 사실이 바뀌면 같은 PR에서 이 문서의 해당 항목도 고친다. 이 문서를 근거로 말하기 전에 코드에서 한 번 확인한다. 오래된 문장을 그대로 믿어 틀린 답을 한 적이 있다(이메일 항목).

## AI 문체 방지 규칙 (상시, 2026-12-10)

화면 카피, 안내 문구, 빈 상태·오류 문구, 양피지·브리핑·심층 보고서 본문, README·문서, 커밋 메시지와 PR 본문에 모두 적용한다. 글을 쓰거나 고치기 전에 `.cursor/skills/humanizer/SKILL.md`를 읽고, 마친 뒤 아래 목록으로 다시 검수한다. 검수에서 걸린 문장은 커밋하지 않는다.

### 쓰지 말 것

- 번역투: `~를 통해`(`~로`, `~해서`로), `~에 있어서`(`~에서`, `~는`으로), `~하는 것이 중요합니다`(무엇이 왜 중요한지 문장으로 쓴다), 필요 없는 피동(`되어집니다`, `지어집니다`).
- 기계적 패턴: `첫째/둘째/셋째` 나열, 항목마다 같은 길이로 끊는 문장, 셋씩 묶는 습관, `—`를 기본 연결어로 쓰기. 한 문장에 대시를 두 번 넘게 쓰지 않는다. `표시 — 새 탭에서 열기`처럼 라벨을 가르는 자리는 저장소가 이미 쓰는 방식이니 그대로 둔다.
- 상투어와 과장: `혁신적인`·`압도적인`·`완벽한`·`차세대`·`강력한`, 영어 `delve`·`seamless`·`unlock`·`elevate`·`pivotal`·`landscape`·`testament`·`robust`·`leverage`, `not just X but Y`와 `It's not X, it's Y`.
- 앞 문단을 되풀이하는 마지막 한 문장(`~라는 뜻입니다`, `That is the real win.`).
- UI 슬롭: 보라색 그라데이션, 이모지 도배, 뜻 없는 배지와 광채, 숫자 없이 분위기만 내는 문구.
- 화면에 없는 기능을 `준비 중` 표시 없이 있는 것처럼 쓰기.

### 지킬 것

- 숫자·날짜·출처·판정(`확인`·`유력`·`자료 없음`)·한계 문구는 문장을 다듬어도 값과 뜻을 바꾸지 않는다.
- 한국어 종결·조사는 `src/lib/koreanProseRules.ts`를 따른다. 이 문서와 부딪히면 그쪽이 우선이다.
- 화면 문구는 한 문장에 한 가지만 말한다. 짧게 쓸수록 좋다.
- 고유명사·전문용어는 아래 규칙대로 처음 한 번 풀어 쓴다.

### 규칙이 사는 곳

화면 문구 규칙은 이 문서에, 프롬프트 규칙은 `src/lib/llm/deskStyle.ts`에 있다. 보고서·브리핑·요약 프롬프트를 새로 만들거나 고칠 때는 `deskStyle()` 또는 `withDeskStyle()`을 붙인다. `src/lib/llm/deskStyle.test.ts`가 공용 블록을 싣지 않은 프롬프트와, 예전 보고서가 되풀이하던 기계적 문구가 코드로 돌아오는 것을 잡는다. 규칙을 바꾸면 두 곳을 같이 고친다.

### 커밋 전 검수

1. 소리 내어 읽었을 때 사람이 말하듯 읽히는가.
2. 위 목록에 걸리는 문장이 남아 있는가.
3. 빼도 뜻이 같은 수식어·접속사가 있는가.
4. 사실·수치·출처가 원문 그대로인가.

## 유저 인사이트 / 브리핑 설명 톤

유저에게 보이는 인사이트·브리핑·뉴스/경제 인사이트 문구를 쓰거나 고칠 때는
`.cursor/skills/insight-eli5/SKILL.md`(ELI5 기반)를 따른다.
기본 청중은 비전문가 성인 유저이며, Age 5 장난감 비유는 쓰지 않는다.

## 영유권 클레임 등 briefing류 텍스트 작성 규칙

`territorialDisputeEpisodes.ts`의 `briefing`/`briefingEn`/`presentLinkKo`/`presentLinkEn`,
그리고 같은 패턴을 따르는 다른 데이터 파일의 서술형 필드를 쓸 때 아래를 반드시 지킨다
(2026-09-16 확정, `scripts/fetch-territorial-claims.js` 남아시아 클레임 초안 작업 중 정리됨):

1. **전문용어·약어는 처음 등장할 때 괄호로 뜻을 풀어준다.**
   예: "LAC(실질통제선, 조약으로 측량된 정식 국경이 아니라 양측이 서로 다르게 인식하는
   실질 접촉선)". 지명·조약명처럼 고유명사인 경우도 낯설면 한 번은 괄호로 맥락을 준다
   (예: "1816년 수가울리조약(당시 네팔 왕국과 영국 동인도회사가 맺은 조약)").

2. **"마찰이 산발적으로 재발한다", "긴장이 지속된다" 같은 추상적·관료적 요약 문구 금지.**
   대신 현장에서 실제로 무슨 행동이 벌어지는지를 구체적 메커니즘으로 쓴다 — 누가 뭘 막고,
   뭘 부수고, 무엇으로(총인지 곤봉인지) 싸우는지, 왜 그런 방식으로 싸우는지(예: 국경협정상
   총기 금지)까지 포함. "실효지배가 순찰·초소·도로 경쟁으로 그때그때 다시 정해진다" 처럼
   메커니즘을 먼저 설명한 뒤, 그 메커니즘이 실제로 작동한 구체적 사건(연도·지명 포함)을
   순서대로 붙이는 구조를 기본으로 한다.

3. 2001년 이후(ICOW Territorial Claims 데이터셋의 커버리지 종료 시점) 상황은 반드시
   웹서치로 검증 후 반영한다 — 학습 지식만으로 채우지 않는다. `resolved=-9`(미해결)는
   "2001년 데이터 마감 시점 기준 미해결"이라는 뜻이지 "지금도 그렇다"는 보장이 아니므로,
   그 사이 실제로 해결된 케이스(예: 인도-방글라데시 벵골 엔클레이브, 2015년 국경협정으로
   해결됨)는 각주로 명시한다.

4. `briefing`/`presentLink` 초안은 스크립트가 자동 생성하지 않는다(TODO 플레이스홀더만
   생성) — 이 문서의 규칙을 따라 LLM이 초안을 잡고 필성이 검수하는 2단계 워크플로를 유지한다.

## 2026-12-15 첫 화면 정리: 자동 순회·영토분쟁·허브 탭 삭제

상단 띠의 자동 순회(Sentinel), 영토분쟁 탭, 허브 탭과 거기에 딸린 영토분쟁 창·핫스팟 패널·영유권 에피소드 데이터를 지웠다. 묻기 버튼과 AS OF 날짜 바는 지우지 않고 `src/lib/firstScreenChrome.ts`의 플래그(`SHOW_TOP_BAR_ASK_BUTTON`, `SHOW_TIME_SCRUBBER`)로만 숨겼다.
- 지도 위 허브 마커, 뉴스 전장 필터, `AxisArmsPanel`·`AxisRegimePanel`은 허브 데이터(`HUB_DEFINITIONS`, `hubNav.ts`)를 그대로 쓰므로 남겼다. 허브 탭이 없어도 이 코드는 살아 있다.
- 오버레이 큐의 `"intro"` 슬롯은 어디서도 안 쓰지만 테스트 네 파일이 참조해서 남겨 뒀다.
- 지도 레이어 「분쟁·영토」와 `disputeAlerts`는 탭과 별개라 그대로다.

## 새 기능·레이어 추가 기준 (2026-10-17)

새 레이어·패널·모드는 **케이스 파일(기사 확인)의 증거 또는 판정에 연결될 때만** 노출한다.
발전소·철도·케이블·사일로·국경선처럼 속보의 원본이 아닌 지도 백과는 넣지 않는다. 그 층은 `src/lib/layerLab.ts`에서 항상 꺼 두고, 데이터 파일은 저장소에 두지 않는다. `NEXT_PUBLIC_LAB=1`로 되살리지 않는다.
예외 하나: 지구본 둘레의 해·달과 뒤쪽 하늘(`CelestialOverlay`·`StarField`, 2026-12-16)은 케이스 파일과 무관한 배경이다. 값은 `src/lib/celestial.ts`가 날짜로 직접 계산하고 외부 호출은 없다. 아래 「2026-12-16 실제 하늘」을 따른다. 클릭을 받지 않고, 해·달은 레이어 패널 「배경 → 해와 달」(`showCelestial`, 기본 켜짐)에서 끈다. 속보·판정 화면 위로 올라오지 않는다.
화면 모드는 지정학 하나이며, 위성(세슘) 모드는 2026-11-06에 막고 4단계에서 코드까지 없앴다(아래 세슘 제거 항목).

## 2026-10-20 방향 번복 — 전체 버전 복원

같은 날 해역 대시보드로 줄였던 것(SeaDashboard 중심)을 되돌리고 전체 지정학 버전(`archive/geopolitics-full` 기준)을 기본으로 복원했다.
이유: 무료로 넓게 보여줄 전체 버전이 있어야 그 위에 프리미엄(해역 판단·알림)을 얹을 수 있다.
해역 축소판 코드와 이날 추가된 것(에너지 시설 피격, 양피지, 진영 면 등)은 복원 직전 `main` 커밋 이력에 남아 있다.
복원하면서 유지한 수정: Google Fonts 로컬화(빌드 안정성), MapLibre 워커의 버전 경로(`/maplibre-gl/<버전>/`).

## 2026-11-11 제품 방향 — 근거로 확인하는 지정학 속보 (첫 화면 = 속보 중심)

「Conflict-view 큰 그림 정리」 문서대로 방향을 바꾼다. 지구본 위에 지정학 속보를 찍고, 소식마다 출처와 확인 상태(확인·유력·자료 없음)를 붙이며, 이메일 브리핑(주 4회)으로 이어 준다. 해운은 폐기하지 않고 첫 연재 주제로 둔다.
- 랜딩 문구는 이 방향을 말한다. 아직 화면에 없는 것(국가 이니셔티브·분기점·시나리오·직접 판정·주 4회 메일)은 반드시 「준비 중」으로 적고, 이미 있는 것처럼 쓰지 않는다. 무료 범위는 미정이라고 쓴다.
- 신규 방문자의 첫 지구본 화면은 속보 중심이다(완료). 기본 패키지 `breaking`(`viewPackages.ts`), 레이어는 `firstScreenLayers.ts`의 `FIRST_SCREEN_BREAKING_ON/OFF`. 지구본은 마운트 때 `loadLayerPrefs()`만 읽으므로 레이어는 `layerPrefs.ts`의 `firstVisitLayerPrefs`에서 정해진다. 해운 패키지(`maritime`)와 그 레이어는 「무엇을 볼까요 → 해운 위험」용으로 남아 있다.
- `src/lib/firstScreen.test.ts`가 랜딩 약속과 첫 화면 레이어를 맞춰 지킨다. 레이어를 바꾸면 랜딩 문구와 이 테스트를 같이 고친다.
- 새 레이어·패널은 위 「새 기능·레이어 추가 기준」을 그대로 따른다. 케이스 파일의 증거나 판정에 연결될 때만 노출한다.
- 이메일(2026-12-15 코드 기준): 매일 한국시간 아침 7시(UTC 22:00, `EMAIL_DIGEST_CRON`)에 일간 브리핑이 한 번 나간다. 구독자가 저장한 국가·언어로 한국어 판(`kr`)과 영어 글로벌 판(`global-en`)이 갈리고, 글로벌 판은 고른 언어로 하루 한 번 번역한다. 내용은 전선별 새 소식과 공식 문서 원문이며 한국어 판에는 한국 시사점이 붙는다. 해운 요약은 본 브리핑을 못 만들었을 때의 대체용이다. 분야 7개 심층 보고서는 선택 가입이고 분야마다 정해진 요일에 간다. 코드는 `workers/cron-ingest/src/emailSub.ts`와 `src/lib/insight/dailyBriefingDispatch.ts`다. `RESEND_API_KEY`와 `EMAIL_FROM`이 없으면 아무것도 보내지 않으므로 실제 발송 여부는 Resend 대시보드로 확인한다. 동의 문구(`emailConsent.ts`)와 랜딩 설명은 이 내용과 맞춰 둔다. 주 4회 발송은 만들지 않았다(`주 4회`라고 쓰지 않는다).

## 전략 투자 속보 (2026-12-16)

투자 화면은 꺼져 있어 경제 피드의 시장 속보(연준·금리·실적)는 그대로 첫 화면에 안 올린다. 예외 하나: 정부·국부펀드·국영기업·외국 자본이 항만·반도체·핵심광물·해저케이블·데이터센터·조선·송유관에 돈을 넣거나, 투자 심사(CFIUS, 대외투자 규제)가 걸린 기사는 어느 나라 것이든 지정학으로 본다. 미중이 가장 크게 걸릴 뿐 별도 조건이 아니다.
- 판별은 `src/lib/news/strategicInvestment.ts`. 돈이 움직이고, 전략 분야이고, 정부·국영·국부펀드 같은 국가 주체나 외국 자본이 있어야 통과한다(미중은 따로 한 번 더 잡는다). 투자 심사는 중국이 같이 나오면 분야 단어가 없어도 통과한다.
- 오탐을 막는 장치. 정부·보조금·외국인 투자 같은 흔한 말만 있으면 통과하지 못하고, 금액이나 이미 벌어진 거래 동사가 같이 있어야 한다. 계획·전망·검토·해설 글은 탈락한다. 국부펀드·국영기업·CFIUS처럼 이름만으로 국가 자본이 분명한 주체는 이 조건 없이 통과한다. 속보로 올릴 때는 출처가 Tier 1·2일 때만 인정한다.
- 사례집은 `strategicInvestment.cases.json`. 피드에서 오탐이나 누락을 보면 한 줄을 더하고 판별을 고친다. 테스트(`strategicInvestment.cases.test.ts`)가 그 줄을 그대로 돌린다.
- `breakingFlash.ts`의 `shouldOpenBreakingFlash`가 경제 피드 기사 중 이 판별을 통과한 것만 지정학과 같은 등급 창(S, A 7 이상 25분)으로 띄운다. 정세 쪽 `conflictEligible`에도 같은 판별을 더했다.
- 수집은 `feedCatalog.ts`의 「Sovereign Funds · Strategic Stakes」, 「US–China Investment Screening」, 「Strategic Investment · Emerging Regions」 세 검색이 더한다.

## 매크로 신호 (2026-12-16)

예측 시장 팝오버(마켓 화면) 헤더 아래에 매크로 세 줄을 세운다. 연준 금리 경로, 미국 장단기 금리차(10Y-2Y), 사안별 원자재 반응이다.
- 금리 경로는 폴리마켓 `fed`·`fomc` 태그의 `Fed Decision in <달>?` 사건만 읽는다(`src/lib/macro/ratePath.ts`). 결과 이름의 bp를 붙여 확률 합을 1로 맞추고, 기대 변화와 중앙값을 낸다. 계단선은 회의별 기대 변화를 더한 누적값이다.
- 회의 결정일은 마감 ISO를 미국 동부 날짜로 옮긴 값이다. UTC 날짜는 하루 어긋날 때가 있다.
- 금리차는 `fredgraph.csv?id=T10Y2Y`(키 없음, 3시간 캐시)에서 읽는다. 결측은 `.`이고, 없는 series는 404 HTML이라 `content-type`을 확인한다. 0 미만이면 역전, 마지막 역전일은 전체 이력에서 찾는다.
- 원자재는 `/api/stock-tickers`와 **같은 캐시 키**를 쓰는 `src/lib/macro/commodityFeed.ts`에서 시세만 받고, 사안별 묶기는 화면이 지금 목록에 맞춰 한다(`commodityReaction.ts`).
- 못 받은 값은 비운다. 0%나 0bp로 채우지 않는다. 같은 이유로 새 사건 이름 규칙이 바뀌면 `ratePath.ts`의 정규식과 `docs/macro-intelligence.md`를 같이 고친다.
- 다른 열린 PR과 부딪히지 않게 코드는 `src/lib/macro/*`·`src/app/api/macro-signals`·`src/components/globe/macro/*`에만 두고, `PolymarketPanel.tsx`는 마운트 한 줄만 건드린다.

## 속보 ↔ 시세 연결 (2026-12-16)

위쪽 속보 배너 아래에 그 속보와 걸리는 자산 1~2개를 심볼·전일 대비 등락률·미니 스파크라인 칩으로 붙이고, 칩을 누르면 속보가 들어온 시각에 세로선 핀을 꽂은 시세 창이 열린다.
- 칩은 `src/lib/breakingMarketLink.ts`의 `pickBreakingMarketChips`가 고른다. 원자재 사안은 `macro/commodityReaction.ts`의 `themesInText`(중동·호르무즈 → 브렌트유·WTI, 우크라이나·흑해 → 밀, 중국·관세 → 구리, 유럽·LNG → 천연가스)를 쓰고, 금(`GC=F`)·VIX(`^VIX`)만 이 모듈 사전에 더한다.
- 값은 `/api/stock-tickers` 응답에 실제로 있는 것만 쓴다. 등락률이 없거나 스파크라인 점이 2개 미만인 종목은 칩을 만들지 않고, 매칭이 없으면 자산 줄 자체가 서지 않는다.
- 핀은 `sparklineAt`(스파크라인 점의 시각)으로 위치를 잰다. Yahoo 일봉·Databento `ts_event`·FRED 관측일에서 채우고, 응답 시각 `receivedAt`으로 마지막 점(오늘 아직 안 끝난 봉)의 시각을 맞춘다(`axisTimesWithQuote`). 시간축이 없거나 속보 시각이 범위 밖이면 핀을 찍지 않고 그 사실만 적는다.
- 칩을 누르면 `focusBreakingMarket`이 상태를 세우고 `BreakingMarketPinWindow`(GlobeDashboard에 상시 마운트)가 창을 그린다. 같은 상태를 `IntelRelatedMarketsPanel`의 카드 스파크라인도 읽어 해당 자산 카드에 같은 핀을 꽂는다.
- 배너의 매칭 글은 `flashAlert.text`(제목·본문·원문)다. `arrivalWatch`가 속보 도착 알림을 세울 때 같이 넘긴다.

## 조직도 칸 숫자 배지 (2026-12-16)

왼쪽 도구 독의 「조직도」 칸 모서리에 최근 30일 안 신임·역할 변동 건수를 숫자로 붙인다(`src/lib/leadership/dockBadge.ts`, 칸 컴포넌트는 `LeftIconDock`의 `badge`). 0이면 숫자를 달지 않는다. 세는 기준일은 오늘이 아니라 자료 확인일(`LEADERSHIP_AS_OF`)이라, 자료를 새로 확인하지 않으면 숫자가 그대로다. 마우스를 올리면 뜨는 설명에 건수, 교체 예정(지명만 된 자리) 건수, 자료 기준일이 같이 나온다.

독 칸의 아이콘은 이모지가 아니라 `src/components/globe/dockIcons.tsx`의 선 아이콘이다(2026-12-16). 새 칸을 달 때도 이모지를 쓰지 않는다. 다른 단추의 이모지는 `src/components/ui/LineIcon.tsx`에서 이름으로 골라 바꾼다(2026-12-16에 `src/components`의 그림 이모지를 모두 바꿨고, `LineIcon.test.ts`가 이 폴더에 다시 들어오는 것을 잡는다. ⚙·✓·▲ 같은 글자 기호는 허용한다). 선택된 칸은 왼쪽 막대와 `cv-layer2` 면으로 보이고, 예측시장 칸은 맨 아래에 둔다. 예측시장 칸(`PolymarketNavChip`의 `rail`)도 같은 `cv-*` 면 색을 쓴다. 칸을 누르면 가운데 큰 창(폭 64rem, 뒤에 막)이 뜬다. 작은 팝오버에는 매크로 신호·일정·목록이 눌려 들어가 읽을 수 없었다. 창과 상단 칩(`chip`)은 아직 베이지다.

## 서비스명 = VerdictGlobe (2026-12-16)

서비스명은 **VerdictGlobe**다. 사용자에게 보이는 이름은 `src/lib/brand.ts`(`BRAND_NAME`)만 거쳐 쓴다. 옛 이름(Strait Desk·Brave New World·GeoWatch·CONFLICT-VIEW)은 화면에 남기지 않는다.
- 브랜드 표기(`CONFLICT-VIEW`)는 2026-12-16 PR에서 `VerdictGlobe`로 바꿨다. 코드·테스트·메일 제목·앱 표시 이름·OG 카드가 여기 해당한다.
- **주소는 아직 옛 것을 쓴다.** 도메인 `verdictglobe.com`은 2026-12-21에 사서 연결한다. 그전에는 `NEXT_PUBLIC_SITE_URL` 기본값이 `https://conflict-view.vercel.app`이고, canonical·OG·공유·메일 링크·네이티브 앱이 여는 주소·User-Agent에 적힌 URL은 전부 이 값이다. 도메인을 붙이는 날 환경 변수만 바꾼다.
- 인프라 식별자는 바꾸지 않는다: localStorage·IndexedDB 키 `straitdesk-*`, 설정 파일 `src/config/straitdesk.config.ts`, 도메인 `straitdesk.app`, 외부 호출 User-Agent `StraitDesk/…`·`ConflictViewBot/…`·`conflict-view/0.2`, npm 패키지명 `strait-desk`, Cloudflare 워커 `conflict-view-ingest`, D1 `conflict-view-db`, R2 `conflict-view-data`, 앱 id `com.philsolution.conflictview`. 바꾸면 방문자 설정·배포·스토어 등록이 끊긴다.
- 이미지로 구워진 이름은 코드로 못 바꾼다. `public/brand/og-1200x630.png`는 2026-12-16에 VerdictGlobe로 다시 그렸다. 같은 방식(Playwright로 1200×630 캡처)으로 다시 만들 수 있다.

## 2026-11-06 세슘(위성) 제거

세슘은 뺀다. 지금 방향(근거 확인·연결·이니셔티브·시나리오·분기점)에서 세슘이 핵심인 곳이 없고, 번들·성능·유지보수 부담만 남기 때문이다.
- 1단계(완료): `SATELLITE_ENABLED = false` 스위치로 위성 진입을 전부 막았다(「위성으로 보기」 버튼, 모드 전환·부팅 복원, 진입 게이트·모드 스위처의 위성 항목). 빌드에서 세슘 에셋 복사도 뺐다. 스위치 파일(`satelliteAccess.ts`)은 4단계에서 지웠다.
- 2단계(완료, 2026-11-12): 묶음 PR로 죽은 코드를 지웠다. A(#426) 세슘 지구본·전용 훅·`satelliteLayers`, B(#428) `cesium` 패키지·에셋 스크립트·그리기 함수.
- 3단계(2026-11-12): 위성 전용 관측대 UI(하루 스크러버·해협 투어·리플레이·센서 칩·범례)와 녹화(`cesiumRecordClip`)를 지웠다.
- 4단계(완료): 위성 뷰어 모드 자체를 걷어냈다. `ViewerMode`에서 `"satellite"`를 빼고(`"live"`는 lab용으로 남김), GlobeDashboard와 훅의 `isSatelliteViewer`·`viewerMode === "satellite"` 분기, 세슘 핸들(`satelliteHandle.ts`)·관측 체험/페이월(`observeAccess.ts`, `ObservePaywallOverlay`)·확인 배너(`FlyToConfirmBanner`)를 지웠다. 속보·워치보드의 「위치로 가기」(`switchToObserveAndFly`, 이름만 옛것)는 이제 모드 전환 없이 지도에서 바로 flyTo만 한다. 옛 `?mode=satellite` 링크와 저장된 위성 모드는 지정학으로 열린다. `next.config.mjs`의 `swcMinify: false`도 뺐다(Next 14 기본값 true로 복귀).
- 4단계 뒤에 남은 것: `satellite-eye` 패키지 id(`viewPackages.ts`), 안 쓰이던 컴포넌트 `LiveuaFlashParchment`·`IntelDeskTipCard`·`TheaterSitrepBook`·`LiveuaEventFocusCard`는 2026-12-16에 지웠다(`LiveuaFlashToast`는 GlobeDashboard가 쓰고 있어 남겼다). 그 상태(`theaterSitrepRegion` 등), 항상 닫히는 `incidentSpace` 사건 창, `docs/` 옛 문서의 위성 설명(문서 상단에 제거 표시를 달았다). 별도 PR로 지운다.

## 색 토큰 (2026-12-15)

어두운 면의 색은 IBM Carbon g100 값을 따른다. `globals.css`의 `--cv-*`가 원본이고 tailwind에서는 `bg-cv-layer`, `border-cv-line/40`, `text-cv-text-2`로 쓴다. 베이지 양피지는 사건 파일과 보고서에서만 `cv-paper`·`cv-ink` 계열로 쓰고, 어두운 면에 섞지 않는다.
- 새 코드에서 hex나 `sky-200/15` 같은 임의 값으로 면 색을 정하지 않는다. 기존 화면은 한 면씩 PR 하나로 옮긴다.
- 옮긴 면: 상단 띠(`HoverNav`), 왼쪽 도구줄, 레이어 칩, 수신 띠, 랜딩, `/corrections`, `/lead-record`. 나머지는 아직 옛 값이다. 랜딩은 형광 초록 `cv-neon`, 바탕 `cv-void`, 테두리 `cv-hairline`을 따로 쓴다. 앱 안의 판정 초록 `cv-ok`와 겹치지 않게 하려는 것이므로 `cv-neon`을 판정 표시에 쓰지 않는다.
- 글꼴(IBM Plex)은 이 PR에 없다. 별도 PR로 정한다.
- 랜딩의 글자색 투명도는 `text-cv-text/55` 아래로 내리지 않는다(2026-12-16). 바탕 `cv-void` 위에서 30%는 대비 2.4:1이라 읽히지 않고, 55%가 5.7:1이다. 아이콘·번호 같은 장식만 예외이며 `landingContrast.test.ts`가 지킨다.

## 2026-12-16 밤의 지구 — 낮/밤 경계와 야경 (장식 레이어 예외)

「새 기능·레이어 추가 기준」의 예외 둘째. 지구본의 밤 반구와 도시 불빛은 케이스 파일의 증거가 아니라 지구본 자체의 빛이다. 값은 `src/lib/solarTerminator.ts`가 시각만으로 계산하고(외부 호출 0회), 타일은 `src/lib/nightSideLayer.ts`가 브라우저 안에서 다시 굽는다.
- 레이어 자리: `night-side-shade` → `night-city-lights` → 스타일의 첫 국경선(`boundary_*`) → 지명 → 속보 핀·통제면·전선. 밤 음영이 땅·바다·도로를 누르고, 국경선·통제면·마커는 그 위에 남는다.
- 밤 경계는 다각형이 아니라 픽셀별 태양 고도 래스터다. 적도분점 무렵 경계가 자오선이 되는 구간과 극점 감김에서 위경도 다각형이 반드시 깨지기 때문이다. 페이드 폭은 태양 고도 +1.7°~−11°.
- 야경 타일은 불빛 없는 면(육지 바탕 30~81)을 픽셀별 주변 밝기로 빼서 지운다. 고정 임계값을 쓰면 그린란드 빙상이 회색 안개로 뜬다.
- 낮 쪽 햇빛(2026-12-16)은 새 레이어가 아니라 같은 `night-side-shade` 타일에 얹는다. 같은 태양 고도 값으로 칠하므로 경계가 어긋나지 않고, 알파는 경계 쪽 10%, 직하점 18%까지다(`daySunlightColor`, 처음엔 한 자릿수, 한때 16%·30%였다가 육지가 가려져 낮췄다). 따로 끄는 토글은 없다.
- 켜고 끄는 토글은 없다(2026-12-16). 레이어 패널 항목을 지웠고 저장된 `showNightSide` 값은 더 읽지 않는다. `useGlobeMapGlobeProps`가 초경량 모드에서 끈다(`!ultraLite`). 레이어 캡 슬롯은 쓰지 않는다(배경 조명).
- 밤 쪽 폭발 섬광(`StrikeFlashOverlay`, `src/lib/strikeFlash.ts`, 2026-12-16): 판정이 확인인 공습 불꽃이 15분 안에 올라왔고 그 자리의 태양 고도가 −6° 아래일 때, 1.8초 동안 주황 불빛이 번졌다 꺼진다(소리 없음, 동시에 3개까지). 페이지를 열 때 쌓여 있던 불꽃은 번쩍이지 않는다. 토글은 `showStrikeFlash`(기본 켜짐, 「지도 · 지명」, 레이어 캡 슬롯 안 씀). 초경량 모드는 끈다. 불꽃 아이콘 아래에 깔려 그 위를 가리지 않는다.
- 지도 안전장치(`src/lib/webglRecovery.ts`, 2026-12-16): MapLibre 타일 캐시 상한은 일반 64·초경량 24다(MapLibre는 화면 크기에서 계산한 값과 이 값 중 작은 쪽을 쓰므로 메모리를 줄이기만 한다. 숫자는 실측이 아니다). WebGL 컨텍스트가 죽고 3초 안에 안 되살아나면 지도를 새로 연다. 세션당 10분에 한 번만이고, 저장소가 막혀 있으면 열지 않는다.

## 2026-12-16 역사 모드 삭제

지구본의 역사 보기 모드(연도 슬라이더, Cliopatria 국경 면, 한반도 역사 면)를 코드와 데이터째 지웠다. 웹에서는 `LAB_UI` 버튼으로만 들어갈 수 있었고, 저장된 `history`는 이미 지정학으로 바뀌어 열렸다. `ViewerMode`는 `conflict`·`economy`·`live` 셋이다.
- `public/data/historical`(29MB)과 `src/lib/historical`, `scripts/historical-polities`, `historical:*` 스크립트를 지웠다.
- `@openhistoricalmap/maplibre-gl-dates` 의존성은 package.json에 남아 있다. 별도 PR로 뺀다.
- `HISTORY_IMMERSION_MAX_ALTITUDE`와 `historyImmersionActive`는 체제 허브 흐름의 이름이라 그대로 뒀다.
- `docs/`의 옛 설명은 손대지 않았다.

## 2026-12-16 실제 하늘 — 해·달·별·행성·은하수 (배경 예외)

지구본 둘레는 지금 시각의 실제 하늘이고, 거리와 크기도 실제 비율이다.
- 해·달(`CelestialOverlay`): 지구 중심에서 실제 거리에 둔다(달 56~64 지구 반지름, 해 약 2만 3천). 달 거리는 Meeus 47장 주요 항으로 계산하며 근지점·원지점에 따라 겉보기 크기가 달라진다. 겉보기 지름은 둘 다 0.5도라 화면에서 6~9px이고, 최소 6px로만 막는다. 지구본 뒤쪽 하늘을 향해 볼 때만 걸리고 지구본에 가려지는 자리에서는 숨는다. 예전처럼 가장자리에 늘 보이지 않는 것은 의도다. 달의 밝은 면은 카메라에서 본 위상각으로 그린다.
- 별·은하수·행성(`StarField`, `src/lib/skyRender.ts`): 지구본 캔버스 아래 캔버스에 그린다. 별은 Hipparcos 6등성까지 5,044개(`public/sky/stars.json`, J2000)를 그 시각으로 세차시키고 그리니치 항성시만큼 돌려 지구본 카메라 방향에 맞춘다. 무한히 먼 방향이라 지구본에 가까워지거나 멀어져도 하늘은 그대로이고, 지구는 지도 캔버스가 가린다. 색은 B−V 색지수, 크기는 등급이다. 은하수는 d3-celestial의 등광도선을 2도 격자로 바꾼 `public/sky/milkyway.json`을 6px 격자에 실수로 더해 그린다. 행성은 수성~토성이다. 줌 7을 넘으면 지도가 화면을 덮으므로 그리지 않는다. 30초마다 다시 그려 하늘이 자전을 따라간다.
- 정밀도: 해 0.01도, 달 약 0.01도·거리 수십 km, 행성 0.03도 안쪽이다(astropy 내장 역표와 비교한 `celestial.test.ts`). 세차는 IAU 1976이고 광행차·장동은 뺐다(0.005도 안쪽). 시간은 UTC를 TT로 보고 70초 차이를 무시한다.
- 데이터 생성은 `scripts/build-sky-data.py`(d3-celestial 0.7.35 `data/`가 입력). 라이선스 원문은 `public/licenses/d3-celestial-BSD-3-Clause.txt`, 출처는 `sourceCatalog.ts`의 `celestial-sky`.
- 한계: 7등성 이하 별·성운·혜성·인공위성은 없다. 야경은 VIIRS 정적 합성이고, 구름은 1시간 합성에 3시간 지연이다. 이 둘은 실시간이 아니다.
- 별 목록을 못 받으면 하늘 없이 둔다. 예전의 가짜 별(`starField.ts`)은 지웠다.

## 약한 기기에서는 장식을 끈다 (2026-12-16)

내장 그래픽 PC에서 메모리가 모자라 WebGL 컨텍스트가 죽고 화면이 하얘졌다. `deviceFitsExtras()`(`src/lib/cloudAutoPolicy.ts`, 구름과 같은 기준)가 false면 별·은하수·행성 캔버스와 야경 불빛 타일을 그리지 않고, 폴리마켓 목록은 대표 마켓 하나만 미리 받는다. 저장된 레이어 설정과 상관없이 적용한다. 밤 음영, 낮 햇빛, 해·달은 계산뿐이라 그대로 둔다.

## 오른쪽 속보 데스크는 탭으로 나뉜다 (2026-12-16)

`LiveFlashDesk`는 한 줄 탭 넷(속보·인물·예측시장·공식 문서)으로 나뉜다. 처음 열리는 탭은 속보다(`initialTab`으로 바꿀 수 있고 테스트가 쓴다).
- 속보 탭에는 분류별 목록만 있다. 예측시장에 연결된 기사는 예측시장 탭의 「예측시장 연동」 묶음으로 가며, 두 탭에 겹쳐 나오지 않는다. 인물 탭은 `KeyVoiceStrip`, 공식 문서 탭은 `ThinkTankBriefStrip`·`NewDocsNavGroup`·`DiplomacyNavGroup`이다.
- 맨 위 판정 요약은 글줄 대신 막대와 칩이다. 기사가 없으면 막대를 그리지 않는다.
- 메일 신청은 맨 아래 한 줄이다(`data-desk-briefing-signup`).
- 색은 아직 양피지(`cv-paper`)다. 어두운 면으로 옮기는 일은 별도 PR이다.

## 속보 소리는 화면에 선 속보에만 난다 (2026-12-16)

`src/lib/arrivalWatch.ts`가 새 속보를 감지하면 배너가 실제로 선 건에만 속보음(`playArrivalBreaking`)을 낸다. 랜딩 막이 덮고 있어 배너가 안 서면 소리도 없다. 금융 시황만 다룬 기사는 배너가 없고 한 줄 알림만 뜨므로 데이터 알림음(`playArrivalTick`)만 낸다.
- 속보음이 6초 안에 울렸으면 양피지 창(`ParchmentLetter`)이 열려도 모스 타전음을 건너뛴다(`arrivalBreakingRecentlyPlayed`). 한 속보에 소리가 두 번 겹치지 않게 하려는 것이다.
- 앱 음소거·모션 줄이기·브라우저가 소리를 막은 경우는 예전처럼 소리만 건너뛰고 배너는 뜬다. 막힌 소리를 푸는 안내는 아직 없다.

## 오늘 시장이 움직인 사안 카드 (2026-12-16)

첫 화면 왼쪽(도구 독 오른쪽)에 예측시장이 24시간 안에 크게 움직인 사안 1~3건을 카드로 세운다(`MarketMoversCard`, 고르는 규칙은 `src/lib/marketMovers.ts`). 한 줄은 질문, Yes 확률과 24시간 변동(%p), 같은 시간대 속보, 걸리는 자산 칩이다.
- 후보 조건: `change24h`가 있고 5%p 이상, 24시간 거래대금 2만 달러 이상, 유동성 값이 있으면 5천 달러 이상, 마감이 지나지 않은 마켓. 순위는 변동(%p) × log10(1+거래대금)이고, 같은 사건(`eventId`)은 한 줄만 올린다. 숫자는 실측이 아니라 시작값이다.
- 속보는 원인이 아니라 «같은 시간대에 그 질문에 걸린 속보»로만 적는다. `issueMatchOf`(수신함 딱지와 같은 문턱)를 통과한 속보가 24시간 안에 없으면 「자료 없음」이다. 카드 아래 한 줄이 이 뜻을 밝힌다. 「이 속보 때문에 올랐다」는 문장을 만들지 않는다.
- 자산 칩은 `pickBreakingMarketChips`를 그대로 쓴다. 칩을 누르면 속보가 있으면 그 시각, 없으면 지금 시각에 핀을 꽂은 시세 창이 열린다.
- 마켓 목록은 배너가 받는 `/api/polymarket?limit=20`(10분 캐시)을 같이 쓴다. 거래대금 상위 20건 밖에서 움직인 사안은 못 잡는다. 폰 화면, 랜딩 막, 사건 창이 열려 있을 때는 그리지 않는다. 접힘 상태만 localStorage에 둔다.
- Kalshi와 Polymarket의 가격 차이는 아직 넣지 않았다. 같은 사안을 사람이 먼저 짝지어야 해서 별도 작업이다.
- 투자 화면이 꺼져 있는 방침은 그대로다. 카드는 무엇이 움직였고 근거가 무엇인지까지만 보이고, 사라는 말을 쓰지 않는다.
