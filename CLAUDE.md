# CLAUDE.md

이 프로젝트(CrossCheckGlobe, 2026-12-16까지 임시 이름은 conflict-view)에서 에이전트가 작업할 때 지켜야 할 규칙.

## 4축 수렴 사다리 — WATCH → ELEVATED → IMMINENT (2027-01-02, 필성 지시)

필성 「신규 PR로 이런 지정학적 사건 더 확실하게 예측하는 PR만들자」 → 「설계핵심 4축 충돌없게 반영」. 「몇 시 몇 분에 때린다」를 맞히는 예언기가 아니라, **서로 독립적인 출처** 네 축이 같은 권역·최근 48시간에 동시에 켜졌는지만 세는 순수 결정론 엔진이다(LLM 0회).
- **엔진(`src/lib/fourAxisConvergence.ts`)**: 입력은 `AxisSignal`(축·좌표·시각·강도·출처·URL·원문 인용). 나라 이름 없이 좌표만으로 1,500km 안을 한 클러스터로 묶고(테헤란↔소하르 약 1,360km), 10도 격자 칸(`n30e050`)을 위치 표기로 쓴다. 축은 4개 — `diplomatic`(외교·철수 공식) · `market-velocity`(예측시장 속도) · `physical`(물리 전조) · `news-surge`(다매체 보도).
- **사다리**: 한 축만이면 조용하다(`NONE`, 단 고위험 외교 철수·여행금지 단독은 `singleHighRisk` `WATCH`). 2축 `WATCH`, 2축+공식·물리 고위험 `ELEVATED`, 3축 이상+외교·물리 축 포함 `IMMINENT`. 모든 클러스터에 근거 전체(출처·시각·인용·URL)가 붙는다. 문구는 「독립 선행 신호 수렴 단계 (예측·확정 아님)」.
- **어댑터(`src/lib/fourAxisAdapters.ts`)**: 새 유료 API·추가 수집 0. 기존 자료형만 읽는다 — 여행경보 항목(국가명→ISO2→국가 중심점, Intl 기반이라 국가명 하드코딩 없음) · Polymarket 시계열(`computeOddsVelocity`: 1h·6h·24h 격화 방향 %p·속도, 이력이 모자라면 `insufficient_history`로 null, 질문 방향은 `polymarket/polarity` 재사용, 보도 건수를 모르면 「시장이 먼저」를 null로 둠) · UKMTO 사건 · 기억된 수렴 경보 · 뉴스 스트림(1등급 매체, 서로 다른 매체 2곳부터, 4곳 이상 `high`, 위치는 `polymarket/keywords` SUBJECTS focus 재사용).
- **외교 문구 분류 확장(`src/lib/travelAdvisorySignal.ts`)**: 수동태 「UK staff have been temporarily withdrawn … operate remotely」·공관 폐쇄·원격 전환을 철수(`evacuation_or_departure`)로 잡는다. 반대로 「Removal of information on temporary withdrawal …」는 철수 삭제 갱신이라 `downgrade`(문구보다 먼저 본다 — 2026-08-13 실제 사례).
- **화면 연결(최소)**: `FourAxisConvergenceCard` 가 「조기 징후」 패널(`UnifiedPreEventTimelinePanel`)에 붙는다. 같은 패널이 이미 들고 있는 여행경보 저장소·속보 풀·기억된 수렴 경보만 쓴다(새 요청 0건, `src/lib/fourAxisLiveView.ts`). 예측시장 속도 축은 시장별 확률 이력이 없으면 조용히 빠진다. Flash 배너·기존 6축 레이더·전선 수렴 Flash(3~4축)는 건드리지 않는다.
- **백테스트(테스트 전용)**: `src/lib/fourAxisConvergence.backtest.test.ts`. Case A(12/31~1/2 이란): WATCH 12/31 06:30 UTC(40.78h 전) → IMMINENT 12/31 22:56 UTC(24.35h 전, 소하르 유조선 피격 + 시장 속도 + 다매체 보도 3축), 공습 확인(1/1 23:17 UTC) 때 4축. Case B(12/28 쿠바): ELEVATED 12/26 15:46 UTC(39.18h 전, 물리+보도 2축)까지, IMMINENT 없음 — 외교·시장 축 부재를 지어내지 않는다. Case C(평시): 오탐 0. 픽스처 시각은 공개 기록(UK GOV.UK change_history·UKMTO 283-26·Reuters/AFP/Axios·Polymarket data-api·Newsweek/Miami Herald/AFP).
- **한계**: 이 환경에서 전체 vitest는 시간 안에 못 끝냈다(관련 36파일 565개 + 새 54개로 확인, CI가 마저 본다). 화면은 SSR로만 검증했고 브라우저 시각 캡처는 못 했다. 라이브 화면의 예측시장 속도 축은 패널에 확률 이력이 없어 아직 꺼져 있다(백테스트·어댑터·테스트로만 검증). 1,500km·±8%p·매체 2곳/4곳은 사람이 정한 시작값이다.

## 모드 번호: 1 시장 · 2 인프라 · 3 분쟁 (2026-12-30, 필성 지시)

필성 「3번을 1번으로, 1번을 2번으로, 2번을 3번으로. 각각 숫자 누르면 그렇게 바뀌도록」. 키 `1`은 트레이더(시장, id `trader`), `2`는 관측(인프라, `observe`), `3`은 전술(분쟁, `tactical`)이다.
- **한 곳에서 정한다**: `src/lib/globeModes.ts`의 `GLOBE_MODES[id].hotkey`와 `GLOBE_MODE_IDS`(팝오버·버튼 순서)만 고치면 된다. 숫자 키 판정(`HOTKEY_TO_MODE`, 물리 키 `Digit`·`Numpad`)과 트레이더 월·심층 보드 머리 단추(`MODE_BUTTONS`)는 여기서 만든다. 모드 id·`?mode=` 값·저장 키는 그대로다.
- **같이 바꾼 글**: 키보드 안내(`keyboardGuide.ts`), 첫 방문 투어 모드 단계, 랜딩 히어로·SEC 00-A 카드 번호(카드 순서 1 시장 풀폭 → 2 인프라 · 3 분쟁, 캡처 파일은 그대로), 트레이더 월 단추 툴팁(「키 1」), FLASH 배너의 「분쟁 화면(3)」.
- **첫 화면은 무조건 1번 시장(같은 날 필성 「첫화면 무조건 1번 트레이딩 창으로」)**: 첫 방문이든 재방문이든 저장된 마지막 모드·기기와 상관없이 `trader`로 연다(`FIRST_SCREEN_GLOBE_MODE`, `resolveInitialGlobeMode`). 예외는 주소 `?mode=` 링크로 들어온 경우 한 번뿐이다. 모드를 고르면 저장은 하지만 주소의 `mode`는 지운다(`rememberGlobeMode` → `clearGlobeModeUrl`) — 남기면 새로고침 때 그 모드로 열린다. 저장된 마지막 모드는 전술창 재방문 정착처럼 다른 곳만 읽는다. 트레이더 화면에서는 첫 방문 투어 자동 권유가 서지 않는다(원래 조건). e2e 스모크는 지구본을 보려고 늘 `?mode=observe`를 붙인다.
- **이 문서의 옛 항목**: 2026-12-30 전에 쓴 항목의 「1 관측·2 전술·3키 트레이더」 같은 번호는 옛 번호다. 이름(시장·인프라·분쟁)과 id로 읽는다.
- **한계**: 랜딩 캡처 이미지 안에 옛 번호가 찍혀 있으면 그대로다. 화면은 보지 못했다(샌드박스에 브라우저가 없다).

## 예측시장 창 — IBM 먹색 · 폴리마켓 ↔ 칼시 비교 (2026-12-27, 필성 지시)

필성 「좌측 컴포넌트 젤 하단에 예측시장 버튼 누르면 폴리마켓 창 뜨는걸로 바꿔줘. 칼시랑 비교할 수 있도록 해서. IBM 컨셉 맞추고」.
- **독 「예측시장」 칸**은 예전처럼 시장 큰 창의 「폴리마켓·칼시」 칸을 바로 연다(`onOpenPredictionMarketStable`). 바뀐 건 그 창의 생김새와 비교 칸이다.
- **IBM 먹색**: 시장 큰 창(`PolymarketNavChip`)의 세 칸이 모두 터미널 바탕이다(`terminalChrome = true`, 예전엔 폴리마켓·칼시 칸만 종이). `polymarket/paper.ts`의 `PM_*`는 이제 `var(--pm-…, 종이색)`이고, 창이 `PM_TERMINAL_VARS`(IBM Carbon g100: gray 100 바탕·gray 10 글자·green 40·red 40·yellow 30)를 걸어 그 안의 목록·띠·그래프가 먹색을 쓴다. 마켓 보고서 창(`PolymarketFocusModal`, body로 포털)과 다른 화면의 예측시장 조각은 변수가 없어 그대로 종이다(베이지는 보고서 전용 규칙 유지). `PM_*`를 `${PM_X}80`처럼 hex에 이어 붙이면 깨지니 쓰지 않는다. 고래 테이프·적중 기록의 켜진 칩 글자는 `PM_PAPER`로 바꿨다(먹색에서 안 보였다).
- **칼시 비교**: 원천 칸 「괴리」 → 「칼시 비교」. 칸을 누르면 `PredictionCompareTable`(질문 · 폴리마켓 % · 칼시 % · 괴리 %p · 칼시 마감, 두 확률은 같은 눈금 막대, 정렬 괴리·마감·폴리 확률, 요약 짝 수·평균 괴리·5%p 넘는 짝)이 뜬다. 폴리마켓 목록 맨 위에는 짝 요약 줄(`data-pm-compare-strip`, 최대 괴리 질문)이 있고 누르면 비교 칸으로 간다. 짝은 기존 `/api/kalshi`의 `matches`(질문 낱말 유사도·마감 차이) 그대로, 새 호출 0건. 어느 쪽 값이 맞는지는 적지 않는다. 폴리마켓 확률을 누르면 그 마켓 보고서, 칼시 확률을 누르면 Kalshi 원문.
- **테스트**: `src/components/globe/kalshi/PredictionCompareTable.test.ts`.
- **한계**: 브라우저가 없어 먹색 창을 눈으로 보지 못했다. SVG 속성(`stroke={PM_OK}`)에 CSS 변수를 넣은 곳은 최신 Chrome·Firefox·Safari에서 동작하는 방식이지만 실화면 확인이 필요하다.

## 3키 「트레이더 월」 풀스크린 3단 상황실 (2026-12-27, 필성 지시)

`3` 키를 누르면 화면을 꽉 채우는 3단 블랙 트레이딩 월이 열린다. 첫 화면엔 시각적 핵심만 두고, 자세한 것은 모두 하단 상세 패널(접힘 기본)에 둔다(「상세한 모든 것들은 트레이딩 창 아래로」).
- **첫 화면(위)** — 머리: 모드 1·2·3, `방송 🔊/🔇` 토글(켠 경우에만 채널 단추 8개), `시세 자동 갱신 · 30초`와 `마지막 갱신 HH:MM:SS KST`, 지구본 복귀. 그 위에 큰 속보가 있을 때만 1줄 `[속보 FLASH]` 배너(원문·지도 ▸·×). 좌측: 기준 시각(KST/ET) → **기업 속보 · 시장 영향**(아래) → `[국제 뉴스]`·`[에너지]`·`[암호화폐]` 1줄 불릿(최대 6·5·5건, 넘치면 내부 스크롤) → 핵심 종목 미니 카드 8개. 중앙: 15분 봉 차트 격자(`핵심 12칸` ↔ `글로벌 지수` 전환 칩) → S&P 500 503종목 히트맵 → 금·은·원/달러 띠(`TraderBottomStrip`). 우측: **관련 기업 소식**(아래) → `# 주요 뉴스` TOP 3 → Polymarket 거래대금 TOP 3 → 내 관심종목(기존 `TraderWatchlistStrip`). 우측 칼럼은 넘치면 내부 스크롤.
- **하단 상세(아래)** — `TraderBottomDetail` 탭 3개: `원문`(좌·우 불릿·FLASH [원문] → 제목·출처·시각·요약·원문 링크·사건 파일), `종목 상세`(히트맵 타일·차트 행·기업 검색 → 기존 `TickerOrderbookChartPanel` + 전체 호가창 창. 미국 개별주는 `재무제표 ▾`를 누르면 차트 위에 기존 `SecFinancialsSection`(SEC EDGAR XBRL 공식 재무 — 분기·연간 손익계산서·재무상태표, 펼친 채로)이 열린다. 누르기 전에는 SEC를 부르지 않고, 한 번 펼치면 다른 종목을 골라도 펼친 채로 둔다. 지수·선물·코인·환율은 단추가 없다), `심층 · 지수`(글로벌 지수 전체 표 `TraderGlobalIndexTable` + `심층 보드로 내려가기 ▾` → 첫 화면 아래 심층 보드로 `scrollIntoView`).
- **첫 화면 아래 스크롤(2026-12-27 필성 「창 아래로 내리면서 볼 수 있었으면 좋겠어」)**: 루트(`data-trader-situation-board`)가 `overflow-x-hidden overflow-y-auto` 스크롤 컨테이너이고 첫 화면은 `data-trader-wall-screen`(`h-full` = 100vh, `overflow-hidden`)으로 감싸 종전 3단 레이아웃 그대로다. 마우스 휠로 그냥 내리면 `data-trader-wall-scroll`의 ① 글로벌 지수 전체 표(`data-trader-index-table`, `TraderGlobalIndexTable`은 하단 상세 탭과 공용 memo) → ② 옛 11카드 `TraderSituationBoardDeep`이 `embedded`로 버튼 없이 이어진다. embedded는 `fixed inset-0`·자체 머리·자체 키보드(1/2/Esc는 월이 듣는다)·`claimNonUrgentNotice`를 끄고 11카드 격자만 그린다. `TraderSituationBoardDeep`은 `React.memo`로 격리하고 부모가 시세(`tickers`·`history`·`updatedAt`)를 넘기지 않아 30초 폴링으로 다시 그려지지 않는다. 방송 미니 플레이어 iframe은 첫 화면 `data-trader-bottom-dock` 안 그대로라 스크롤해도 언마운트·리로드되지 않는다. 기본 props(`ukmtoIncidents`·`portWatchByChokeId`·`energyState`·`aisVessels`·`secFeed`·`dscaFeed`·`moverNews`)는 모듈 상수라 memo가 산다.
- **차트 격자(`src/components/globe/traderWall/TraderWallCharts.tsx`, 2026-12-27 필성 「트레이딩뷰 상단 차트는 레이어가 아니라 저렇게 막대형으로」)**: 선·면이 아니라 **봉(캔들)**이다. 핵심 12칸을 6×2(나스닥100 선물 `NQ=F`·필라델피아 반도체 `^SOX`·`^VIX`·`DX-Y.NYB`·`GC=F`·`CL=F`·`BZ=F`·`^TNX`·미 2년 `2YY=F`(CBOT 2년 금리 선물 — 칸에 「선물 2YY」 표시)·`^FVX`·`BTC-USD`·`ETH-USD`), 글로벌 지수 14칸을 7×2로 깐다. 각 칸은 `/api/stock-tickers/history?symbol=…&timeframe=1D`(15분 봉)의 **실제 시가·고가·저가·종가**로 봉을 세운다(`src/lib/wallCandles.ts`). 서버는 이제 Yahoo 봉의 `o`·`h`·`l`을 함께 싣는다(`stockHistory.ts`의 `withOhlc` — 셋 다 있고 고가≥max(시가,종가)≥min≥저가일 때만, 캐시 키 `stock-history:v2-ohlc`). 시가·고가·저가가 없으면(FRED·옛 응답·일봉 스파크라인 대체) 「종가 막대」(직전 종가→종가)로 두고 칸에 「종가 막대」를 적는다(`data-wall-candle-derived`). 현재가는 마지막 봉 종가만 바꾸고 고가·저가를 넓힌다. 봉 위에 전일 종가 점선(현재가·등락률로 거꾸로 구한 값, 범위 안일 때만)과 마지막 값 가로선. 미 10년 칸 아래에 2년물이 있으면 장단기차 `2s10s ±N bp`. 봉마다 `<title>`에 KST 시각·시고저종. 머리: 이름·심볼·현재가·전일 대비 등락 배지·`QuoteStatusBadge`, 칸 바탕은 등락 방향으로 아주 옅게. `^SOX`·`2YY=F`는 `STOCK_TICKER_SYMBOLS`에 새로 넣었다(캐시 키 `stock-tickers-v16-sox-2y`). 글로벌 지수는 `^GSPC`·`^IXIC`·`^DJI`·`^KS11`·`^N225`·`^TWII`·`000001.SS`·`^STOXX50E`·`^GDAXI`·`^FTSE`+미국 선물 4종. `/api/stock-tickers/futures-live`는 Databento 미구독(값 null)이라 쓰지 않는다.
- **S&P 500 히트맵(`Sp500Heatmap.tsx`, 2026-12-27 필성 「기업은 500개 전부 표시」)**: 구성 종목 **503개 전부**. 목록은 `src/data/sp500ConstituentsCsv.ts`(Wikipedia 「List of S&P 500 companies」 2026-12-21 사본 — 종목코드·회사명·GICS 섹터·세부 산업·CIK, CC BY-SA 4.0), 읽기는 `src/lib/sp500.ts`(BRK.B→Yahoo `BRK-B`). 시세는 새 라우트 `/api/sp500-heatmap`(`sp500Quotes.ts`: 기존과 같은 yahoo-finance2 quote를 100종목씩·동시 2묶음, 묶음 하나가 실패해도 나머지는 살림, 메모리 60초·CDN 60초/유예 120초, `RATE_PRESETS.stock`, 하나도 못 받으면 no-store). 화면은 60초 폴링(`useSp500Heatmap`, 3키 월이 보이고 탭이 보일 때만). 배치는 섹터→세부 산업→종목 세 층 시가총액 squarified 트리맵(`sp500Treemap.ts`, 기존 `squarifyTreemap` 재사용, 배치용 시총은 `stabilizeLayoutCaps`로 고정). 섹터 이름 줄에 그 섹터 시총 가중 등락률, 산업 이름 줄은 자리가 넉넉할 때만. 색은 **IBM Carbon 팔레트** 초록(green 70/60/50)·빨강(red 80/70/60) 세 단계(±0.1% 미만 보합 gray 80, 1%·2%에서 한 단계씩), 값이 없으면 gray 90 — 남의 히트맵 색표·라벨 방식을 쓰지 않는다(필성 2026-12-27 「ㅇㅇ 전해」: 배치는 참고 화면, 생김새는 IBM 카본). 머리: 시총 가중 등락률(받은 종목으로 계산, 지수 자체 아님)·상승/하락/보합 막대·장 상태·범례, 바닥: 시세 수·시총 미확인 수·갱신 시각. 시총이 없는 종목은 면적을 주지 않고 수만 적는다. 타일은 11px 밑으로 글자를 줄이지 않고 숨기며 `title`·`aria-label`에 티커·회사·섹터·산업·현재가·등락률·시총·시세 시각을 담는다. 타일을 누르면 우측 「관련 기업 소식」과 하단 「종목 상세」가 그 종목을 연다(`/api/stock-tickers/history` 허용 목록에 S&P 500 503종목을 넣었다 — 임의 심볼은 그대로 막는다). 옛 56종목 `TraderHeatmap.tsx`는 파일만 남아 있고 월에서는 쓰지 않는다. 출처 표기 `sourceCatalog.ts`의 `market-quotes-sp500`(license-required, Yahoo 약관).
- **기업 속보 · 시장 영향(좌측, `TraderCorporateFlash`, 2026-12-27 필성 「좌측에 시장 전체에 영향을 줄만한 기업속보도 같이 매길 수 있도록」)**: 새 라우트 `/api/corporate-flash?lang=`이 이미 도는 경제 판(`geo-trader`) 뉴스를 다시 읽어 S&P 500 회사가 제목에 나온 기사만 고른다(`src/lib/corporateFlash.ts`). 회사 매칭은 짧은 이름·별칭(Google·Facebook·Raytheon·한국어 이름 일부)·`(NASDAQ: NVDA)`·`$NVDA`. 흔한 낱말과 겹치는 이름(Target·Visa·Block·Southern·Fox·Ball…)은 「Target Corp」처럼 꼬리가 있을 때만. 사건 갈래(`corporateFlashModel.ts`): 정책·통상/위기·사고(3) · 규제·소송/실적·전망/인수·거래/경영진(2) · 사업·투자(1). 같은 회사·같은 사건(`groupSameEventKeys`)을 묶고 편집 데스크가 접은 기사(`folded`)까지 넣어 사이트 공용 판정(`computeFlashVerdict` 확인·유력·단독 보도)을 단다 — 1등급 매체가 보도하면 유력 이상, 비슷한 급 매체만 늘어서는 확인이 되지 않는다. 투자 권유 제목은 뺀다. 화면이 히트맵 시가총액으로 지수 비중을 넣어 **시장 영향 등급 A·B·C**를 매긴다(`gradeCorporateFlash`: A = 갈래 3 × 비중 0.5%+ 또는 갈래 2+ × 비중 2%+, B = 비중 0.5%+ 또는 갈래 2+, C = 그 밖, 「자료 없음」이면 한 단계 내림). 줄을 누르면 하단 「원문」, 티커 칩을 누르면 그 종목 선택. 90초 폴링.
- **관련 기업 소식(우측, `TraderCompanyNews`)**: 히트맵·기업 속보에서 고른 종목의 RSS — 기존 `/api/company-news?ticker=&name=`(Google News RSS → Bing News RSS, 확인 매체만·투자 권유 제목 제외, 30분 캐시)을 그대로 쓴다. 고른 종목이 없으면 지수 기여(시총 × 등락률 절댓값) 1위 종목을 열고 「지수 기여 1위」라고 적는다.
- **갱신(`useTraderWallQuotes.ts`)**: 3키 월이 보이고(`active`) 가려지지 않고(`hidden=false`) 탭이 `visible`일 때만 30초마다 `/api/stock-tickers`와 현재 묶음의 `/api/stock-tickers/history`를 받는다. `AbortController`·`visibilitychange`·`clearInterval`·언마운트 cleanup으로 중단. 값이 같은 행/이력은 이전 객체 재사용(`mergeTickerSnapshot`·`sameHistoryPayload`) → memo 조각이 다시 안 그려진다. 서버 캐시 TTL: `/api/stock-tickers` 메모리 12분·CDN `s-maxage=300`(5분), 1D 이력 3분·CDN 60초. 라우트 한도: stock 40/분, history 60/분.
- **방송(`src/lib/traderLiveTv.ts`, `TraderLiveTvSwitch.tsx`, `TraderLiveTvHost.tsx`, `useTraderLiveTv.ts`, `/api/trader-live`)**: 상시 공식 채널 8개(Bloomberg Television·Yahoo Finance·Sky News·Al Jazeera English·DW News·Reuters·연합인포맥스 `연합뉴스경제TV` `UC6kZpTl39-_SqfBrF1-N2oQ`·日テレNEWS `UCuTAXTexrhetbOe3zgskJBQ`, 2026-12-27 연합뉴스TV에서 교체) + **중앙은행 공식 라이브 5채널**(`OFFICIAL_LIVE_EVENT_CHANNELS`: BOK `UCyK8niZNIfBTgRNkuURdoXA`·Fed `UCAzhpt9DmG6PnHXjmJTvRGQ`·ECB `UCXB8fM4VyQubRu3UVGhd3wA`·BOJ `UC32Yu7NyStgmKYsXvYofPvQ`·BoE `UCY70MMJ8Rj4wtwt7bVN6hIA`). 중앙은행 5채널은 **실제 `/live`가 LIVE로 확인된 때만** `● BOK LIVE` 같은 단추로 스위처에 자동 등장하고 평소엔 100% 숨긴다(`useOfficialLiveChannels` 5분 폴링, 라우트 `Cache-Control: public, s-maxage=300, stale-while-revalidate=120`, 실패는 조용히 숨김).
- **방송 영구 호스트(2026-12-27 필성 「방송 계속 들리도록 … 창 나가도」)**: `TraderLiveTvHost`가 `GlobeDashboard`의 `<main>` 안에 한 번만 마운트되어 1·2·3 모드 전환·3키 아래 스크롤에도 iframe이 같은 DOM 그대로 재생된다(끊김·리로드 0). 위치는 우측 하단 `fixed`(모드 3은 `right:0; bottom:0`, 1·2는 0.75rem)이며 우측 레일·범례·하단 바를 침범하지 않는다. 상시 컨트롤: 모드 1·2는 꺼져 있어도 작은 `방송 🔇` 알약, 모드 3은 켜졌을 때 채널명+🔊/🔇+×. 사용자가 🔇·×를 누르면 즉시 `off`+언마운트+`localStorage`(`ccg-trader-live-tv-pref-v1`="off") 기억, 🔊로 다시 켜면 "on" 기억. **3키 진입 시 PC 자동 소리 ON**(사용자가 직접 끈 적 없을 때만, `shouldAutoStartTraderLiveTv`), 모바일(compact·`isMobileAudioBlocked`)은 절대 자동 시작·표시 안 함. iframe `enablejsapi=1`로 postMessage playerState를 조용히 들어, 자동 재생이 막히면 조용히「소리 켜기 ▶」대기(`data-live-tv-standby`) → 누르면 같은 주소로 재생 재개.
- **유튜브 확대/축소·자동 확대**: 미니 플레이어는 기본 200×113, `확대`(최대 480×270, `h-[min(270px,calc(42dvh-4rem))]`·`w-[min(480px,calc(100vw-1rem))]`) ↔ `축소`를 CSS `transition-[width,height] duration-200`으로만 바꾼다(iframe 언마운트 0). 모드 3에서 확대되면 월 첫 화면이 `paddingBottom: min(21rem, 42dvh)`만큼 아래를 비워 상단 히어로(4분할 차트 월)와 S&P 500 히트맵을 덮지 않고 그 아래에 자리 잡는다. 자동 확대는 일반 FLASH가 아니라 `shouldAutoExpandBroadcast`(공식 중앙은행·정부·외교·국방·국제기구 고위험 브리핑이 실제 생중계 시간 창 안 + 방송 ON + 모바일 아님)만 켠다. 검증된 일정은 `officialLiveBriefings`(announcementCalendar 날짜 × 공식 시각: FOMC 14:00–16:00 ET, ECB 14:15–16:00 CET — 출처 URL 머리말) + 중앙은행 공식 LIVE 5채널(실제 LIVE 확인). 사용자가 `축소`를 누르면 그 일정이 끝날 때까지 다시 자동 확대하지 않는다. 국무부·국방부·백악관·UN 정례 브리핑은 예고 일정 소스가 저장소에 아직 없어 미연동(지어내지 않음).
- **히어로 등락 색(2026-12-27 필성 「오를 땐 초록, 내릴 땐 빨강」)**: 차트 격자의 가격·등락 배지(`bg-cv-up/10` 등)·칸 바탕 틴트(`bg-cv-up/5`·`bg-cv-down/5`)는 실제 `changePercent`(전일 대비, 30초 폴링)를 따른다. 봉 색은 그 봉의 시가 대비 종가(오른 봉 `fill-cv-up`, 내린 봉 `fill-cv-down`, 보합 회색). `Math.random` 0.
- **FLASH 배너**: 새 판정 없이 기존 `shouldOpenBreakingFlash(hero,false)` + `isMajorBreakingFlashHero`(bannerSeverity≥3)만 쓴다. hero·flashHeroes는 `GlobeDashboard`의 `traderBreakingHeroes`(newsStreamPayload)에서 온다. [지도 ▸]는 hero 좌표가 있으면 `onViewOnGlobe`(전술 전환+비행), 없으면 `onSelectMode("tactical")`. ×는 `sessionStorage`(`ccg-trader-wall-flash-dismissed-v1`)로 같은 id를 세션 내 다시 안 띄운다. 소리 0건·자동 화면 전환 0건.
- **유지**: `1`·`2` 키 화면과 `LanguageGateOverlay`(랜딩) 무변경. ESC 또는 1·2키로 지구본 복귀. `src/lib/mapGlobeLayers.ts`·`src/components/BottomIntelStack.tsx` 무변경.
- **기업 검색(2026-12-27 필성 「트레이딩 창 각 기업들 검색기능」)**: S&P 500 히트맵 머리의 검색칸(`Sp500SearchBox`)이 503종목을 종목코드(`NVDA`·`$AAPL`·`BRK.B`/`BRK-B`)·회사명(앞부분·낱말·포함)·한국어 이름(`엔비디아`)으로 찾는다(`src/lib/sp500Search.ts`, 최대 8건, 결과마다 등락률·섹터). 고르면(클릭·↑↓+Enter) 히트맵 타일 강조·우측 관련 기업 소식·하단 `종목 상세`가 그 종목으로 바뀐다. 바깥 호출 0 — 별칭 표는 기업 속보 매칭과 같은 `src/lib/sp500Aliases.ts`를 쓴다.
- **테스트**: `src/lib/traderWall.test.ts`, `src/lib/traderLiveTv.test.ts`(OFF→ON→채널 전환→OFF→ON 복구 상태), `src/app/api/trader-live/route.test.ts`, `src/components/globe/TraderSituationBoard.test.ts`(3단·데이터 바인딩·FLASH·하단 탭·방송·memo·소스 검사), `src/components/globe/TraderSituationBoardDeep.test.ts`(옛 11카드 보드). 2026-12-27 시장판: `wallCandles.test.ts`·`sp500.test.ts`·`sp500Treemap.test.ts`·`sp500Quotes.test.ts`·`corporateFlash.test.ts`, `stockHistory.test.ts`(OHLC·S&P 500 허용 목록), `sp500Search.test.ts`(종목코드·이름·한국어 검색).
- **한계**: 이 환경에서는 전체 vitest가 메모리 부족(OOM)으로 끝나지 않아 관련 12파일(182개)과 새 테스트로 확인하고 CI `quality`에서 마저 본다. WebGL·브라우저가 없어 실제 화면 캡처와 iframe이 페이지 안에서 소리까지 재생되는 모습은 확인하지 못했다. 2026-12-27 실측: Bloomberg·Yahoo Finance·Sky News·Al Jazeera English·DW News·연합뉴스TV·日テレNEWS는 라이브(oEmbed author 일치), Reuters는 오프라인. 연합뉴스TV·日テレNEWS·Sky News는 그때의 라이브 프로그램 제목이 붙으므로 상시 24시간 방송이 아닐 수 있다.

## 트레이더 월 「사건 → 닿는 자산」 줄 (2027-01-02, 필성 「ㄱㄱ」)

월의 속보 배너는 금융·거시 속보만 띄워서(2026-12-28 결정), 호르무즈 같은 지정학 큰 속보는 첫 화면에 안 보였다. 그 사건이 어느 종목에 걸릴 수 있는지가 우리만의 자리인데 월이 히트맵·차트로 차서 눈에 안 띄었다.
- **줄(`TraderEventExposure`)**: 배너 바로 아래 한 줄. 지정학 큰 속보(`selectTraderWallFlashHero`, 기존 문턱 그대로, 금융 전용 옵션 없음)의 제목·시각과 원자재·에너지(XOM·CVX)·해운(ZIM·FRO·STNG)·방산(ITA·LMT·RTX·NOC) 칩을 보인다. 금융 배너와 같은 속보면 그리지 않는다. 칩을 누르면 하단 「종목 상세」가 그 종목을 연다.
- **고르기(`src/lib/flashExposure.ts`)**: 원자재는 기존 `pickBreakingMarketChips`, 종목 묶음은 낱말 표(호르무즈·유조선·미사일·공습 등)로 고른다. 종목 목록은 `themeCompanyAssets`와 같다. `/api/stock-tickers`에 등락률·스파크라인이 실제로 있는 종목만 칩이 되고, 칩이 없으면 줄 자체를 안 그린다. 새 호출·번역·LLM 0건.
- **말하는 범위**: 줄 끝에 「같은 시간대 단서 · 원인 미확인 · 투자 권유 아님」을 늘 단다. 낱말 표로 고른 참고 노출이고 영향 판정이 아니다.
- **발표 이후 변동 줄(`TraderFlashReaction`, `src/lib/flashReaction.ts`, 같은 날 필성 「트레이더들은 경제뉴스에 더 관심」)**: 금융 배너 아래 한 줄. 월이 이미 받은 15분 봉으로 나스닥 선물·달러·미 10년(bp)·금·WTI가 속보 발행 뒤 얼마나 움직였는지만 적는다. 기준가는 발행 전에 닫힌 마지막 봉 종가, 끝값은 발행 뒤 닫힌 마지막 봉 종가다. 발행 15분 전은 「집계 중」, 기준·끝 봉이 없거나 기준 봉이 발행보다 45분 넘게 앞서면(휴장) 그 자산을 빼고, 하나도 없으면 줄을 그리지 않는다. 6시간이 지나면 사라진다. 원인은 확인하지 않는다고 줄 끝에 적는다. 줄이 자기 안에서만 1분마다 다시 계산한다(월 전체는 안 그린다). 새 호출 0건.
- **기업 속보 줄의 발표 이후 변동(`src/lib/corporateReaction.ts`, 같은 날 필성 「뺀거 다 넣어라」)**: 기업 속보 기사 밑에 기사 맨 앞 S&P 500 종목 하나의 「발표 이후 약 N분 NVDA +1.2% · 원인 미확인」을 붙인다. 규칙은 금융 줄과 같다(기사 시각 전에 닫힌 마지막 15분 봉 종가 → 뒤에 닫힌 마지막 봉 종가, 15분 안은 「집계 중」, 6시간 넘으면 숨김, 봉이 없거나 기준 봉이 45분 넘게 앞서면 줄 없음). 월에는 개별 종목 봉이 없어서 `useCorporateReactionBars`가 15분~6시간 지난 기사의 대표 종목만 기존 `/api/stock-tickers/history?timeframe=1D`로 받는다(최대 6종목, 2분 간격, `fetchClientJson`으로 합침, 월이 보일 때만). 새 유료 호출·번역 0건. 테스트: `corporateReaction.test.ts`, `TraderCorporateReaction.test.ts`.
- **한계(기업 줄)**: 화면을 보지 못했다. 기사 시각은 출처가 단 발행 시각이라 수집 지연이 있고, 실제로는 서버 캐시 때문에 15~20분 뒤부터 뜬다. 종목 하나만 재고 지수·섹터 대비는 재지 않는다(시장 전체가 같이 움직였는지 구분 못 함). 장이 닫혀 있으면 줄이 없다. 여섯 종목·2분은 시작값이다.
- **테스트**: `flashExposure.test.ts`, `TraderEventExposure.test.ts`(배선·문구), `flashReaction.test.ts`, `TraderFlashReaction.test.ts`.
- **한계**: 화면을 보지 못했다. 낱말 표는 시작값이라 「방산」이 군사 낱말 하나로 잘 걸리고, 종목 수·묶음은 사람이 정한 것이다. 사건과 종목의 실제 가격 반응 기록은 아직 없다(선행 적중 기록과 별개). 한국 종목·ETF 종류는 넣지 않았다. 발표 이후 변동은 15분 봉 캐시 때문에 실제로는 발행 15~20분 뒤부터 뜨고, 같은 시간대에 다른 발표가 겹쳐도 구분하지 못한다.

## EASA 분쟁지역 공지를 사건 파일 근거로 붙인다 (2027-01-02, 필성 「되는걸로 ㄱㄱ」)

필성 「국가 영공 폐쇄 이런것도 볼 수 있는 사이트가 있나?」 → EASA·SafeAirspace 약관 확인 뒤 「되는걸로 ㄱㄱ」. EASA는 출처를 밝히면 복제를 허용한다고 적고(`easa.europa.eu/en/copyright-disclaimer`), SafeAirspace(Opsgroup)는 약관·라이선스·문의 링크가 하나도 없어서 자료를 가져오지 않는다(링크 안내만 가능).
- **원천(`src/lib/easaCzib.ts`)**: EASA가 직접 내는 CSV(`czibs/export?_format=csv`, RSS·JSON도 같은 자리에 있다) 한 장을 읽는다. 페이지를 긁지 않는다. `Status`가 Active이고 유효 마감이 지나지 않은 공지만 남기고, 나라 이름을 ISO2로 바꾼다. 나라를 못 바꾼 공지는 뺀다. 공용 `iso2ForCountryName("Russia")`가 옛 코드 `SU`를 돌려줘서(2027-01-02 확인) 이 파일 안에서만 바로잡았다(`CZIB_COUNTRY_OVERRIDES`). 2027-01-02 실제 CSV의 유효 공지 17건이 모두 맞게 바뀐다. 공지 주소는 번호를 소문자로 바꾼 꼬리(`czib-2026-10`)이고 네 건을 실제로 열어 200을 확인했다.
- **API**: `GET /api/easa-czib` — 서버 메모리 1시간, CDN 1시간, 실패는 `ok:false`·빈 목록·no-store, IP당 분당 30회(`RATE_PRESETS.easaCzib`). 새 유료 호출·번역·LLM은 없다.
- **근거 줄(`nonCoordEvidence.ts`의 7번)**: 좌표 없는 사건의 글이 그 나라를 이름으로 부르고 공역·군사 사안(공역·비행·미사일·드론·공습·전쟁 같은 낱말)일 때만 붙인다. 공지가 사건보다 7일 넘게 뒤에 나왔거나 사건 시각에 이미 마감된 공지는 붙이지 않고, 사건 뒤에 나온 공지는 「사건 뒤에 나왔다」고 적는다. 최대 2줄. `useCrossSensors`가 좌표 없는 사건에서만 읽는다(좌표 있는 사건은 기존 공역 센서 몫).
- **말하는 범위**: 줄마다 「위험 경고이지 공역 폐쇄가 아니다. 폐쇄는 그 나라가 NOTAM으로 선언하고 우리는 NOTAM 원문을 모으지 않는다. 직접 인과는 미확인」을 적는다. 판정 배지는 바꾸지 않는다.
- **공역 폐쇄 «보도» 탐지(`src/lib/airspaceClosure.ts`, 같은 날 필성 「영공폐쇄인거 탐지하면 좋을텐디」 → 「ㄱㄱ」)**: 폐쇄 자체는 각국 NOTAM이 선언하는데 전 세계 NOTAM을 무료로 주는 곳이 없다(ICAO API는 키가 필요하고 무료 호출 100번 뒤 유료, 민간 API도 유료 상용 플랜). 그래서 속보 제목·요약 첫 문장에 「○○가 공역을 닫았다」가 적힌 것을 잡아 «폐쇄 보도»로만 적는다. 닫음(`closed`)·일부 제한(`restricted`, 특정 항공사·국적기만 막음, 「bans EU airlines from its airspace」)·재개방(`reopened`, 「영공 폐쇄 해제」) 셋이다. 나라는 폐쇄 표현 바로 앞에서 가장 가까운 나라 하나만 주체로 본다(「Israel strikes Iran; Iraq closes airspace」는 Iraq). 「could close」·「threatens to close」 같은 가정·위협은 잡지 않는다. 화면은 둘이다: 속보 카드 메타 줄의 「공역 폐쇄 보도」 칩(`data-flash-airspace-closure`)과, 좌표 없는 사건 파일 근거 줄(8번, 사건 글이 그 나라를 부르고 24시간 안 보도가 있을 때, 사건 자신의 기사는 뺀다). 줄마다 「보도일 뿐 NOTAM 확인이 아니다」를 적고 확인·유력 판정은 기존 매체 규칙이 센다. 새 호출·번역·LLM 0건.
- **같이 고친 것**: `nonCoordCountryIso2s`가 «Russia»를 옛 코드 `SU`로 돌려주던 것을 `RU`로 바로잡았다(공용 이름 표의 문제이고 표 자체는 건드리지 않았다). 이 함수를 쓰는 다른 좌표 없는 근거 줄(BGP·전력·공시·중앙은행·가스)도 러시아 사건에서 이제 맞게 붙는다.
- **한계(폐쇄 탐지)**: 보도 낱말 표는 사례로 잡은 시작값이라 다른 표현(「skies off-limits」 등)과 영어·한국어 밖 언어는 놓친다. 제목·요약 첫 문장만 본다. 폐쇄가 사실인지는 NOTAM이 아니면 확인하지 못한다. 항적이 사라진 것으로 폐쇄를 추정하는 길(평시 기준 대비)은 기준을 쌓을 시간이 필요해 이번에 넣지 않았다(준비 중). 화면은 못 봤다.
- **테스트**: `easaCzib.test.ts`(CSV 해석·줄바꿈 칸·여러 나라·만료·종료·읽기 실패), `airspaceClosure.test.ts`(폐쇄·제한·재개방·가정 제외·주체 나라·요약 첫 문장·나라별 최신 한 건), `nonCoordEvidence.test.ts`(나라·사안·만료·7일 창·좌표 있는 사건 제외·한국어 문구·폐쇄 보도 줄·러시아 RU).
- **한계**: 화면을 보지 못했다. 좌표 있는 사건(도시가 잡힌 RSS 속보 포함)에는 붙지 않아서 쿠바 공습 같은 기사도 지명이 잡히면 근거 줄이 안 뜬다. EASA가 다루는 나라만 나온다(미국·중국·한국 같은 곳의 자국 NOTAM 폐쇄는 못 본다). 공지는 «그 공역이 고위험»이라는 EASA의 판단이지 우리가 확인한 사실이 아니다. 사건 사안 낱말 목록은 시작값이다. 공지 유효일은 공지 안에서 자주 연장되므로 CSV를 1시간마다 다시 읽는다(쿠바 공지는 2027-01-04 마감이었다).

## 수렴 경보 적중 채점 v2 — 권역 안·같은 주제·실제 사건만 센다 (2027-01-02, 필성 「이런 오탐 완전히 없애줘」)

필성이 공개 적중률 API(`/api/convergence-accuracy`)에서 채점이 끝난 경보 26건 중 6건(약 23%, 95% 구간 약 11~42%)을 보고, 적중 사례의 거리가 넓다고 짚었다. 중앙아시아·카스피해 경보가 약 372km 밖 이란 공습 보도와, 홍해·바브엘만데브 경보가 약 479km 밖 페르시아만 납치 사건과 이어져 있었다. v1은 권역 상자 가장자리에서 600km까지 쳐 주면서 사건이 무슨 일인지는 보지 않았다.
- **규칙 v2(`conv-score-v2`, `src/lib/convergenceScoring.ts`)**: 장소는 사건 좌표가 경보 권역 상자 안이어야 한다(상자 밖 여유 0km, `CONVERGENCE_SCORE_RADIUS_KM`). 상자가 여럿인 화약고(사헬·그린란드/GIUK)는 기록에 첫 상자만 남아서 채점할 때 `flashpointBoxes`로 정의를 다시 읽는다. 상자가 없는 옛 기록만 중심점 150km를 쓴다. 주제는 본문에서 장소를 읽어 좌표를 붙인 뉴스 사건에만 묻는다. 제목(원문·번역)에 그 화약고 키워드가 걸려야 하고(`topicText`), 카스피해 상자에 든 이란 북부 공습처럼 같은 상자 안의 다른 일은 세지 않는다. 공식 좌표를 주는 UKMTO는 주제 조건이 없다. 72시간 창과 1차·확인 자격은 그대로다.
- **사건 후보 거르기(`convergenceFollowupEvents.ts`)**: UKMTO는 피습·나포 유형만(`isUkmtoAttackType`), 뉴스는 제목이 경보급 실제 사건(`bannerSeverity` 3 이상, 거시 속보·국책 투자 제외)일 때만 후보가 된다. 키워드 판별(`textHasKeyword`)은 `keywordMatch.ts`로 떼어 냈다. 채점 엔진이 화면 쪽 코드(`fourAxisConvergence` 등)와 같은 번들에 실려서 `h3-js`를 쓰는 `preConflictConvergence`를 끌어오지 않게 하려는 것이다. 기존 import는 다시 내보내기로 그대로 동작한다.
- **옛 적중 다시 검증(`convergenceScoringStore.ts`)**: 한 번 적은 결과는 덮어쓰지 않는 원칙은 그대로인데, v1로 굳은 적중은 읽을 때 남은 값(권역까지 거리가 0인지·사건 종류·키워드)으로 다시 본다(`isStoredHitStillValid`). 사건 좌표는 저장하지 않아서 거리가 0이 아니면 탈락이다. 탈락한 줄은 지금 받을 수 있는 사건으로 다시 채점해 그 결과로 바꾼다. 새 사건이 잡히면 hit, 없으면 miss, 아직 72시간 안이면 결과를 비워 대기로 돌린다(`WHERE outcome = 'hit'`, 한 번에 100건까지).
- **말하는 범위**: 적중은 「같은 권역·같은 주제에서 실제 사건이 났다」까지다. 경보가 그 원인이라는 판정이 아니고, 상자 안에서 우연히 난 무관한 사건도 여전히 적중으로 센다. 오탐 0을 약속하지 않고, 확인할 수 있는 세 조건(권역·주제·사건 종류)으로 좁혔다. 공개 응답의 `note`와 `radiusKm`(이제 0)에도 같은 뜻을 적었다.
- **테스트**: `convergenceScoring.test.ts`(372km·478km 오탐 재현, 같은 상자 안 다른 주제, 상자 둘, 옛 기록 150km), `convergenceFollowupEvents.test.ts`(UKMTO 유형, 비사건 제목, 옛 적중 재검증), `convergenceScoringStore.test.ts`(탈락한 적중을 miss·pending·새 hit로 바꾸는 세 경로), `convergenceAlertReport.test.ts`(권역·키워드 조회).
- **한계**: 실제 26건 기록은 보지 못했다(운영 API는 robots가 막아서 읽지 않았고 우회하지도 않았다). 두 사례는 보고된 거리(372.5km·478km)가 나오는 좌표로 다시 만들었다. 규칙을 바꾸면 적중률이 내려간다. 이 수치를 쓰는 화면은 없고 API만 공개되어 있다. 사건 풀이가 얇던 문제와 무력 시위형 화약고가 안 맞던 문제는 같은 날 아래 v3에서 다뤘다.

## 수렴 경보 적중 채점 v3 — 무력 시위를 따로 세고, 사건을 기록장에 쌓고, 수집이 덮은 경보만 채점한다 (2027-01-02, 필성 「해결하라」)

v2를 올린 직후 남은 두 한계를 풀었다. 하나는 대만 훈련·미사일 발사 같은 무력 시위형 화약고가 「경보급 실제 사건」 조건에 걸려 적중이 거의 안 나던 것이고, 하나는 뉴스 스냅샷이 키마다 한 줄만 덮어써서 경보 뒤 72시간 안의 옛 사건이 표에 없던 것이다.
- **사건 종류 둘(`FollowupKind`, `conv-score-v3`)**: 실제 타격·사고는 `kinetic`, 훈련·실사격·기동 연습·미사일 발사·방공식별구역 같은 무력 시위는 `show-of-force`다. 후자는 제목에 무력 시위 낱말이 있고(`SHOW_OF_FORCE_RE`), 「plans drills」 같은 계획·가정이 아니고(`NOT_YET_HAPPENED_RE`), 군사 움직임 분류(`classifyMilitaryMovementSignal`)를 통과할 때만이다(`isShowOfForceTitle`, `classifyNewsEventKind`). 채점은 같은 권역·같은 주제 안에서 가장 이른 `kinetic`을 먼저 고르고, 없으면 가장 이른 `show-of-force`를 고른다. 요약에 `hitsKinetic`·`hitsShowOfForce`를 따로 싣는다. 주제(권역 상자·제목 키워드) 조건은 두 종류 모두 v2 그대로다.
- **사건 기록장(`src/lib/convergenceEventLog.ts`)**: D1 표 두 개를 처음 쓸 때 `CREATE TABLE IF NOT EXISTS`로 만든다(마이그레이션 파일 없음). `convergence_followup_events`는 자격(1차·확인)이 있고 위 두 종류 중 하나로 읽히며 어느 화약고 상자 안에 든 뉴스 사건이다(60일 보관, 한 번에 200건까지, id가 같으면 한 번만). `convergence_capture_runs`는 수집이 돈 시각이다(120일 보관). 10분 크론의 `recordServerConvergence`가 뉴스를 받을 때마다 사건을 쌓고(`captureFollowupEvents`), 뉴스를 못 받았거나 쌓기가 한 건이라도 실패하면 그 회차의 수집 기록은 남기지 않는다. 채점은 UKMTO·기록장·지금 떠 있는 스냅샷 사건을 합쳐 쓰고 같은 id는 한 번만 센다.
- **수집이 덮은 경보만 채점한다(`captureCoversWindow`)**: 경보의 72시간 창 처음 90분 안에 수집 기록이 있어야 하고, 이어지는 기록 사이가 90분(`CONVERGENCE_CAPTURE_MAX_GAP_MS`)을 넘지 않아야 한다. 지금이 창 끝보다 이르면 지금에서 90분 뺀 시각까지만 본다. 못 덮은 경보는 새 상태 `unscored`로 돌리고 적중률의 분자·분모에서 뺀다. 이 상태는 읽을 때마다 계산하고 표에는 적지 않는다. 옛 v1·v2로 굳은 hit·miss 도 수집 범위 밖이면 같은 이유로 `unscored`로 읽힌다(표는 고치지 않는다). 그래서 공개 적중률은 수집이 쌓이기 전까지 다시 「수집 중」으로 돌아갈 수 있다.
- **72시간 뒤 90분을 더 기다린다(`missGraceMs`)**: 마지막 수집이 창 끝까지 닿지 않았을 수 있어서, 창이 끝난 뒤 90분 동안은 사건이 없어도 `pending`으로 둔다.
- **공개 응답**: `sources`에 `loggedEvents`(기록장에서 읽은 사건 수)·`captureSince`(수집이 처음 돈 시각)·`captureRuns`(읽은 수집 기록 수)를 더했고, `note`는 v3 뜻으로 고쳤다.
- **말하는 범위**: 무력 시위 적중은 「같은 권역·같은 주제에서 훈련이나 발사가 보도됐다」까지다. 그 훈련이 경보를 울리게 한 바로 그 움직임의 재보도일 수 있고, 그럴 때도 적중으로 센다. 그래서 요약에서 실제 타격 적중과 따로 세고 타격을 먼저 고른다. 경보가 원인이라는 판정이 아니고, 오탐 0을 약속하지 않는다.
- **테스트**: `convergenceScoring.test.ts`(종류 우선순위, `missGraceMs`, `unscored` 집계, `captureCoversWindow`), `convergenceFollowupEvents.test.ts`(종류 판별·비사건 제목·기록장용 추출), `convergenceEventLog.test.ts`(쌓기·중복·보관 기한·읽기 실패), `convergenceScoringStore.test.ts`(수집 범위 밖 `unscored`, 기록장 사건으로 hit, 무력 시위 hit), `serverConvergenceRecorder.test.ts`(상자 안 확인 사건만 쌓기, 뉴스 실패·쌓기 실패 때 수집 기록 없음).
- **한계**: 실제 26건 기록은 여전히 보지 못했다. 기록장은 배포 뒤 첫 10분 크론부터 쌓이므로 그 전 경보는 `unscored`이고, 수집이 7일쯤 이어져야 창을 덮은 경보가 10건 이상 모여 적중률이 다시 나온다(시작값). 수집은 뉴스 목록에 사건이 90분 넘게 남아 있다고 가정한다. 10분 크론이 여러 번 빠지면 그 구간은 덮이지 않은 것으로 읽혀 경보가 `unscored`로 남는다. 무력 시위·타격 낱말 목록과 90분·60일·120일·200건은 사례로 잡은 시작값이다. 화약고 상자 밖에서 난 사건은 기록장에 남기지 않는다. 이 수치를 쓰는 화면은 없다.

## 첫 방문 투어·판정 설명 (2026-12-27, 필성 지시)

X 공개 전 첫 방문자 UX 점검에서 처음 온 사람에게 안내가 하나도 뜨지 않고, 투어 9단계 중 4단계가 지금 화면에 없는 버튼(묻기·세 가지 렌즈·레이어 칩·오늘 한눈에)을 가리킨다는 것이 나왔다. 필성 「PR 올려」.
- **투어 단계(`src/lib/firstVisitTour.ts`)**: 8단계 — 지구본(30초 안내 권유) → 오른쪽 속보 창 판정(`[data-flash-verdict-summary]`, 확인·유력·단독 보도·자료 없음 기준) → 카드의 예측시장·자산 칩(`[data-live-flash-desk]`) → 왼쪽 세로 줄(`[data-left-icon-dock]`) → 모드 선택(`[data-mode-selector]`, 관측창·전술창·트레이더창, 1·2·3키) → 검색(`#app-hover-nav`) → 시그널 · 원문 서랍(`#bottom-intel-compact`) → 메뉴와 도움말(`#chrome-menu-peep`, 메뉴 펼침). 뷰어 모드별 본문 분기와 시트·레이어 패널 열기는 없앴다. `firstVisitTour.test.ts`가 각 선택자를 실제로 그리는 파일을 소스로 확인하고 옛 선택자·이모지가 돌아오면 깨진다.
- **첫 입장 자동 권유(`src/components/globe/hooks/useFirstVisitTourAutoOffer.ts`)**: 다른 자동 안내는 `AUTO_ENTRY_UX_ALERTS=false` 그대로 두고 이 투어 하나만 권한다. 조건은 데스크톱 지구본(폰·좁은 화면·트레이더창 제외) · 첫 인상 연출 끝(`firstImpression.onboardingReady`) · 랜딩·언어·모드 피커 닫힘 · 속보 플래시·기능 안내·조작키 안내·크롬 코치가 없을 때, 1.2초 뒤 한 번. 끝내거나 건너뛰면 `straitdesk-first-visit-tour-v1`로 다시 권하지 않고, 같은 탭은 `ccg-first-visit-tour-offered-v1`(sessionStorage)로 한 번만.
- **메뉴 「투어」**: 예전엔 한 장짜리 크롬 코치(없는 「묻기」를 설명)를 열었다. 이제 도움말 「화면 투어 시작」과 같은 8단계 투어를 연다(`DashboardTopChrome`의 `onStartFirstVisitTour`).
- **긴장지수 팝업이 안 사라지던 문제**: `useFirstImpressionController`의 단계 타이머 의존성에 부모가 매 렌더 새로 넘기는 콜백(`onHotTheaterAutoConsumed: () => undefined`)이 들어 있어, 시계·폴링으로 다시 그릴 때마다 5초 타이머가 다시 걸려 gti 단계가 끝나지 않았다. 콜백을 ref로 들고 의존성에서 뺐다. `GtiHeroMoment`는 모션 줄이기에서도 3초 타이머를 돌려 이동 없이 사라진다(전엔 모션 줄이기 PC에서 화면 가운데 3분 넘게 남았다).
- **판정 범례 설명**: 속보 창 머리의 확인·유력·단독 보도·자료 없음 범례에 `flashVerdictHint` 툴팁(`data-flash-verdict-legend`)을 붙였다. 카드 칩에는 원래 있었다.
- **남은 것(이번 PR 밖)**: 랜딩 히어로의 한 줄 소개·트레이더 대상 문구, 랜딩 소리 자동 재생이 스크롤해도 계속 나는 것, 25개가 넘는 메뉴 정리, 폰 폭 첫 화면 안내는 손대지 않았다.
- **한계**: 이 환경에 WebGL·브라우저가 없어 새 투어가 실제 화면에서 각 대상 위에 제자리로 뜨는지는 캡처하지 못했다. 투어는 대상이 없으면 3초 뒤 지구본으로 대신 붙는다.

## OSINT 관측창 시각 체계·우측 그룹 범례 (2026-12-27, 필성 지시)

관측창(관측 모드·인텔 다크)은 야경을 끄고 그 자리에 인프라를 넣는다. 지형 보기는 전쟁 속보 중심이고 인프라 선·점은 기본 OFF다. 3계열 위계(신호=따뜻한 주황/빨강, 해상·네트워크=시안 얇게, 에너지·기반=무광 골드 얇게)를 범례와 지도가 같이 쓴다.
- **목록(`src/lib/osintVisualHierarchy.ts`)**: 지구본의 모든 토글 레이어를 그룹(신호·군사·항공·해상·네트워크·에너지·기반·배경)에 전부 올렸다. 항목마다 prefKey·마커 모양·3계열 색·한 줄 「왜 중요한가」(`OSINT_LAYER_WHY`, 평문·매매 의견 없음)가 있다. 지도에서 선이 제거되어 「회랑」 탭 텍스트만 남은 항목(showAxisNetwork·showStrategicCorridors·showAlliedLogisticsCorridors·showSanctionsEvasionCorridors·showUsDfcSupplyChain·showBriTradeConnectivity)은 범례에서 뺐다.
- **보기 역할**: `osintViewRole({compact, weak, terrain})` → `observe-intel`(관측창 데스크톱, 인텔 다크 지도: 인프라 10종(케이블·항로·송유관·가스관·해저관·LNG·정유시설·대형 댐·IXP·AI 데이터센터) + 항공모함 위치 + 군사훈련 구역·통제구역 + 사건 콜아웃(전장 이벤트) 14개만 ON, 나머지 레이어와 배경(야경·구름·도시명·해와 달·섬광)은 전부 OFF), `observe-compact`(모바일·저사양: 핵심 신호만, 무거운 인프라 OFF), `terrain-war`(지형: 전쟁 속보 중심, 인프라 OFF). 첫 방문 `firstVisitLayerPrefs`, 보기 전환 `handleBasemapModeChange`, `GLOBE_MODES.observe.patch`가 이 패치를 쓴다. 관측 모드를 고르면 `globeModeBasemap("observe")`가 바탕 지도를 인텔로 되돌린다. 레이어 상한(일반 30·Ultra 16)을 넘지 않는다(테스트로 고정). 필성 지시(2026-12-27): 「관측창엔 인프라랑 항모위치 훈련구역 사건 콜아웃 제외 안보이는걸로」 · 「인텔모드 지도여야함」.
- **정유시설·대형 댐**: `showOilRefineries`(Climate TRACE v6, 728곳·110개국) · `showDams`(Global Dam Watch v1.0, 1,403곳·113개국)를 `useGlobeStaticLayers`(viewport-points `oil-refineries`·`dams`)와 그룹 범례 「에너지」에 연결. 무광 골드 점(정유시설)·삼각형(대형 댐). 커서를 올리면 커서 옆 카드(`CursorHoverCard`, `useHoverCard.ts` → `src/lib/infraStaticCallout.ts`)에 이름·종류·국가·한 줄 의미·실제 사실·출처가 뜨고, 누르면 카메라 비행 없이 `AnalysisPanel` 「static-infra」 카드가 열린다. 모바일 가벼운 핵심·지형 프리셋에서는 OFF.
- **야경**: `DEFAULT_LAYER_PREFS.showNightSide=false`, 저장본은 `straitdesk-observe-night-off-v1`로 1회 OFF. `layerPrefs.showNightSide`가 실제로 MapGlobeView `showNightSide` prop에 연결됐다(그 전엔 늘 켜져 있었다). 범례에서 개별로 켤 수 있다.
- **색**: `layerColorGroups.ts` 5군 팔레트·`shippingLaneStyle.ts`·`constants.ts` 경로 색·`flashNeon.ts` NEON_COLOR가 3계열이다. `MapGlobeView`의 케이블·배관·해상 항로 선 불투명도는 0.36~0.42로 낮췄다.
- **우측 그룹 범례(`src/components/globe/OsintGroupedLegend.tsx`)**: 첫 진입엔 접힌 칩(`범례 N/M`, `data-osint-legend`)만. 펼치면 그룹별 on/total·레이어별 토글·실제 불러온 건수(없으면 `—`)·출처·설명 카드. `rightRailTop()` 자리에 fixed, `zc("mapControl")`.
- **속보 점 클릭**: `GlobeDashboard`의 `openDossierById`는 이제 `flyThenOpen`을 쓰지 않는다(카메라 고정 — 「눌렀다고 애먼데 확대되지 않게」). `handleNewsSpotClick`이 `newsSpotCluster`(250km·7일, `nearbyItems` 재사용)로 겹친 속보를 묶고 여럿이면 `NewsSpotSidebar`(건수 배지·실제 판정 칩·ESC/✕ 닫기)를 띄운다.
- **하단 재생 알약**: `PreEventTimeScrubber` 접힌 칩을 `LIVE | 24h | 72h` 알약으로, 펼친 바에 `data-scrubber-quick` 빠른 이동을 더했다.
- **실험실 게이트 해제(2026-12-27)**: 관측창 핵심 범례 11개(`src/lib/observeLegend.ts`)가 쓰는 키 20개 중 `src/lib/layerLab.ts`의 `LAB_LAYER_KEYS`에 남아 있던 16개(해저케이블·해상 항로·AI 데이터센터·IXP·유·가스·해저 배관·GEM 발전소 8종·LNG 터미널)를 뺐다. 이 16개가 남아 있어 운영 사이트에서 11개 중 7개가 `enforceLabTier`에 걸려 조용히 꺼졌고, FIRMS·군용기·GPS 교란·정유시설 4개만 켜졌다(필성 제보 「11개에서도 4개밖에 안켜짐」). 레이어 패널 항목 id 8개(cables·shipping·ixp·ai-dc·oil-pipelines·gas-pipelines·lng-terminals·subsea-pipelines)도 `LAB_PANEL_ITEM_IDS`에서 뺐다. 대형 댐(`showDams`)·정유시설(`showOilRefineries`)은 원래 실험실 목록 밖이었다. GEM 광산·산업 7종(coal-mines·coal-terminals·oil-gas-extraction·iron-ore·cement·steel·chemicals)과 121 전체 범례의 나머지 실험실 키(65개 항목)는 그대로 막아 둔다 — 121 범례에서 토글해도 꺼진다. 정본 테스트 `src/lib/observeLegendPersistence.test.ts`(운영 `NODE_ENV=production`·기본 free 티어에서 `loadLayerPrefs`·`applyLayerPrefs` 경로·토글 왕복을 거쳐 11/11, 유료 티어에서는 계약 게이트가 GPS 교란만 따로 막는다는 점도 기록).
- **한계**: 이 환경에서 전체 `tsc`·전체 vitest는 메모리 부족으로 돌리지 못해 바뀐 파일 범위로만 확인했다. 지구본 위 실제 모습은 WebGL이 없어 찍어 보지 못했다.

## 손맛 UX 3종과 우측 UI 역할 분리 (2026-12-27, 필성 지시)

「손맛 더 좋게 만드는 UX강화안」 중 1·3·4를 묶어 붙였다(필성 「1·3·4 묶어서 바로」).
- **토글 페이드·카운터 롤링(`src/components/globe/ObserveLegend.tsx`)**: 11개 스위치의 활성 상태·스위치·행 바탕에 `120~150ms`(`duration-150`) 마이크로 전환. 전체/그룹 카운터 숫자는 `RollingCount`(key 변경 → `.cv-legend-roll`), 건수 숫자는 켜질 때 `.cv-legend-count-pop`. 애니메이션은 `globals.css`의 `@keyframes cv-legend-roll`·`cv-legend-count-pop`이고 `prefers-reduced-motion: reduce`에서 `animation: none`. 이 범례는 어떤 소리도 내지 않는다.
- **전역 단축키 `R` · `Space`(`src/lib/globeTactileKeys.ts`, `GlobeDashboard`)**: `R`은 전 세계 기본 뷰 복귀(`resetGlobeView`), `Space`는 「사건의 전야」 72시간 타임스크러버 재생/일시정지(`requestReplayPlayToggle` → `PreEventTimeScrubber`가 구독; 접혀 있으면 펼치고 재생). 입력칸(`input`·`textarea`·`select`·`contenteditable`·`role=textbox`), `Ctrl/⌘/Alt/Shift` 조합, 키 반복, IME 조합, 열린 모달(`[role="dialog"][aria-modal]`), 랜딩 막에서는 듣지 않는다. `Space`는 초점이 버튼·스위치에 있으면 그 요소의 누르기에 맡긴다. `/`·`Ctrl/⌘+K` 검색은 기존 `HoverNav` 그대로다. `keyboardGuide.ts`에 `R`·`Space` 줄을 더했다.
- **실시간 좌표 HUD(`src/lib/globeCoordFormat.ts`, `CursorHoverCard.tsx`, `HoverCardLayer.tsx`)**: 커서가 지구본 위에 있으면 `formatGlobeCoord`값(`37.42°N 126.53°E`)을 카드 맨 아래(`data-cursor-coord`, `font-mono tabular-nums`)에 붙이고, 카드가 없을 때(빈 바다·땅)는 그 좌표 칩만 커서 옆에 뜬다. 값은 `hoverPointerStore`의 실제 지도 투영 좌표뿐이다.
- **고정 핀(Pin)(`src/lib/globePin.ts`, `src/components/globe/GlobePinOverlay.tsx`)**: 관측창 11개 범례의 인프라 정적 종류 12종 + 대형 댐 = `OBSERVE_INFRA_PIN_KINDS`(13종), NASA FIRMS 화재 점, 군용기 점, GPS 교란 셀을 누르면 **`flyTo` 없이** 그 자리에 링과 작은 카드(`data-globe-pin-card`: 이름·종류·실제 사실·출처·좌표)를 꽂는다. 핀은 하나만 유지되고 새 점을 누르면 옮겨 간다. `ESC` 또는 카드의 `✕`(`data-globe-pin-close`)로 푼다. 군용기 클릭은 기존처럼 `openSelection`(상세 패널)을 함께 열지만 카메라는 옮기지 않는다. 정유시설·대형 댐은 `AnalysisPanel` 대신 핀 카드가 `infraStaticCalloutFor`의 종류·국가·한 줄 의미·사실·출처를 보여 준다. 공항·항구·해협·핵심 거점·AIS 등 다른 점은 기존 동작 그대로다. 소리 0건.
- **우측 UI 겹침 0건(`src/lib/floatingPlacement.ts`)**: "우측 UI 겹치지 않게!" 지시(2026-12-27). `data-floating-obstacle`이 달린 고정 크롬 — 관측창 토글 범례 기둥(`ObserveLegend` 호스트: 11개 토글 + 121개 범례 + 확대/축소), 전술창 우측 도크(`data-right-rail`), 속보 창(`LiveFlashDesk`), 핀 카드, 확대·축소(`MapZoomControl`), 하단 기둥(`data-bottom-slim`), 72시간 스크러버 — 를 `collectFloatingObstacles`로 읽어 `placeCursorTooltip`이 오른쪽·아래 → 오른쪽·위 → 왼쪽·아래 → 왼쪽·위 순으로 뒤집고, 다 겹치면 장애물 왼쪽·위로 민 뒤 뷰포트 안으로 clamp한다. `CursorHoverCard`·좌표 칩·핀 카드가 모두 같은 계산을 쓴다.
- **우측 구성(모드별)**: 관측창(인텔)=ObserveLegend 한 기둥(11개 요약 토글 → 121개 전체 범례 칩 → 확대·축소; 두 범례는 아코디언으로 하나만 펼침). 전술창·지형=뉴스 속보 창(`LiveFlashDesk`)·겹친 속보 다건 사이드바(`NewsSpotSidebar`)만 — 121개 범례 버튼을 이 자리에 따로 그리지 않는다(전에는 같은 top·right 자리에 겹쳐 「범례 25/121」 알약 아래 시그널 데스크 버튼 주황 테두리가 뚫고 나왔다). 트레이더창=풀스크린 상황판.
- **하단 서랍 버튼 이름(`BottomIntelStack.tsx`, `uiStrings.ts`)**: 하단 파란 `뉴스` 버튼이 여는 서랍은 트레이딩 · 시그널 · 자료·보고서 · 원문 네 탭이라 `뉴스`가 오해를 불렀다(필성 「하단부 뉴스 내용은 아니잖아」 → 「시그널 · 원문」 확정). 라벨을 `INTEL_DRAWER_TITLE`(시그널 · 원문 / SIGNAL · ORIGINAL)로 맞추고 툴팁·aria도 고쳤다. 관측창 접힘 하단 한 줄(`열점·속보·42초 전·1차 출처 상태줄`)은 `observeMinimal`(`isObserveIntelView`)에서 `hidden`이다.
- **테스트**: `floatingPlacement.test.ts`, `globeCoordFormat.test.ts`, `globeTactileKeys.test.ts`, `globePin.test.ts`, `ObserveLegend.test.ts`, `GlobePinOverlay.test.ts`, `keyboardGuide.test.ts`(R·Space), `newsSpotClickWiring.test.ts`(121 범례는 ObserveLegend 안에만).
- **한계**: 이 환경에 WebGL·브라우저가 없어 지구본 위 실물 배치(핀 링·좌표 칩·뒤집힘)를 눈으로 캡처하지 못했다. 전체 `tsc`는 `GlobeDashboard.tsx`에서 메모리 부족(OOM)으로 못 끝냈고, 바뀐 파일 범위 tsc와 관련 테스트 94파일(854개)로 확인한 뒤 CI `quality`에서 마저 본다. 저줌·고줌 실제 화면에서 우측 범례 높이가 720px 화면을 넘지 않는지는 실화면으로 확인이 필요하다(11개 패널·121개 패널 모두 `maxHeight`+스크롤을 걸어 두었다).

## 지구본 불가 창은 몇 번 다시 시도한 뒤에만 띄운다 (2026-12-29, 필성 지시)

필성 PC(Intel UHD 620, chrome://gpu는 WebGL 정상)에서 「이 브라우저에서는 지구본을 표시할 수 없습니다」 창이 자꾸 떴다. 부트가 WebGL2 컨텍스트를 딱 한 번 만들어 보고, 실패하면 그 결과를 영구 캐시해 곧바로 창을 띄웠기 때문이다.
- `src/lib/webglSupport.ts`: WebGL2 성공만 끝까지 캐시하고, 실패(webgl1·none)는 `FAILED_PROBE_TTL_MS`(5초)만 기억한다. 부트는 `resolveWebglSupport()`로 판정하는데, 첫 시도가 실패하면 `WEBGL_PROBE_RETRY_DELAYS_MS`(0.3·1·3초) 간격으로 다시 만들어 보고 모두 실패했을 때만 그중 가장 나은 결과를 낸다. 진짜로 WebGL2가 없는 브라우저는 약 4초 늦게 같은 창을 본다.
- `GlobeBootLoader`가 `resolveWebglSupport()`를 쓴다. 판정 중에는 기존 로딩 화면이 그대로 보인다. 안내 창 해결 방법에 「브라우저 창을 모두 닫고 다시 열기」 한 줄을 더했다(그래픽이 멈춘 뒤 Chrome이 그 세션에서 WebGL을 막는 경우).
- **테스트**: `src/lib/webglSupport.test.ts`.
- **한계**: 간격·횟수는 시작값이고 실측이 아니다. Chrome이 GPU 오류 뒤 그 세션 동안 WebGL을 막은 경우는 재시도로 풀리지 않는다. 지도를 띄운 뒤의 컨텍스트 손실은 원래대로 `webglRecovery.ts`가 맡는다. 화면은 보지 못했다(샌드박스에 WebGL이 없다).

## 쓰던 지도가 그래픽을 잃으면 새로고침 전에 WebGL을 새로 열어 본다 (2026-12-30, 필성 제보)

필성 PC(UHD 620)에서 지구본이 뜬 직후 움직이자 화면이 하얗게 튀고(GPU 리셋) 「지구본을 표시할 수 없습니다」 창으로 떨어졌다. 예전 흐름은 컨텍스트를 잃고 3초 안에 안 돌아오면 바로 새로고침이었고, GPU가 멈춘 직후엔 브라우저가 그 사이트의 3D를 막아 새로고침한 부트가 WebGL2를 못 열었다.
- `src/lib/webglRecovery.ts`: 되살아나기를 5초 기다린다(`CONTEXT_RESTORE_WAIT_MS`). 그래도 안 오면 `resolveWebglSupport({ fresh: true })`로 WebGL2를 새로 만들어 보고 `decideAfterContextLoss`로 정한다. 열리면 새로고침(10분에 한 번), 열리지만 최근에 새로 열었으면 버튼만, 안 열리면 `gpu-blocked`: 새로고침하지 않고 5초마다 2분까지 다시 재 보다가 열리면 그때 새로 연다.
- `WebglContextLostOverlay`의 `gpuBlocked`는 「그래픽이 멈췄습니다」와 브라우저를 다시 여는 길, 버튼을 바로 보여 준다. 컨텍스트를 잃은 시각은 탭 저장소에 남겨(`markWebglContextLost`) 새로고침 뒤 불가 창이 10분 동안 그 이유를 먼저 말한다.
- **테스트**: `src/lib/webglRecovery.test.ts`, `src/lib/webglSupport.test.ts`, `src/components/WebglContextLostOverlay.test.ts`.
- **한계**: GPU가 왜 멈췄는지(그래픽 메모리 부족인지 드라이버 시간 초과인지)는 확인하지 못했다. 필성 PC의 chrome://gpu 로그로 봐야 한다. 이 변경은 멈춘 뒤의 복구만 다루고 멈춤 자체를 줄이지는 않는다. 화면은 보지 못했다(샌드박스에 WebGL이 없다).

## 허락이 필요한 원천은 기본 꺼짐 (2026-12-29)

DeepState와 MarineTraffic은 상업 이용에 허락이 필요해서 `DEEPSTATE_ENABLED=1`, `MARINETRAFFIC_ENABLED=1`이 있을 때만 부른다(`src/lib/licensedSources.ts`, 워커는 wrangler 변수). 키만 있어서는 부르지 않는다.
- DeepState가 꺼져 있으면 사건 파일의 우크라이나 통제 구역 근거도 LiveUA 최신 통제면으로 판별한다. 통제 주체는 알 수 없고, 수집 시각과 7일 넘게 벌어진 사건은 판별하지 못한다.
- 저장소의 `public/data/ukraine-occupied-deepstate.json` 사본과 이를 만들던 스크립트는 지웠다. 예전 커밋 이력에는 남아 있다.

## 속보 카드에 관련 영상 후보를 붙인다 (2026-12-31, 필성 지시)

필성 「텍스트 많이 있는 것도 좋은데 영상도 많이 보였으면 좋겠어 곳곳에서」 → 「그렇게 가라」. 첫 자리는 오른쪽 속보 창 카드다.
- **어떻게 붙나(`src/lib/news/flashVideoMatch.ts`)**: 하단 서랍 동영상 탭이 이미 받는 `/api/video-news`(BBC·로이터·AP·알자지라·DW 유튜브 최신 영상 메타, D1·엣지 캐시)를 `useFlashVideoPool`이 영어 제목 그대로 받아 오고(`fetchClientJson` 2분·5분 폴링, 속보 탭이 보일 때만), 카드의 원문 제목과 `isSameEventTitles`(낱말 2개 이상·작은 쪽 60% 이상)로 견주며 게시 시각이 36시간 안일 때만 후보로 둔다. 한 카드에 최대 2개, 시각이 가까운 순. 새 수집·번역·LLM 호출은 0건이다.
- **화면(`FlashVideoChips.tsx`)**: 카드를 펼치면 썸네일 칩이 나오고, 누르면 그 영상 하나만 youtube-nocookie 임베드로 재생한다(자동재생 없음, 영상은 저장하지 않는다). 칩 위에 「제목이 비슷한 방송 영상이며 이 사건의 현장 영상인지는 확인되지 않았습니다」를 적는다. 영상이 붙은 카드는 「요약 보기 ▾」 단추가 생긴다.
- **말하는 범위**: 제목이 같은 사건처럼 읽혀 붙인 후보이지 판정이 아니다. 판정 배지(확인·유력)는 영상이 바꾸지 않는다.
- **테스트**: `flashVideoMatch.test.ts`, `FlashVideoChips.test.ts`.
- **한계**: 화면을 보지 못했다(샌드박스에 브라우저가 없다). 36시간·낱말 겹침 기준은 시작값이고 실제 피드에서 적중률은 재지 못했다. 영상 풀은 방송 5곳(지정학 판)이고 경제 판 영상(Bloomberg·CNBC·FT)은 아직 붙이지 않는다. 지구본 핀 카드·사건 파일·1·2번 화면 방송 플레이어는 이 PR 밖이다(준비 중).

## 사건 파일에도 관련 영상 후보를 붙인다 (2026-12-31, 필성 지시)

필성 「영상 덜 붙인 곳은?」 → 「1번이랑 5번」. 1번이 사건 파일이다. 속보 카드에 붙인 영상 후보를 같은 규칙으로 사건 파일(`ParchmentDossier`) 보조 칸에도 붙였다.
- **방식**: `useFlashVideoPool`이 받는 `/api/video-news` 풀을 `pickVideosForFlash`(영어 제목 낱말 2개 이상·60% 이상 겹침, 게시 36시간 안, 최대 2개)로 견준다. 새 수집·번역·LLM 호출은 0건이고, 같은 주소는 `fetchClientJson`이 합쳐서 속보 창과 두 번 나가지 않는다.
- **화면**: 사진·영상 칸 바로 아래 `data-dossier-related-video`. 칩은 `FlashVideoChips`의 `tone="parchment"`(양피지 색)이고 누르면 그 영상 하나만 youtube-nocookie로 재생한다. 후보가 없으면 칸 자체를 그리지 않는다. 「제목이 비슷한 방송 영상이며 현장 영상인지는 확인되지 않았습니다」 문구는 그대로 붙는다. 판정은 영상이 바꾸지 않는다.
- **원 게시물 영상과 따로**: 라이브유에이 원 게시물이 링크한 영상(`liveua.videoUrl`)은 예전 칸 그대로다.
- **테스트**: `ParchmentDossier.video.test.ts`, `FlashVideoChips.test.ts`(양피지 톤).
- **한계**: 화면을 보지 못했다(샌드박스에 브라우저가 없다). 방송 5곳 영상 풀이라 군사 현장·한국 사건은 후보가 거의 안 붙을 수 있다. 36시간·낱말 겹침 기준은 시작값이다.

## 싱크탱크 글과 연례 보고서 노트에 같은 기관 채널 영상을 붙인다 (2027-01-01, 필성 지시)

필성 「영상 덜 붙인 곳은?」 → 「1번이랑 5번」. 5번이 싱크탱크 읽기 창(`ThinkTankReaderModal`)과 연례 보고서 노트(`AnnualReportNoteModal`)다.
- **채널 열 곳**(`THINKTANK_VIDEO_FEEDS`, `videoFeedCatalog.ts`): CSIS·CFR·Carnegie·Crisis Group·Brookings·SIPRI·USGS·RUSI·IISS·ODNI. 채널 ID는 핸들 페이지의 RSS 링크에서 뽑고 피드 `<name>`이 기관과 같은 것까지 확인했다(2027-01-01, 15건씩 받음). ODNI는 `@ODNI` 핸들이 영화 채널(Captive State)이라 `@ODNIgov`를 썼다. Chatham House·Atlantic Council·USCC는 채널을 확인하지 못해 뺐고, ISW는 피드가 1건뿐이라 뺐다. 더할 때도 피드 이름을 읽어 확인한다.
- **서버**: `/api/thinktank-videos`(`buildThinkTankVideoStream`, 채널마다 최근 6건, 인스턴스 메모리 30분·엣지 30분). 새 유료 호출·번역·LLM은 없다.
- **고르기**(`thinkTankVideoMatch.ts`): 글·보고서의 기관 표기(`thinkTankKeyForOrg`)가 위 열 곳에 닿을 때만, 그 기관 채널의 영상만 쓴다. 제목이 글과 낱말로 겹치고 게시가 120일 안이면 «비슷한 영상», 없으면 그 채널의 90일 안 최신 2건을 «최신 영상»으로 붙이고 문구로 어느 쪽인지 밝힌다. 연례 보고서에는 발행 시각이 없어 늘 최신 영상이다.
- **화면**: `OrgVideoStrip`이 `FlashVideoChips`(양피지 톤, 안내 문구 `note`)로 그린다. 눌러야 youtube-nocookie로 재생하고 영상은 저장하지 않는다. 후보가 없으면 칸 자체를 그리지 않는다. 영상이 그 글·보고서를 해설한다는 보장은 없다고 적는다.
- **테스트**: `thinkTankVideoMatch.test.ts`, `thinktank-videos/route.test.ts`, `OrgVideoStrip.test.ts`.
- **한계**: 화면을 보지 못했다(샌드박스에 브라우저가 없다). 120일·90일·2건·30분은 시작값이다. 기관 표기를 정규식으로 읽어서 목록 밖 기관과 표기가 다른 글에는 붙지 않는다.

## 상황실 영상 칸은 공식 채널 최신 업로드로 갱신된다 (2026-12-31, 필성 지시)

필성 「상황실은 맨날 22개더라」 → 「22개 고정은 영상이야」 「상시 업글해줘」. 상황실 영상 칸(`renderVideoStrip`)이 `situationRoomVideos()`(`intelVideos.ts`에 사람이 골라 넣은 정적 목록) 하나라서 숫자가 늘 같았다.
- **새 길(`/api/official-videos`)**: 서버가 공식 유튜브 채널 여섯 곳(`OFFICIAL_VIDEO_FEEDS`, `videoFeedCatalog.ts`: 미 국방부(Department of War)·NATO·NATO News·IAEA·United Nations·European Commission)의 Atom 피드를 받아 최신 업로드 메타를 낸다(`buildOfficialVideoStream`, 인스턴스 메모리 10분·엣지 10분, 최대 16건). 새 유료 호출·번역·LLM은 없고 방송 영상 풀(D1 사본)과 따로다. 업로드가 넓은 UN·EU 집행위는 상황실 주제 낱말(`CRINK_VIDEO_TOPIC_RE`: 중·러·이란·북한·핵·제재·NATO 등)이 제목·설명에 있는 영상만 싣는다. 한 곳도 못 받으면 지난 사본을 그대로 둔다.
- **화면**: `CrinkWatchWindow`가 창이 열려 있는 동안만 `useOfficialVideos`(10분 폴링, 숨은 탭 건너뜀)로 읽고, `pickLiveOfficialVideos`가 정적 목록에 이미 있는 영상·45일 넘은 업로드를 빼고 최신순 12건까지 `IntelVideo` 모양으로 바꿔 정적 영상 앞에 붙인다. 머리에 「최신 공식 업로드 N」이 붙는다. 재생은 기존처럼 클릭 때 youtube-nocookie 임베드다.
- **채널 ID 확인(주의)**: 처음에는 채널 페이지 본문의 첫 `channelId`를 읽었는데 미 해군·UNHCR 같은 다른 채널이 잡혀 틀렸다. 지금 ID는 핸들 페이지의 RSS `<link>`에서 뽑고 피드 `<name>`이 기관 이름과 같은 것까지 확인한 값이다(2026-12-31, 여섯 곳 모두 15건씩 받음). Council of the EU·European Parliament는 ID를 확인하지 못해 뺐다. 채널을 더할 때도 피드 `<name>`을 읽어 확인한다.
- **상황실 카드에는 자동으로 잇지 않는다**: 최신 업로드는 `situationCards`가 비어 있어 영상 칸에만 모인다. 카드별 영상(정적 `intelVideos`의 `situationCards`)은 그대로 사람이 고른다. 제목은 원문 영어 그대로다(번역 호출 0건).
- **테스트**: `officialVideoToIntel.test.ts`(변환·정적 중복·오래된 영상·상한·채널 ID 형식·주제 거름), `src/app/api/official-videos/route.test.ts`.
- **한계**: 화면은 보지 못했다(샌드박스에 브라우저가 없다). 45일·12건·10분·주제 낱말은 시작값이고 실제 적중은 재지 못했다. 공식 채널이라도 영상이 사건 현장이라는 뜻은 아니다. 첩보전 창의 영상 칸은 이번 PR 밖이다(정적 그대로).

## 외부 감시는 `/api/alert-health`를 본다 (2027-01-01, 필성 지시)

`/api/pipeline-health`의 `allOk`는 핵심 해역 선박까지 세서 알림에 쓰지 않는다. `/api/alert-health`는 기본 한국어 뉴스 사본이 60분 넘게 묵었거나 못 읽을 때, 그 사본에 기사가 없거나 가장 새 기사가 3시간 넘게 지났을 때, 에너지 시세가 묵었을 때, 외부 출처 두 곳 이상이 중단일 때 503과 이유 코드를 준다. 아니면 200이다. 판정은 `src/lib/alertHealth.ts`이고 숫자는 시작값이다. UptimeRobot 모니터 등록은 필성이 한다.
- 한계: 피드 일부만 멈춘 것은 잡지 못한다.

## 이 문서 갱신 (상시, 2026-12-15)

코드의 방향이나 사실이 바뀌면 같은 PR에서 이 문서의 해당 항목도 고친다. 이 문서를 근거로 말하기 전에 코드에서 한 번 확인한다. 오래된 문장을 그대로 믿어 틀린 답을 한 적이 있다(이메일 항목).

## 공중급유기·VIP 집결 전역 감지와 궤적 (2026-12-26, 필성 지시)

스레드에서 본 플로리다 방면 급유기 19대 이동처럼 고정 권역 밖의 집결을 잡고, 집결 기체에만 보라색 비행 궤적과 콜사인·등록번호 라벨을 붙인다.
- **감지(`src/lib/tankerVipSurge.ts`)**: 예전 7개 `TANKER_VIP_SURGE_REGIONS` 규칙(급유기 3대·VIP 2대·합산 4대)은 그대로 두고, 권역 밖 기체만 좌표 대권 거리로 묶는다(`TANKER_VIP_GLOBAL_CLUSTER`). 반경 700 km 안에서 급유기 6대 이상, 급유기 4대 이상이 같은 방향(±45°, 침로를 아는 기체가 절반 이상이고 그중 60% 이상)으로 수렴, VIP 3대 이상, 또는 합산 8대 이상이다. 미국 본토처럼 평시에도 급유기가 늘 떠 있는 곳의 오탐을 줄이려고 전략 권역보다 문턱을 높였다. `detectionMode`가 `strategic_region`인지 `global_cluster`인지 밝히고, `observedRadiusKm`·`dominantHeadingDeg`·`headingConvergedCount`·`headingObservedCount`처럼 실제로 잰 값만 싣는다.
- **지명(`src/lib/tankerGlobalPlaces.ts`)**: 감지 범위는 좌표로만 정한다. 이름표는 클러스터 중심에서 가장 가까운 넓은 지역(미국 남동부·플로리다, 카리브해 등)을 고정 표에서 고르는 용도뿐이고, 너무 멀면 위경도 표기로 돌아간다. 외부 지오코딩 API 호출은 0건이다.
- **궤적(`src/lib/tankerSurgeTrails.ts`)**: 점의 출처는 D1 `adsb_track_history`(워커가 이미 10분마다 30분 버킷으로 저장)에서 최근 12시간 행을 집결 기체 hex만 읽는 것(`tankerSurgeTrailHistory.ts`, `idx_adsb_hist_hex_at`)과, 화면 폴링이 실제로 받은 좌표를 기체별로 쌓는 세션 링버퍼 둘뿐이다. 관측 점이 1개뿐이면 LineString을 만들지 않고 기체 점·라벨만 둔다(패널에 「관측 누적 중」). **가짜 출발지·추정 경로는 넣지 않는다.** 날짜변경선을 넘는 선은 끊는다.
- **지도(`MapGlobeView.tsx`)**: 집결 기체만 `tanker-surge-trails-source` 소스(`tankerSurgeTrailsData` prop)로 그린다. 보라색 선 `#a855f7`, 번짐 `#c084fc`, 콜사인(없으면 `reg: 등록번호`, 그것도 없으면 hex) 라벨. 일반 군용기 표시는 바꾸지 않았다.
- **화면(`TankerVipSurgeBadge.tsx`)**: 전역 클러스터에는 「전역 클러스터」 칩, 관측 반경·중심 위경도·방향 수렴(주방향 도° · N/M대), 기종 표기(KC-135·KC-46·A330 MRTT 등), 기체별 궤적 상태(「궤적 N점」/「관측 누적 중」)를 보여 준다. 전역 클러스터가 있으면 배지 문구는 「N곳」으로 센다.
- **테스트**: `tankerVipSurge.test.ts`(플로리다형 10대 수렴, 평시 소수 오탐 방지, 4대 수렴, VIP 3대, 전략 권역 호환), `tankerSurgeTrails.test.ts`(1점이면 선 없음, 라벨, 날짜변경선, 링버퍼, D1 이력 연결), `tankerSurgeTrailHistory.test.ts`, `TankerVipSurgeBadge.test.ts`, `src/app/api/adsb-mil/route.test.ts`.
- **한계**: 이 환경에 WebGL·브라우저가 없어 지구본 위 보라색 궤적과 라벨 배치는 화면으로 확인하지 못했다. 문턱 값(700 km·6대·4대 수렴·45°·60%)은 필성 지시와 시작값으로 정한 것이고 실데이터 적중률로 맞춘 값이 아니다. 원격 D1에 `adsb_track_history` 행이 실제로 얼마나 쌓여 있는지는 이 환경에서 조회하지 못했다(표·워커 쓰기 경로는 코드로 확인). 전역 6대 문턱은 미 본토 평시 훈련 편대에서도 뜰 수 있다 — 그 경우 방향 수렴 조건을 더 좁히거나 반경을 줄인다.

## 「사건의 전야」 72시간 타임스크러버와 3축 수렴 「집중 조명」 (2026-12-26, 필성 지시)

몰입 UX 제안 4종 중 두 가지(「사건의 전야」 72시간 타임스크러버 · 3축 수렴 스포트라이트)를 붙였다(필성 「싹다」 승인). 둘 다 신규 독립 lib·컴포넌트이고 GlobeDashboard 배선은 두 줄뿐이다.
- **타임라인(`src/lib/timelineReplay.ts`)**: `filterEventsAtReplayCursor(events, cursorMs, { nowMs })`가 창 `[지금-72h, 지금]` 안에서 실제 관측 타임스탬프가 있는 사건만 세고, 커서 이하만 활성(`active`), 커서 기준 6시간 안이면 `isFresh`(「방금」)로 둔다. 타임스탬프가 없거나 창 밖인 입력은 버리고 `droppedNoTimestamp`·`droppedOutsideWindow`로 수만 센다. 밀도 스파크바는 24구간(3시간)이고 빈 구간은 0으로 남긴다(「관측 N건 · 빈 구간 K/24」). 재생 속도는 1x·4x·12x이고 1x는 타임라인 1시간/초(72시간을 72초에), 4x는 18초, 12x는 6초. 날짜만 확인된 사건은 `precision: "day"`로 시각을 지어내지 않는다.
- **화면(`src/components/globe/PreEventTimeScrubber.tsx`)**: 왼쪽 아래 접힌 알약(「◀◀ 사건의 전야 72h · 관측 N건」)을 누르면 바가 펼쳐진다. 재생/일시정지, 속도 3단, 「LIVE로 복귀」, 구간 클릭 점프, 최근 활성 4건 목록(좌표가 있으면 누를 때 `flyTo`). 입력은 지구본이 이미 들고 있는 `bannerArrivals`·`ukmtoIncidents`와 클라이언트 저장소(여행경보 `travelAdvisoryClient`, 세션에 울린 3축 이상 수렴 경보)뿐이다. 새 유료 API·LLM·소리 0건.
- **집중 조명(`src/lib/convergenceSpotlight.ts` + `src/components/globe/ConvergenceSpotlightOverlay.tsx`)**: 독립 축 `>= 3`인 수렴 경보(`FlashAlert.theaterConvergence.axisCount >= 3`)가 최근 30분 안에 울렸을 때만 왼쪽 위에 「◎ 집중 조명 · 대상 · N축」 알약이 선다. 켜면 지구본 나머지 영역을 `rgba(0, 0, 0, 0.4)` 원형 비네트로 어둡게 하고(`pointer-events: none`, 지도 조작 유지) 대상 좌표 주변에 얇은 전술 그리드 링·원형 포커스 창(SVG)을 그린다. 링 위치는 MapLibre `project()`를 지도 `move` 이벤트 때만 읽어 CSS 변수 `--cv-spot-x/y`로 옮긴다(React 리렌더·지구본 재그리기 없음). 레이어는 지도 캔버스 바로 위 `z-[10]`이라 하단 기둥(z 20)·지도 크롬(z 100)·좌측 도크(z 300)·상단 배너(z 900·1000)·닫기 버튼(600 이상)과 겹치지 않는다.
- **소리(모바일 무음 절대 원칙)**: `shouldPlaySpotlightPing`이 `isMobileAudioBlocked`·`(pointer: coarse)`·`(max-width: 768px)`·랜딩 잠금을 모두 걸러 낸다. 데스크톱에서 사용자가 소리를 직접 고른 ON 상태(`hasSoundChoice() && readSoundEnabled()`)일 때만 켜는 순간 Web Audio 사인파 저음 핑(A3→D3, 420ms) 1회. AudioContext가 없거나 잠겨 있거나 던지면 조용히 false. 좁은 화면·터치에서는 「핑 소리」 토글 자체를 그리지 않는다.
- **배선(`GlobeDashboard.tsx`)**: `ViinaReplayHud` 바로 아래에 컴포넌트 두 개만 둔다. 수렴 경보는 `TheaterConvergenceFlashWatcher`가 데스크톱에서만 울리므로 집중 조명도 데스크톱에서만 뜬다.
- **테스트**: `timelineReplay.test.ts`(커서 활성·6시간 강조·창 밖/시각 없음 제외·밀도 24칸·속도 환산·데이터 변환), `convergenceSpotlight.test.ts`(3축 판정·저장소·30분 창·소리 게이트·AudioContext 폴백·CSS 계약), `PreEventTimeScrubber.test.ts`·`ConvergenceSpotlightOverlay.test.ts`(SSR 렌더).
- **한계**: 이 환경에 WebGL·브라우저가 없어 지구본 위 비네트·링 위치와 실제 프레임을 눈으로 확인하지 못했다. 타임스크러버는 지구본 레이어에 사건 핀을 따로 그리지 않고, 목록에서 누르면 그 좌표로 날아가는 데까지만 한다. 수렴 경보 기억은 세션 메모리라 새로고침하면 비운다(지어낸 과거 경보를 만들지 않는다). 반경(190px·좁은 화면 132px)·30분 활성 창·40% 어둡기는 시작값이다.

## 제품 컨셉 (2026-12-23, 필성 지시)

CrossCheckGlobe는 군사·지정학 사건에 근거 등급(확인·유력·자료 없음)을 붙이고, 그 사건이 닿는 자산과 예측시장을 같은 화면에서 잇는 터미널이다. 방향은 군사 OSINT와 투자 둘이다. 지도만 있는 서비스와 시세만 있는 서비스 사이가 비어 있어서, 둘을 근거로 잇는 데 자리를 잡는다. 속보를 빨리 찍는 경쟁은 하지 않는다. 타깃은 방산·원자재·해운을 보는 트레이더와 리서처다.
- **군사 OSINT 자료**(기지·항모·핵잠·핵시설 등)는 값마다 출처 URL과 확인일을 남기고, 화면에도 출처와 `확인`·`유력`·`자료 없음`·`미확인`을 같이 보인다. 이 셋이 없는 값은 화면에 올리지 않는다. 공용 검사는 `src/data/militaryOsintIntegrity.test.ts`다. 항모용 `validateNavalEvidence`(`src/lib/maritime/navalEvidenceValidator.ts`)로 기지·해외 항모·핵잠 검증 시드·전략 핵시설의 출처 URL·확인일·좌표와 id 중복을 한꺼번에 본다. 새 군사 자료 파일은 이 테스트의 `SETS`에 한 줄을 더한다. 빈 곳 하나: 전략 핵시설(`strategicNuclearSites.ts`)에는 확인일 칸이 없어 확인일 검사에서 빠져 있고, 테스트에 `it.todo`로 적어 뒀다. 자동 수집 자료와 실시간 핵잠 후보는 이 검사 밖이다.
- **투자 화면**은 사건·속보에 이어질 때 둔다. 예측시장 카드, 시세 보드, 차트, 공시 칸이 그 예다. 사건과 이어지지 않는 시세판은 새로 만들지 않는다. 같은 시간대에 걸린 단서까지만 적고 원인을 단정하지 않으며, 사라·팔라는 말은 쓰지 않는다.
- 전쟁사 유비·첩보 블록 도감 같은 읽을거리는 사건 판정에 이어지지 않으면 우선순위를 낮춘다.
- 투자 화면 전체가 꺼진 것은 아니다. `SHOW_INVESTMENT_UI`(`src/lib/investmentUi.ts`, 지금은 `LAB_UI`)는 반사실 투자 카드·장 개장 칩·벙커 투표·등불 시세판 같은 일부만 가린다.
- 한계: 이 컨셉은 필성의 방향 지시이고, 사용자 반응으로 확인한 것이 아니다. 얼리버드 예약 수와 사건 파일 이용 같은 실제 지표는 아직 없다.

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

## 에이전트 스킬 (2026-12-19)

`.agents/skills/`에 공개 스킬 팩 5종에서 CrossCheckGlobe의 웹·성능·보안·마케팅에 쓰는 핵심 스킬만 골라 넣었다. 원본 파일은 이 저장소 문구 규칙으로 고치지 않았다. 전체 목록·출처·라이선스는 `.agents/skills/README.md`에 있다. 맡은 작업에 맞는 스킬이 있으면 그 폴더의 `SKILL.md`를 먼저 읽는다. Codex는 저장소의 `.agents/skills`를 바로 읽는다.

- **vercel-labs/agent-skills** (6개, `.agents/skills/<이름>/`): `composition-patterns`, `deploy-to-vercel`, `react-best-practices`, `vercel-optimize`, `web-design-guidelines`, `writing-guidelines`
- **anthropics/skills** (5개, `.agents/skills/<이름>/`): `claude-api`, `frontend-design`, `mcp-builder`, `skill-creator`, `webapp-testing`
- **coreyhaines31/marketingskills** (15개, `.agents/skills/<이름>/`): `ab-testing`, `ai-seo`, `analytics`, `copy-editing`, `copywriting`, `cro`, `emails`, `launch`, `onboarding`, `paywalls`, `pricing`, `schema`, `seo-audit`, `signup`, `social`
- **trailofbits/skills** (플러그인 6개, 스킬 7개, `.agents/skills/trailofbits/<플러그인>/skills/<스킬>/SKILL.md`): `audit-context-building`, `differential-review`, `insecure-defaults`(SKILL.md 없음, commands만), `sharp-edges`, `static-analysis`(`codeql`, `sarif-parsing`, `semgrep`), `supply-chain-risk-auditor`
- **agamm/claude-code-owasp** (1개, `.agents/skills/owasp-security/`): `owasp-security` — OWASP Top 10:2025·ASVS 5.0·LLM 앱 Top 10·에이전트 앱 Top 10 기준 보안 리뷰. LLM 프롬프트·출력 처리·도구 권한을 고치거나 검토할 때 먼저 읽는다.
- **tradermonty/claude-trading-skills** (7개, `.agents/skills/<이름>/`, 2026-12-25): `signal-postmortem`, `pre-trade-discipline-gate`, `market-breadth-analyzer`, `economic-calendar-fetcher`, `technical-analyst`, `backtest-expert`, `exposure-coach`. 트레이더 쪽 참고용이다. 앞의 둘은 사건 배지 적중률 기록(`src/lib/verdictAccuracy.ts`)의 채점 방식을 견줄 때 읽고, `signal-postmortem`·`backtest-expert`의 기준 일부는 2026-12-25에 적중률 집계에 반영했다. 스킬이 있다고 사건과 이어지지 않는 시세판을 새로 만들지는 않는다(「제품 컨셉」). 스크립트는 돌려 보지 않았고 FMP 키는 없다.
- **저장소 자체** (3개): `verification-before-completion` — 완료·사실 보고 전에 실제 도구 출력·테스트 결과·파일 원문으로 주장을 확인하는 절차. `extreme-fact-insight` — 관측·주장·추론·미확인 분리, 경쟁가설분석(ACH), 극단적 팩트주의 문체 스킬(`.agents/skills/extreme-fact-insight/SKILL.md`). `premium-terminal-landing` — 랜딩 히어로·스크롤 스토리용 프리미엄 터미널 디자인 스킬(`.agents/skills/premium-terminal-landing/SKILL.md`).

trailofbits는 플러그인 폴더 구조를 그대로 둔다. 스킬이 플러그인 루트의 `scripts/`, `workflows/`, `agents/`, `references/`를 상대 경로로 읽기 때문이다. 원본 레포에 LICENSE가 없는 vercel-labs 팩을 빼면 스킬마다 라이선스 파일이 들어 있다.

## 완료·사실 보고 전 검증 (2026-12-19)

작업이 끝났다고 말하거나 사실을 보고하기 전에 `.agents/skills/verification-before-completion/SKILL.md`를 따른다. 돌리지 않은 테스트를 통과했다고 쓰지 않고, 읽지 않은 파일 내용을 단정하지 않는다. PR·CI 상태는 `gh pr view`·`gh pr checks` 출력으로 확인한다. 확인하지 못한 것은 "미확인"으로 적는다.

## 극단적 팩트주의 ACH 인사이트 (상시, 2026-12-20)

AI가 분석·요약·인사이트 글을 쓰거나 그 프롬프트를 고칠 때 `.agents/skills/extreme-fact-insight/SKILL.md`를 따른다. 정보분석의 경쟁가설분석(ACH)과 증거 등급([liberty91ltd/cti-skills](https://github.com/liberty91ltd/cti-skills), MIT)에 관측·주장·추론·미확인 4분류([KhademOHAli1/investigate-and-fact-check](https://github.com/KhademOHAli1/investigate-and-fact-check), MIT)를 CrossCheckGlobe 자료에 맞게 결합했다.

- **관측·주장·추론·미확인**: 자료에 적힌 사실, 누군가 한 말, 분석가 해석, 자료에 없는 것을 문장마다 구분한다. 확인된 사실이 없으면 `자료 없음`·`미확인`, 인과가 확정되지 않았으면 `연관 가능성`으로만 쓴다.
- **경쟁가설분석**: 가설을 최소 3개(평시 가동·우연·센서 오류 같은 반증 가설 포함) 세우고 반박 증거로만 지운다. 모든 가설에 맞는 비변별 근거는 버리고, 단일 출처·언론 발(`press_originated`) 보도는 린치핀(결론을 가르는 근거)으로 승격하지 않는다.
- **문체**: `확실히`·`명백히`·`틀림없이`·`긴장이 고조되고 있다`·`clearly`·`obviously`·`proves`·`definitely` 같은 단정과 수식어를 쓰지 않는다.
- **적용 범위**: 추가 LLM 호출 0건. 기존의 모든 AI 분석·요약·인사이트 데스크 프롬프트가 `deskStyle()`을 통해 짧은 규칙 네 줄을 싣는다. 번역·RSS 수집·알림·의도 분류처럼 분석 글을 쓰지 않는 경로에는 붙이지 않는다.
- **코드**: 프롬프트 규칙은 `src/lib/llm/deskStyle.ts`의 `FACT_INSIGHT_KO`·`FACT_INSIGHT_EN`, 출력 가드는 `src/lib/aiGroundingGuard.ts`의 `KO_CLAIM_RULES`·`EN_CLAIM_RULES`, 테스트는 `src/lib/llm/deskStyle.test.ts`·`factInsightSkill.test.ts`·`aiGroundingGuard.test.ts`다.

## 프리미엄 터미널 랜딩 (상시, 2026-12-20)

CrossCheckGlobe 랜딩·히어로·스크롤 스토리 화면을 새로 만들거나 고칠 때(`LanguageGateOverlay`, `LandingContent`, `LandingCurtain` 등)는 `.agents/skills/premium-terminal-landing/SKILL.md`를 먼저 읽는다. `anthropics/skills`의 `frontend-design`(Apache-2.0), `MengTo/Skills`의 `cinematic-scroll-storytelling`(MIT), `MiddleSugar7000/premium-saas-web-skill`(MIT) 원칙을 CrossCheckGlobe 랜딩에 맞게 묶었다.

- **슬롭 금지**: 모든 카드 fade-up, 보라 그라데이션, 두 번째 포인트 컬러(시안·에메랄드·로즈), 뜻 없는 배지·이모지·지어낸 수치를 쓰지 않는다.
- **조명·절제**: 다크 베이스 + 앰버 한 점(화면 면적 5% 이하), 패널 상단 1px sheen, 1px 헤어라인 보더, 흰색 투명도(100/75/55/40) 기반 텍스트 계층.
- **스크롤**: `sticky` 히어로를 `z-10` 커튼 본문이 덮고(영상 페이드아웃), 선언문은 `--landing-fill`로 한 구절씩 켜지며, 01→04 카드는 sticky로 포개지며 이전 카드가 `scale 0.94`로 물러난다. 스크롤마다 `useState` 리렌더 없이 DOM ref의 CSS 변수 + `requestAnimationFrame`, 바뀌는 속성은 `transform`·`opacity`만 쓴다.
- **모션 줄이기**: `prefers-reduced-motion: reduce`에서는 커튼·텍스트 필·카드 스택을 정적 상태로 둔다. 지구본 영상의 무음 자동재생은 설정과 무관하게 유지한다.
- **상단 바 엠블럼(2026-12-24 새 원형 엠블럼)**: 히어로 상단 바는 3단 그리드(`minmax(0,1fr) auto minmax(0,1fr)`)다. 왼쪽에 `BETA` 배지 + `CrossCheckGlobe` H1(`#lang-gate-title`) + 표어, 정중앙에 새 원형 엠블럼(`CROSSCHECKGLOBE / OPEN-SOURCE TERMINAL`)의 가운데 지구본·궤도 표식만 단독으로(`VerdictGlobeEmblemSymbol` compact = `public/brand/emblem-mark.png`, 48px / `lg` 56px · `brightness` 없이 `bg-slate-950/80` 어두운 링과 얇은 딥 앰버 링으로 가라앉힌 다크 톤), 오른쪽에 터미널 상태를 두고, 중앙 블록은 `pointer-events-none`이다. 상단 바 세로 여백은 `py-1`(약 57px / 65px), 768~1023px에서는 표어(`GEOPOLITICAL INTELLIGENCE`)와 `ACCESS / 01`을 감춰 중앙과 겹치지 않게 하고, 390px 컴팩트 게이트에는 같은 다크 톤의 56px 표식만 얹는다.
- **보존**: `useLandingVideoAutoplay`·`영상 소리` 토글·`holdLandingSound()`·BETA 칩·SEC 01~04 문구·768px 미만 컴팩트 게이트·`?enter=1` 스킵·e2e 선택자(`/한국어로 들어가기|^한국어$/`).
- **코드**: `src/components/LanguageGateOverlay.tsx`, `src/components/VerdictGlobeEmblem.tsx`(정적 PNG 엠블럼: `VerdictGlobeEmblemSymbol` compact=`/brand/emblem-mark.png`·detail=`/brand/emblem-full.png`, `VerdictGlobeEmblem`은 전체 크레스트), `src/app/globals.css`의 `.landing-terminal-*`, 테스트 `src/components/LanguageGateOverlay.test.ts`·`src/components/VerdictGlobeEmblem.test.ts`.

## 옛 랜딩은 내렸다 (2026-12-26, 필성 지시)

첫 화면 소개는 `/`의 `LanguageGateOverlay` 하나다. `/landing`은 `next.config.mjs`의 redirects가 `/`로 보내고(임시 307), 모바일은 `?landing=1`이어도 옛 소개 막(`LandingCurtain`)을 띄우지 않는다. 「나가기」는 `/`를 문서째 새로 연다(`ExitLinks`가 이 링크만 `<a>`로 그린다).
- `src/components/landing/`의 `LandingContent`·`LandingCurtain`과 `src/app/landing/page.tsx`는 지우지 않았고 화면에는 나오지 않는다. 아래의 증거 카드·랜딩 이메일 칸 설명은 이 화면 이야기라 지금은 보이지 않는다.
- 새 첫 화면에는 이메일 신청 칸이 없다. 신청은 지구본 안의 창에서 받는다.

## 전역 저줌은 빛 점만 남기고 글자·큰 아이콘을 접는다 (2026-12-26, 필성 지시)

야경 도시 불빛은 아름다운데 그 위에 오버레이 네 겹이 겹쳐 지구를 덮었다(필성: 「야경 너무 복잡하고 더러워졌어 아름다움이 사라졌는데」). 전역(지구 전체) 저줌에서만 시각 밀도를 낮추고, 확대·호버·클릭·펼침에서 그대로 되살린다. 경계는 `src/lib/globeOverviewDensity.ts`의 `OVERVIEW_DENSITY_MAX_ZOOM`(=`GLOBAL_CHROME_MAX_ZOOM`=3.4)이다. MapGlobeView가 지도 컨테이너에 `data-globe-overview="1"`을 달고(줌 3.4 미만), `globals.css`가 그 값을 보고 접는다.
- **군사훈련·에너지 이상 콜아웃**: 저줌에서는 발광 점(핀)만 남기고 글자 칩은 숨긴다. 핀에 호버하거나 포커스가 들어가면 칩이 열린다. 핀은 천천히 숨 쉰다(모션 줄이기에서는 멈춤). 호버로 칩이 열릴 때 오른쪽·위가 좁으면 왼쪽·아래로 뒤집는다(`src/lib/mapCalloutPlacement.ts`).
- **전략 핵시설 별 마커(89곳)**: 저줌에서는 6px 은회색 점만 보인다. 호버하면 20px 별 배지와 툴팁이 돌아온다. 클릭과 레이어 토글(`showStrategicNuclearSites`)은 그대로다. (동맹·CRINK 거점 별과 개관 콜아웃은 기존대로 `GLOBAL_CHROME_MAX_ZOOM` 아래에서 꺼진다.)
- **겹친 채움 링**: `map-rings`의 `circle-opacity`를 줌 식(`RING_FILL_OPACITY_BY_ZOOM`)으로 바꿔 저줌에서 0.06~0.1로 낮추고 1px 테두리(`RING_STROKE_OPACITY_BY_ZOOM`) 위주로 둔다. 해역 경보 링(`SEA_ALERT_RING_OPACITY_BY_ZOOM`)도 저줌 채움을 0.16~0.2로 낮췄다.
- **바탕지도 지명 라벨**: OpenFreeMap Dark·Liberty의 두 언어 `text-field`(`name:latin\nname:nonlatin`)를 UI 언어 하나로 바꾼다(`src/lib/basemapPlaceLabels.ts`, 한국어는 `name:ko`→`name:en`→`name:latin`→`name`). 야경(인텔) 바탕에서는 불투명도 0.58·헤일로 0.7·글자를 한 단계 작게, 바다 이름(`water_name`)은 저줌에서 더 옅게(줌 1.5 0.2, 3.4 0.3) 둔다. style.load·컨텍스트 복구·베이스맵 전환·언어 변경 때마다 다시 칠한다.
- **하단 기둥**: `DashboardOverlayHost`가 기둥에 `data-bottom-slim="open|closed"`를 단다. 기본은 `closed`다. 실시간 수신 띠와 1차 출처 상태줄(테두리만 걷어 한 줄), 「레이어 · 상태」 단추(`data-bottom-slim-toggle`), 면책 한 줄만 남고, 레이어 칩과 시간 막대는 단추를 눌러야 나온다(`#bottom-slim-full`). 첫 방문 투어 중에는 기둥을 펴 둔다(투어 8단계 「시그널 · 원문」이 `#bottom-intel-compact`를 가리킨다). e2e 스모크는 `ensureBottomDockExpanded`로 펴고 나서 칩을 누른다.
- **한계**: 이 환경에 WebGL이 없어 지구본 위 모습을 직접 찍어 보지 못했다. 단위 테스트와 정적 검사로만 확인했다. 라벨 불투명도·글자 크기·링 불투명도 값은 시작값이다.

## 랜딩 히어로 영상은 데스크톱에서 1080p가 바닥이고, 첫 렌더 기본값도 1080p다 (2026-12-24 → 2026-12-27, 필성 지시)

`src/lib/landingVideoQuality.ts`의 화질 선택에서 저사양(코어 4 미만·RAM 4GB 미만)·Ultra-Lite·FHD 미만 화면의 데스크톱은 720p가 아니라 1080p를 받는다. 모바일·데이터 절약·느린 회선(3g 이하)은 데이터 때문에 계속 720p다. 1440p·2160p 조건은 그대로다. 파일 크기는 720p 2.5MB, 1080p 9.3MB다.

2026-12-27부터 `LanguageGateOverlay` 화질 티어의 초기값은 `LANDING_VIDEO_FALLBACK_TIER`(720p)가 아니라 `initialLandingVideoTier()`다. 브라우저에서는 첫 렌더 시점에 바로 기기·회선을 감지해 데스크톱 일반 진입은 1080p(고사양은 1440p·2160p), 모바일·데이터 절약·저속 회선은 720p로 시작한다 — 감지 전에 720p를 먼저 받지 않는다. 서버 렌더처럼 기기를 알 수 없을 때만 `LANDING_VIDEO_DEFAULT_TIER`(1080p)를 쓴다. 재생 오류가 나면 한 단계씩 내려가는 폴백(`previousLandingVideoTier`)은 그대로이고 720p에서 멈춘다.
- 한계: 저사양 PC에서 1080p가 끊기지 않는지는 재생해 보지 못했다. 화질 수동 선택 UI는 없고 자동 감지만 있다.

## 로딩 화면과 웹 아이콘은 엠블럼이다 (2026-12-23)

로딩 화면(`GlobeLoadingScreen`)의 셰이더 지구와 퍼센트 원을 걷어내고 엠블럼(`VerdictGlobeEmblemSymbol`, detail)을 가운데에 놓았다. 2026-12-24 새 원형 엠블럼(`CROSSCHECKGLOBE / OPEN-SOURCE TERMINAL`, 1024px 마스터 `downloads/ccg-emblem-new.png`)으로 웹·앱 아이콘·스플래시·파비콘·OG 카드를 전부 교체했다.
- **로딩 화면**: WebGL을 쓰지 않는다. 배경은 정적 먹색에 엠블럼 뒤 앰버 번짐 한 곳(7%)뿐이다. 엠블럼은 3.6초 주기로 숨쉬고(`opacity`·`scale`), 모션 줄이기에서는 멈춘다. 퍼센트는 왼쪽 아래 모서리에 크고 가볍게(`data-loading-percent`, 가는 굵기 300) 두고, 화면 아래 끝 2px 선이 같은 값으로 앰버색으로 찬다(`transform: scaleX`만 바뀐다). `aria-label`의 「로딩 중, N퍼센트」와 `yieldGpu`·`waitingForMap` 속성은 그대로다. `yieldGpu`는 이제 받기만 하고 쓰지 않는다.
- **브랜드 자산(2026-12-24)**: 마스터는 `public/brand/emblem-full.png`(1024, 원형 알파 크롭)와 가운데 표식만 잘라낸 `public/brand/emblem-mark.png`(512)다. `scripts/generate-brand-assets.py`(`npm run brand:assets` / `npm run icons:native`, Pillow)가 웹 아이콘(`icon-512.png`·`apple-icon-180.png`·`src/app/icon.png`·`apple-icon.png`, 한 변의 78%)과 `src/app/favicon.ico`(16·32·48 — 글자가 뭉개지지 않게 중앙 지구본·십자 크로스헤어만 남긴 굵은 표식), Android 런처(78%)·둥근(70%)·적응형 전경(62%)·배경·테마 아이콘(단색 — 표식 밝은 선만 흰색)·알림 아이콘(24dp 고리+점)·스플래시(짧은 변 30%), iOS AppIcon(1024)과 2732 스플래시 3장을 만든다. `--master <1024px 원본.png>`를 주면 마스터부터 다시 굽는다. 이미 설치된 앱과 스토어에는 다음 빌드·제출 때부터 반영된다.
- **OG 카드(2026-12-24)**: `scripts/generate-og-card.mjs`(`npm run og:card`, Playwright)가 `scripts/brand/og-card.html` + 배경 `scripts/brand/og-bg.png` + 저장소 글꼴(Inter·Noto Sans KR·JetBrains Mono)로 `public/brand/og-1200x630.png`(1200×630)를 캡처한다. 좌상단에 원형 엠블럼, 왼쪽에 `CrossCheckGlobe` 타이틀·부제·확인/유력/단독 보도/자료 없음 칩·태그라인, 오른쪽에 지구본. 캐시를 깨려고 `layout.tsx`의 OG/Twitter 이미지·아이콘과 `manifest.ts` 아이콘, `/api/og/*` 폴백 리다이렉트에 `?v=2`를 붙인다 — 브랜드 자산을 다시 구우면 이 버전을 올린다.
- **한계**: 로딩 화면은 실제 앱이 아니라 같은 마크업을 따로 그려 크롬 헤드리스로 한 장 찍어 봤다(1280×720, 한글 글꼴은 달랐다). 숫자(엠블럼 크기 15rem 상한, 퍼센트 6rem, 번짐 7%)는 시작값이고 폰 화면은 못 봤다.

## 하단부는 한 톤이고, 거기서 연 창은 목록으로 돌아간다 (2026-12-25, 필성 지시)

하단 뉴스창(`IntelNewsSheet`, `#intel-news-sheet`)과 접힌 하단 독(`#bottom-intel-compact`), 하단 뉴스창에서 여는 뉴스 인사이트 창을 한 톤으로 맞췄다. 바탕은 먹색 `#03070f` 한 장, 글자는 흰색 100/80/55/40, 강조는 앰버 한 점(고른 탭 밑줄·인사이트 단추·포커스)이다. 확인(에메랄드)·속보(로즈)처럼 뜻이 있는 색은 바탕 없이 글자와 얇은 테두리로만 남긴다.
- **새 코드**: `src/components/bottomNewsSheetUi.ts`의 `sheetTabClass`·`sheetChipClass`·`SHEET_ACTION`·`SHEET_ACTION_PRIMARY`·`SHEET_BACK`·`sheetTagClass`를 쓴다. 탭마다 색을 따로 주지 않는다.
- **하위 칸 스킨**: 텔레그램·GDELT·기업·영상·인물 칸은 파일마다 하늘·보라·남색을 써 왔다. `src/styles/bottomNewsSurface.css`가 두 영역 안에서만 그 토큰을 한 톤으로 다시 읽는다(`#id [class~="…"]` + `!important`). 지형(밝은) 지도에서 globals.css가 `bg-sky-950/40` 같은 유틸을 흰 판으로 바꾸던 것도 여기서 막는다. 하위 칸 파일을 고칠 때는 스킨에 기대지 말고 위 클래스로 옮긴다.
- **인사이트 창**: `aside`에 `data-tone-lock="dark"`를 달아 지형 지도에서도 먹색이다. 근거 창(`FlashEvidence`)은 양피지 색을 직접 적은 컴포넌트라 `.news-evidence-dark` 안에서 어둡게 읽는다. 속보 데스크(양피지 위)에서는 그대로다.
- **목록으로 돌아가기**: 하단 뉴스창에서 연 인사이트는 `fromBottomFeed`를 들고 연다. 목록 시트는 접지 않고 인사이트 창이 그 위(z 700)에 겹쳐 뜬다. 창에는 「← 목록」이 붙고, 닫기·바깥 누르기도 목록을 다시 편다. 사건 파일은 원래 `bottomFeedDossierOriginRef`로 돌아가고, 넓은 화면의 「지도에서 보기」 뒤에도 그 출처를 지우지 않는다.
- **뺀 것**: 기사 줄의 반응 단추(놀랐어요·흥미로워요·더 보고 싶어요, `ArticleReactions`)와 텔레그램 영상 탭, 동영상 탭 안의 텔레그램 영상 미리보기(`TelegramVideoPreviews`). 반응 API(`/api/news-reactions`)·텔레그램 영상 API(`/api/telegram-videos`)와 DB 표는 그대로 두었다.
- 한계: 이 환경에 브라우저가 없어 화면을 직접 찍어 보지 못했다. 테스트는 `src/components/bottomNewsSheetUnify.test.ts`다.

## 떠 있는 창은 비치지 않는다 (2026-12-25, 필성 지시)

「호버링해서 설명하는 창들이나 반투명해서 아무것도 안 보이는 요소들 전부 싹 수정」. 원인 대부분은 디자인이 아니라 Tailwind였다. Tailwind 3.4는 색 투명도 꼬리를 눈금(0~100, 5 단위) 안에서만 만든다. `bg-[#0a1830]/96`, `bg-black/92`, `bg-cv-layer/97`처럼 눈금 밖 값을 쓰면 CSS가 아예 생기지 않아 바탕이 통째로 빠진다. 공용 설명 창(`HoverHint`)과 레이어 설명 카드, 레이어 칸 경고 툴팁, 토스트·드롭다운·지도 칩 등 약 120곳이 이렇게 투명했다.
- **눈금 밖 투명도 금지**: `/88`·`/92`·`/96` 같은 값을 쓰지 않는다. 어두운 바탕에서 72 이상이던 값은 불투명으로, 옅은 색조(`/12`·`/14`)는 가까운 눈금으로 고쳤다. 글자·테두리의 `/7`·`/4`는 `/70`·`/40`을 잘못 친 것으로 보고 열 배로 고쳤다. 눈금 밖 값이 꼭 필요하면 `bg-black/[0.97]`처럼 대괄호로 쓴다.
- **어두운 바탕 80 이상은 불투명**: 떠 있는 면의 어두운 바탕 `/80`~`/95`(검정·slate-9xx·*-950·cv 바탕·어두운 hex)는 투명도를 뺐다. `inset-0` 막(모달 뒤 어둡게 하는 막)과 장식용 `blur-` 원, 랜딩(`LanguageGateOverlay`, `landing/`)은 손대지 않았다. 지도 위 칩 중 55%였던 `WorldTensionChip`·`SanctionsEvasionChip`과 범례 다시 열기 단추도 불투명으로 바꿨다. 불투명해진 면의 `backdrop-blur`는 뺐다.
- **설명 창은 먹색 한 장**: `src/components/tooltipSurface.ts`의 `TIP_SURFACE`(바탕 `#03070f`, 테두리 흰색 15%), 글자 `TIP_TITLE`·`TIP_BODY`·`TIP_META`(흰색 100/80/55)를 `HoverHint`·`CursorHoverCard`·`LayerInfoHoverPanel`·`LayerCategoryPanel` 경고 툴팁이 쓴다. 하단 뉴스창의 40 단계는 먹색 위 대비가 3.7:1이라 설명 창 글자에는 쓰지 않는다. 지도 HTML 이름표(선박 이동·해군·지상 활동·사상자 메모·방사선 칩·전략 편성 이름)의 `rgba(…,0.82~0.88)` 바탕도 `#03070f`로 바꿨다. 아이콘 바탕은 그대로다.
- **Tailwind가 읽는 폴더**: `tailwind.config.ts`의 `content`에 `src/lib`·`src/data`·`src/hooks`·`src/contexts`를 더했다. 클래스 문자열을 상수로 든 `econInsightBriefs` 패널 바탕과 `lampThumbnail` 그라데이션이 CSS에 안 생기고 있었다.
- **지형(밝은) 지도**: `globals.css`가 흰 판으로 바꾸던 `.bg-[#071018]/92`·`/94`·`.bg-[#0f1d35]/88` 선택자는 클래스가 사라져 지웠다. 그 면들은 이제 지형 지도에서도 어두운 불투명이다(흰 판 위에 밝은 글자가 묻히던 문제도 같이 없어진다).
- `src/components/opaqueSurfaces.test.ts`가 src 전체의 눈금 밖 투명도, 설명 창 공용 바탕, 지도 이름표 rgba, 지도 칩의 어두운 바탕 투명도가 돌아오는 것을 잡는다.
- 한계: 이 환경에는 WebGL이 없어 지구본 위 실제 화면을 찍어 보지 못했다. 컴파일한 CSS에 바뀐 클래스가 다 생기는지만 확인했다. 모바일도 클래스 단위로만 같이 고쳤고 화면은 못 봤다.

## AI 출력 무근거 차단 가드 (2026-12-19)

모델에 건넨 자료에 없는 URL·출처·수치·단정 표현이 AI 요약·보고서 출력에 섞이지 않게, 출력 직전에 코드로 다시 검사한다. 코드는 `src/lib/aiGroundingGuard.ts`이고 테스트는 `aiGroundingGuard.test.ts`다.

- **지어낸 URL**: sourceText와 `allowedUrls`에 없는 주소를 지운다. 주소만 남은 문장은 문장째 뺀다. 같은 호스트라도 경로가 다르면 막고, 경로 없는 루트 주소만 같은 호스트를 허용한다.
- **지어낸 출처**: Reuters·Bloomberg·CSIS·IMF처럼 널리 인용되는 매체·기관 이름이 근거에 없는데 나오면 "공개 자료"로 바꾼다. 목록은 `SOURCE_GROUPS`다.
- **지어낸 수치**: sourceText에 없는 숫자·퍼센트·날짜·시각을 단 문장은 문장째 뺀다. 숫자는 sourceText 값과 그 값에서 바로 더하고 빼고 평균 낸 값, 반올림 값까지만 허용한다. 비율 계산은 넣지 않았다. 실험에서 34/(34+12.4)*100의 반올림 값 73이 지어낸 73%를 통과시켰다.
- **미검증 단정**: "확인되었다"·"입증되었다"·"밝혀졌다"·"때문이다"·"원인이다"는 "보도되었지만 아직 확인되지 않았다"·"때문으로 추정된다" 같은 표현으로 바꾼다. "틀림없다"·"명백하다"·"긴장이 고조되고 있다"처럼 바꾸면 문법이 깨지는 표현은 문장을 뺀다. "확실히"·"명백히"는 "잠정적으로", "clearly"·"obviously"는 "apparently"로 바꾼다. 세부 규칙은 `KO_CLAIM_RULES`·`EN_CLAIM_RULES`다.
- **인용 번호·목록 번호·서수**("1)", "3차", "[4]", "3가지")는 수치로 보지 않는다. 문장 분리는 줄바꿈과 문장부호 기준이다.

이 가드를 거치는 곳: `/api/claude/why-matters`, `/api/claude/news-insight`(insight), `/api/claude/user-analyze`, `/api/deep-report/brief`(문장·신호·한계), `/api/official-docs/brief`(세 칸), `/api/issues/summary`(문장), `/api/dossier-claims`(쟁점표 글), 등불 원고 풀이(`lampNarrative.ts`), 공습경보 브리핑(`airRaidNarrative.ts`). 새 AI 글 생성 경로를 만들면 `sanitizeGroundedText(text, { sourceText, lang })`를 출력 직전에 붙이고, sourceText에는 모델에 건넨 자료를 그대로 넣는다.

한계
- 수치 검사는 근거 값과 더하기·빼기·평균·반올림까지만 허용한다. 비율·퍼센트 계산을 허용하면 지어낸 퍼센트가 통과하고, 막으면 정상 계산도 걸려서 넣지 않았다.
- 출처 검사는 `SOURCE_GROUPS` 목록에 있는 이름만 잡는다. 목록 밖 기관을 지어내면 이 가드가 아니라 번호 근거 규칙이 잡는다.
- 이 가드는 문장 표면을 본다. 문장이 근거 자료와 의미상 맞는지까지 대조하지는 않는다.

## 아카이브 심층보고서 근거 검증 가드 (2026-12-20)

제목만 있는 자료를 바탕으로 AI가 사건·인과·수치를 추측해 쓰지 않도록, 요약과 심층 보고서의 입력 근거를 먼저 거른다. 판별은 `src/lib/evidenceGrounding.ts`의 공용 기준을 쓰고 테스트는 `evidenceGrounding.test.ts`다.

- **제목만 있는 자료 배제**: 인용문(`quote`)이나 발행처·피드 요약(`summary`)이 20자 미만이거나, 제목을 그대로 되풀이하거나 제목 낱말만 모은 수준이면 발췌로 보지 않는다. 보도·공식 문서·연구기관 글은 `https?://` 원문 주소도 있어야 한다. 시장 가격·실물 지표는 서버가 직접 잰 값이라 수치 설명이 있고 제목에 숫자가 있으면 URL이 없어도 근거로 본다.
- **장기 사안 요약**: `summarySources()`가 이 기준을 통과한 자료만 넘긴다. 통과한 자료가 `MIN_SUMMARY_SOURCES`(3) 미만이면 `/api/issues/summary`는 LLM을 부르지 않고 `{ ok: false, reason: "insufficient-verified-evidence" }`를 돌려준다.
- **심층 보고서**: `webBriefSourcesOf()`가 같은 기준으로 거르고, 통과한 근거가 `MIN_BRIEF_SOURCES`(3) 미만이면 `/api/deep-report/brief`는 캐시·LLM을 거치지 않고 `{ ok: false, reason: "insufficient-verified-evidence", brief: null, sources }`를 돌려준다. 화면(`useWebBrief`, `DeepReportSidebar`, `MobileBriefBody`, `MobileDeepReportView`, `MobileIssueDossier`)은 폴백 서사를 세우지 않고 "검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다"를 보여 주며 검증된 원문 목록만 싣는다.
- **프롬프트**: `buildIssueSummarySystem`·`buildWebBriefSystem`은 발췌문에 직접 적힌 사실만 쓰고 제목에서 경위·원인·수치·행위자를 추측해 확장하지 않도록 이른다. 근거 번호 검증과 `sanitizeGroundedText` 후처리는 그대로 거친다.
- **캐시 무효화**: `SUMMARY_BASIS_VERSION`·`WEB_BRIEF_KEY_VERSION`을 `v2`로 올렸다. 이전 키로 만든 `issue_summaries`·`llm_result_cache`의 제목 기반 캐시는 읽지 않거나 재사용되지 않는다.
- **한계**: 기준은 발췌문의 표면과 길이를 본다. 발췌가 실제 본문과 맞는지까지는 대조하지 않는다. 20자·3건 선은 시작값이다. 검증 근거가 3건 미만인 사안은 심층 보고서 대신 원문 목록만 보인다.

## 편집 데스크 — 나가기 직전 한 관문 (2026-12-23)

뉴스 스트림은 화면으로 나가기 직전에 `runNewsDesk`(`src/lib/news/newsDesk.ts`)를 거친다. 빌드 뒤 번역 단계(`translateNews.ts`의 `sanitizeNewsPayload`)와 `/api/news-stream` 응답 직전(메모리·D1 사본) 두 곳에서 돈다. 2026-12-23 1~7차 점검에서 찾은 오류는 빌드 거름망 하나가 빠뜨렸거나, 거름망을 고쳐도 캐시·D1 사본에 남아 그대로 나간 것이었다.

- **검사 여섯 가지**: 주제(찌라시·단독 Tier3·국내 소식·스포츠·시세 등 기존 거름망), 중복(같은 줄 안 같은 id, 같은 사건 접기), 출처(출처 칸·판정 근거의 report·analysis 같은 일반 낱말을 지우고 확인 매체 수를 다시 센다), 번역(`fixKoreanTranslation`을 캐시 번역에도 다시 적용), 속보 칸(통계·경제면·팟캐스트·묶음·기획 해설은 대표·속보 칸에서만 뺀다), 좌표(제목이 가리키는 나라 밖 핀은 뗀다).
- **같은 사건 접기**: 목록에서 제목 낱말이 3개 이상·절반 이상 겹치고 6시간 안이면 한 줄로 접는다(판정 묶음 기준보다 넓다). 묶음의 어느 기사와 겹쳐도 붙고, 두 묶음을 잇는 기사가 오면 합친다. 남는 줄은 가장 최신 기사이고, 접힌 매체 이름은 `alsoBy`, 접힌 기사는 `payload.folded`에 둔다. 화면의 교차확인 풀(`GlobeDashboard`의 `deskNewsPool`)은 `folded`도 센다. 셰이크 하시나 귀국 시도 기사 6건이 한 줄이 된다.
- **기록**: 뺀·고친 수를 이유별로 `payload.desk`에 남긴다(`off-topic`·`duplicate`·`same-event`·`bad-source`·`translation-fixed`·`not-breaking`·`bad-pin`). 거른 게 없으면 같은 객체를 돌려주고, 두 번 돌려도 결과가 같다.
- **회귀 사례**: `newsDesk.test.ts`에 실서버에 나갔던 제목을 그대로 박았다(금 시세, 인도 식품 검사, 영국 차량 절도, 크리켓, 서울 금융기관 이전, 중국 터널 굴착기, Fox 「report」, 「앞서 나가고 있습니다」, 「박세리의 공습」, 하시나 6건, 우크린폼 경제면 속보, 이라크 공습 테헤란 핀). 새 오류를 찾으면 거름망을 고치고 이 파일에 사례를 더한다.
- 같은 날 거름망에 건설 장비(터널 굴착기·TBM·굴착기) 제품 꼴과 「Pak」(파키스탄 줄임말)이 「박세리」로 옮겨지는 오역 교정을 더했다. 공공기관·한국은행 서울 밖 이전은 새 갈래 `relocation`으로 작전 표지보다 먼저 본다(「protest」·「all-out war」가 비유로 붙어 작전 기사로 읽혔다). 안보 목록에서만 빼고 경제 피드에는 남긴다. RFA 카테고리 「주간프로」 글은 `lifestyle`로 뺀다. 이전 기사는 경제 피드에 남아도 데스크가 속보 칸에서 뺀다(`isRelocationNews`). FT 「Bank of Korea staff vow ‘all-out war’…」가 「war」 비유로 트레이더 판 속보 A가 됐다. 「BOK」 줄임말도 이전 기사로 본다. 9차 점검 뒤: 나라 살림 기사(예산·국채·세수, 「Japan unveils record 151.7 trillion yen budget」)는 `market` 갈래로 안보 피드에서 뺀다(국방 예산은 남는다). 날짜가 붙은 하루치 모음·실시간 묶음 글(Kyiv Post 「Ukraine News Today: Breaking Updates & Live Coverage - December 23, 2026」)은 데스크가 목록·속보 칸에서 뺀다(`isDailyDigest`). 「같이 보도한 곳」은 발행처 칸이 제목 조각이면 피드 이름을 쓰고, `looksLikeOutletName`은 네 낱말 넘는 히브리·아랍 문자 꼬리를 매체 이름으로 보지 않는다(Walla 「כעת מתקיימת פגישת…」). 번역 교정에 BOK→한국은행, 「머리를 깎는 항의」→「삭발 시위」를 더했다. 10차 점검 뒤: 천문 볼거리(「Cold Moon to light up UAE's skies」)는 생활 갈래, 전력망 건설·민간 투자 유치 정책(「CN NEA Deploys New-Type Power Grid Construction」)은 공격·정전 낱말이 없으면 작전 표지 검사보다 먼저 `market` 갈래로 안보 피드에서 뺀다(「Deploys」가 작전 표지에 걸려 남았다). RSS 제목 끝 섹션 꼬리(「 | World News」)는 `SECTION_TAIL_RE`로 뗀다. 11차 점검 뒤 필성 님 기준(「국가가 주도한 건설 중에 지정학과 맞닿아 있는 것」은 남기고 연관 없는 잡기사는 뺀다): `strategicConstruction.ts`의 `isStrategicConstruction`이 시설(다리·터널·항만·활주로·레이더·인공섬·해저케이블·송유관·국경 도로)·공사(짓다·잇다·개통·매립)·장소(금문도·남중국해·실질통제선·크림·호르무즈 같은 분쟁 지점 또는 「China border」 같은 상대국 국경)가 같이 걸릴 때 국내 잡음 갈래보다 먼저 남긴다. 팟캐스트 회차(주소 `/podcasts/`)는 데스크가 목록에서도 뺀다. 경제 판은 임시·정기 주주총회 공지(GMS·EGM·AGM)와 음악 글(캐럴·합창·오케스트라)을 소프트 잡음으로 빼고, 해운 장르는 「Baltic」만으로는 통과시키지 않는다(Baltic Dry·Index·Sea 등이 붙어야 한다). 공공기관 이전에 「public agency」도 넣었다. 넣음/뺌 정답지는 `newsAnswerKey.test.ts`에 실서버 제목으로 둔다. 12차 점검 뒤: 분쟁 지점과 상관없는 민간 기반시설 계획·공사(「India to Sri Lanka by road? Inside the 30-km sea bridge plan」)는 `isNonStrategicCivilConstruction`으로 안보 판에서 뺀다(군사 낱말·레이더·기지는 남긴다). 「올해의 ○○」 선포(UAE 「Year of Resilience」)는 생활 갈래로 뺀다. 경제 판은 성인 앱 투자(nudify·sex chatbot)와 푸드뱅크 글을 소프트 잡음으로 뺀다. 번역 교정: 연합뉴스 영문판 제목 머리 「Lee」(다른 이씨 이름 제외)는 「이 대통령」으로 옮긴다. 13차 점검 뒤: 러시아 중앙은행 피드는 트레이더 판(`topic: "economy"`)이고 인허가 목록·레포 담보 통계 페이지는 양쪽 판에서 뺀다(기준금리 같은 결정은 남긴다). 안보 판은 민간 기업 투자 유치(정부·국부펀드·국책기관 투자는 `isStrategicInvestmentNews`로 남긴다), 문화재 반환, 히브리어 지역 폭행 체포(테러 낱말이 있으면 남긴다)를 뺀다. 일·중 합작 전기차처럼 나라 간 산업 경쟁 기사는 필성 님 판단으로 안보 판에 둔다. 트레이더 판은 채권자 회의·주총·지역 창고 임대 거래·클라우드 업체 고객 보도자료(`ECONOMY_CORPORATE_ROUTINE_RE`)와 돈 낱말 없는 수사·사법 기사(`isNonEconomicHardNews`)를 뺀다. 다만 8개 섹터의 대형·초대형 기업과 빅테크(`MAJOR_COMPANIES`, `economyGenres.ts`) 이름이 붙은 기사는 회사 공고 규칙으로 거르지 않고, 그 이름만으로도 해당 섹터에 잡힌다(필성 님 2026-12-23: 「그 기준에껀 빼지마셈. 그 기준 기업들 대형 및 초대형, 빅테크 같은 곳들 넣어줘」). 명단에 넣는 이름은 전쟁 기사에 흔한 낱말(Frontline 같은)과 겹치지 않게 고른다. **판 넘기기(`boardHandoff.ts`, 필성 님 2026-12-23: 「잡기사는 트레이더랑 안보 카테고리에 맞게 조율하고 아예 안맞는건 버린다」):** 기본(안보) 빌드가 시세·기업·제품·데이터센터·공공기관 이전·소비 갈래로 뺀 글 가운데 트레이더 판 섹터에 맞는 것(섹터 낱말, 시장 낱말 또는 대형 기업 이름)은 경제 기사로 바꿔 `payload.handoff.economy`에 최대 30건 싣는다. 트레이더 판 빌드는 같은 언어 기본 판 사본(메모리, 없으면 D1)에서 받아 하루 안의 새 글만 섞는다. 어느 섹터에도 안 맞는 글(문화재 반환, 지역 폭행, 「올해의 해」)은 버린다. `handoff`는 사본에만 있고 응답에서는 뺀다. 넓은 `ECON_RELEVANCE`는 나라 이름만으로 맞아 섹터 판정에 쓰지 않는다. 경제 피드의 신제품 글은 섹터에 맞거나 대형 기업이면 남긴다. 넘기기 정답지는 `boardHandoff.test.ts`. 거꾸로 트레이더 판 빌드는 시장 와이어로 들어왔지만 돈·섹터 낱말과 대형 기업 이름이 없고 국제 정치·안보를 다룬 글(CNBC 「…global order… 2027's electoral supercycle」)을 `handoff.defense`로 떼어 내고, 기본 판 빌드가 트레이더 판 사본에서 받아 섞는다. 러시아 중앙은행 피드는 `SHARED_ECONOMY`에 있다(안보 목록에 있으면 기본 판이 받아 실었다). **14차 점검(필성 님 「그것도 빼」):** 홍보성 보도자료(대사관·대학 제휴, 행사 발표, 「growing alongside」류 유료 기사, 클라우드 고객 사례), 낚시성 소형주 기사, 회사 소개 페이지, 중국 밖 지역 부동산 개발사 파산은 대형 기업 이름이 붙어도 트레이더 판에서 뺀다(`ECONOMY_PROMO_RE`). 대형사 실적·투자 기사는 남는다. 안보 판은 히브리어 지역 사건(유치원 학대·재산세 사기·병원 신축, 테러·교전 낱말이 있으면 남김)과 버스 기사 폭행, 크리켓 시리즈 기사를 뺀다. 일·중 합작 전기차 같은 신모델 기사는 트레이더 판 전기차 섹터로 넘긴다. **번역(무료 공급자 그대로):** 번역기에 넣기 전 용어집(`MT_GLOSSARY`)으로 「surprise build」·「: Ministry」·「decapitated」를 풀고, 캐시된 번역은 사후 교정으로 고친다. 편집 데스크는 같은 글이 속보 칸에는 한국어, 목록에는 원문으로 나오지 않게 한국어 판에서 다른 칸의 번역을 옮겨 쓴다(번역기를 다시 부르지 않음). 번역 교정: 「N Days of …」가 「N년」으로 옮겨지면 「N일째」로 고친다. **15차 점검:** 원조·IMF·군 예산과 상관없는 지역 공금 유용 사건(「…CNMI case over alleged misuse of US funds」)과 포상·훈장 수여 기사(「…민간통일운동 유공 정부포상」, 군 낱말이 있으면 남김)는 안보 판에서 뺀다. 러시아 중앙은행 「Инсайдерская информация」 안내 페이지는 양쪽 판에서 뺀다. 용어집이 「: Ministry」를 「the ministry said」로 바꾸자 번역기가 「국방부가 밝혔습니다」처럼 부처를 지어내서, 원문이 「: Ministry」로 끝나면 특정 부처 이름을 「당국」으로 고친다. **15차 점검 2부:** (1) 한국어 판 빌드는 번역 전에 앞 사본(같은 키 + 다른 판, 메모리 없으면 D1)의 번역을 주소·제목이 같은 글에 이어 쓴다(`translationCarry.ts`). 유료 공급자 하루 상한이나 무료 공급자 실패로 앞 사본에 있던 번역이 사라지던 문제다. (2) 구글 뉴스 묶음 피드의 「제목 + 매체 이름」 요약은 정보가 없어 RSS 파서와 편집 데스크가 버린다(`titleEcho.ts`, 번역하면 「잡다한 바보」(The Motley Fool) 같은 매체 이름 번역이 붙었다). 번역 글자 수도 아낀다. (3) 뜻이 뒤집힌 번역(원문의 부정·배제가 번역에 없거나 오르내림이 거꾸로)은 `isMeaningFlip`으로 잡아 데스크가 원문 제목을 두고, 공용 캐시에서도 다시 쓰지 않는다. 번역기에 넣기 전 「Risks Return」→「resurface」, 「rules out」→「excludes」, 「plays down」→「downplays」, 「retreats from」→「falls back from」으로 푼다. 정답지는 `translationMeaningFlip.test.ts`. (4) 지역 농산물 시세(감자값), 시장 낱말 없는 감염병 종식 소식, 「Here's Where I Think」·「A Strong Buy」류 투자 권유 글은 트레이더 판에서 뺀다. (5) 은행 지점·인가 기사(「Citi receives approval to open … branch in Saudi Arabia」)는 안보 판에서 빼 트레이더 판으로 넘기고, 지수에 영향 없는 대형사 소식(대형 기업 이름은 있지만 주가·실적·거래 규모 같은 시장 낱말이 제목에 없음)은 트레이더 판 목록 아래쪽에 둔다(`sinkLowImpactCorporate`, 필성 님 2026-12-23 「ㅇㅇ그러자」). **17차 점검:** 뜻 검사(`isMeaningFlip`)에 두 가지를 더했다. 규제·통제·금지를 말하는 원문(허락하는 말 없음)이 「허용·승인·완화」로 옮겨지면 뒤집힌 것으로 보고(일본 해외 클라우드 수출 통제 편입이 「허용」으로), 70자 이하 번역에 같은 6자 한글 구절이 되풀이되면 망가진 것으로 본다(「석유 공급 급증으로 석유 공급 급증」). 부정 낱말에 「제외」를 넣었다(「rules out」→「excludes」→「제외」). 용어집: 「holds surge/gains」→「keeps its …」, 「pick-up in」→「rise in」, 「jolt」→「shake」, 「cut power to」·「power outage」→electricity, 「bring … under export controls」→「subject … to export controls」. 사후 교정: 배·해협 기사의 「지뢰」→「기뢰」, 끊긴 전기의 「권력」→「전력」, 「MP 재료」→「MP머티리얼즈」, 「No Heat, No Hot Water and Rodents」의 「설치류도 없다」→「설치류까지 나왔다」. 잡기사: 히브리어 총격 용의자 체포(사상자·테러 낱말 없음)와 출판사 책 판매 중단 기사는 안보 판에서 빼고, 「Here's How One Strategist Is Playing …」류 종목 홍보는 트레이더 판에서 뺀다. **18차 점검(B+ 마지막 라운드):** 앞 사본 번역 이어 쓰기(`translationCarry.ts`)는 뜻이 뒤집힌 번역을 넘기지 않는다(「석유 공급 급증」이 사본에서 사본으로 넘어갔다). 공용 번역 길목(`translateWithGuard`)은 새로 번역해도 뜻이 뒤집히면 `null`을 돌려 화면 재번역도 원문을 둔다. 데스크가 뒤집힌 제목을 버린 글은 `translationHeld`를 달고, 한국어 판은 원문 제목 끝에 「(번역 보류)」를 붙이며 다시 번역하지 않는다(`withTranslationHeldMark`). 뜻 검사: 「Russia-annexed Crimea」가 「합병했다」로, 공급을 위협하는 원문이 「공급 급증」으로, 법안 bill이 「비용·청구서」로 남으면 뒤집힌 것으로 본다. 용어집: 「X-annexed Y」→「Y (annexed by X)」, 「chip/export… bill」→「legislation」, 「Gas Drops」→「falls」, 「year on from」→「one year after」, 「clears $…」→「approves」. 사후 교정: 법안 「비용」→「법안」, 시세 「투하」→「하락」, 「청산」→「승인」, 공중급유기 「유조선」→「공중급유기」, 「heavy price」의 「비싼 가격」→「큰 대가」, 「mutual settlements」의 「상호 합의」→「상호 결제」. 잡기사: 히브리어 아동 추행 체포와 「Meaning of 'aazm'」 같은 낱말 풀이, 1990년 전 사건 사과(「Brazil … sorry … 1964 coup」)는 안보 판에서 뺀다(낱말 풀이·옛 사과는 요약의 전쟁 낱말보다 먼저 본다). 트레이더 판은 여행 호텔 목록, 주류 회사 전망(관세·제재가 걸리면 남김), 반려동물 진료비, 동네 기름값 조사, 「Prediction: A $10,000 Investment…」·「Buy Intel at $57」·「Doing Something for Only the 7th Time」류 낚시 글을 뺀다. 공식 문서 원문은 글자·숫자 없는 기호 줄(DVIDS 「✗」)을 버린다. 무료 번역의 뒤집힘은 낱말마다 새로 나와 규칙으로 다 막을 수 없다 — 이 라운드 뒤에도 같은 종류만 남으면 무료 번역의 한계로 본다. **19차 점검:** 번역 길목이 뒤집힌 번역을 막자 데스크까지 뒤집힌 제목이 가지 않아 「(번역 보류)」가 한 번도 붙지 않았다. 길목이 막은 원문을 기억하고(`isTranslationHeldForFlip`, 최대 2000건) 뉴스 번역(`translateNews.ts`)이 그 제목에 `translationHeld`를 단다. RSS 요약은 220자 안의 마지막 문장 끝(100자 넘게 남을 때)이나 낱말 경계에서 자른다(`truncateSummary`). 용어집: 「analyst calls」(머리말)→「analyst forecasts」, 「ahead of」→「in the run-up to」. 「ahead of」가 「…보다」로, 「analyst calls」가 「전화」로 남은 캐시는 다시 번역한다. 사후 교정: 「루오니아 평가하기」→「RUONIA 금리」, 「MIACR 단체 요금」→「MIACR 금리」, 「색인 및 긴급 버전」→「지수 및 기간물」, 「in absentia」→「궐석으로」. 잡기사(안보 판): 동물 구조·화석은 군사 낱말 검사보다 먼저 생활 갈래, 히브리어 교통사고·의심 차량(폭발물·총격 낱말 없음)은 사고 갈래, 기업 수상(「Company of the Year」·ESG 상)은 생활 갈래, 회사 실적(영업이익·순이익·분기 실적)은 시장 갈래로 판 넘기기에 맡긴다. 「다산전선」 같은 케이블 회사 이름의 「전선」은 검사 전에 「케이블」로 바꿔 읽는다. 잡기사(트레이더 판): 시장·거래 낱말 없는 제약 신약 기사, 축구 구단, 「Birkin bag」 인터뷰, 기업 수상, 「stocks to buy」·「passive income」류 낚시 글. 관용구 오역(left open, taking care of)은 무료 번역 한계로 둔다. **20차 점검:** 히브리어 교통사고는 부상 낱말(נפצע)이 있어도 테러 핵심 낱말이 없으면 사고 갈래로 뺀다(「בתאונה」 꼴 포함). 새해 불꽃놀이 안내와 감염병 해설(「What is MERS」)은 군사 낱말 검사보다 먼저 뺀다. 트레이더 판은 담배 회사(관세·제재가 걸리면 남김), 주택 에너지 환급, 「50 CEOs」류 목록 글, 순자산, 공사현장 안전, 「Bad News For … Investors」 낚시 제목, WSJ 「Market Talk」 묶음을 뺀다. 판 넘기기는 대형 기업이 아닌 회사의 실적 기사를 넘기지 않는다(`COMPANY_EARNINGS_RE`, `boardHandoff.ts`). 용어집: 「chip stocks」→「chip shares」, 「inflation print」→「reading」, 「corporate raider」→「activist investor」, 「first three quarters」→「first nine months」. 사후 교정: 「칩 재고」→「칩주」, 「인쇄」→「발표치」, 「기업 침입자」→「기업 사냥꾼」, 부스터 「포획」→「회수」, 「1분기」→「1~3분기」, 러시아어 「заочно」도 「궐석」으로. 「left open」이 「공개했다」로 옮겨지면 뒤집힌 것으로 본다. 앞 사본 번역 이어 쓰기는 뒤집힌 번역뿐 아니라 알려진 오역(`isKnownMistranslation`, 제목·본문 모두)도 넘기지 않는다. **21차 점검:** 히브리어 「מחבלת ראש」(머리 부상)·「חבלת ראש」가 테러·폭발물 낱말(「מחבל」·「חבלה」)로 읽혀 교통사고가 남았다 — 뒤에 「ראש」가 오면 그 낱말로 보지 않는다. 「מפגיעת רכב」(차에 치임), 공사장 크레인 붕괴·추락(「קריסת מנוף」·「באתר בנייה」·「תאונת עבודה」)도 사고 갈래. 「How one MERS patient」·「Camel COVID」는 감염병 해설로 뺀다. 트레이더 판은 「50 C.E.O.s」처럼 점 찍힌 꼴, 실적 일정 안내(「Results: Date, Time」·「Dividend News」), 대형 기업도 8개 섹터 낱말도 없는 회사 실적(다산전선 영업이익)을 뺀다(삼성·엔비디아 실적은 남는다). 뜻 검사: 「cashing in」(이득)이 「돈을 쓰다」로, 「hold up」(버팀)이 「정체·지연」으로 옮겨지면 뒤집힌 것으로 보고, 용어집에서 「cash in on」→「profiting from」, 「exports hold up」→「exports remain resilient」로 푼다. 사후 교정: 사람 이름 「Odd Rune」의 「홀수 룬」→「오드 루네」(조사 맞춤), 「ahead of」 원문의 「…보다 앞서」→「… 앞두고」. 정답지는 `audit21Filters.test.ts`. **22차 점검:** 「Oil Returns Gains」(오른 폭 반납)가 「석유 수익이 상승」으로 옮겨져 본문(「하락」)과 거꾸로였다 — 용어집에서 「returns/gives back/pares … gains」→「erases … gains」로 풀고, 번역에 「수익·상승분 상승」이 남고 반납·하락 낱말이 없으면 뒤집힌 것으로 본다. 용어집의 「ahead of」→「in the run-up to」가 「준비 기간에」·「준비하는 동안」으로 옮겨져 「before」로 바꿨고, 그렇게 남은 번역은 「앞두고」로 고치며 캐시에서는 다시 번역한다. 같은 사건 묶기(`clusterKey.ts`)는 금액 꼴을 맞추고(「$70bn」·「$70B」→「70b」) invested·investment를 같은 낱말로 보며, 같은 금액과 낱말 둘 이상을 같이 쓰면 한 사건으로 묶는다. 트레이더 판은 「… analysis for swing traders (video)」, 「Forget Nvidia. This Stock Could…」, 8개 섹터·주요 대형사 밖 회사 목표주가(디즈니)를 뺀다. 안보 판은 통치자·인사의 가벼운 수술 소식(health)과 해킹·제재 낱말 없는 보안 업체 인수(market)를 뺀다. 정답지는 `audit22Filters.test.ts`. **23차 점검(두 판 B+ 수준, 뒤집힘 없음):** 용어집: 「chip stocks」→「chip equities」(「shares」가 「공유」로 옮겨졌다), 「Hit X Stocks Harder」→「hurt … more」, 제목 「X reportedly …」→「Reports say X …」(「보도에 따르면」이 빠져 사실처럼 읽혔다). 사후 교정: 무기·사업의 「indigenous」 「원주민」→「국산」, 국채 수익률의 「재무부」→「미 국채」(장관 기사는 그대로), 주식 「공유」→「주」. 「reportedly」가 빠지거나 「chip stocks」가 「공유」인 캐시는 다시 번역한다. 트레이더 판은 예금 상품 소개(「Earn 4% with this CD」), 「3 … Stocks for 2027」 종목 목록, 러시아 중앙은행 기념주화 판매처 페이지를 뺀다. 안보 판은 히브리어 광견병(자칼) 소식, 음반·합창 기사, 해군·해경 지역 구조, 군사 낱말 없는 데이터센터 기사(「nuclear-powered」·「tariffs」 때문에 남았다)를 작전 표지 검사보다 먼저 뺀다. 정답지는 `audit23Filters.test.ts`. **24차 점검(새 주소, B):** 무료 번역 뒤집힘이 새로 나왔다 — 재산을 날린(「Torches $86 Billion of … Fortune」) 기사가 「…에 달했다」로, 「Slip on Supply Gains」가 「공급 감소」로, 「Is Short the Equivalent of」가 「맞먹는」으로. 용어집에서 「torches $X of」→「wipes out $X from」, 「slip on supply gains」→「fall as supply rises」, 「is short the equivalent of」→「lacks capacity equal to」로 풀고, 같은 모양이 남으면 뒤집힘으로 본다. 금융 맥락 「stock(s)」가 「재고」로 옮겨지는 건 회사·업종 이름이나 시장 낱말이 붙고 원유·가스·곡물 저장량 낱말이 없을 때 「주식」으로 고친다(조사 맞춤). 그 밖에 「Braces for」→「prepares for」(「교정기」), 「Supplies Post … Increase」→「show a … increase」, 「Servant of the People」 「인민의 종파」→「국민의 종」, 러시아 「Civil War」 「남북 전쟁」→「러시아 내전」. 트레이더 판은 선물바구니 적금(hamper), 「6 stats」 홍보글, 옵션 거래법, 「Stock Could Hit $1,000」, 예금 갈아타기(cash-maxxing), 미국 주·카운티 기름값, 러시아 중앙은행 기념주화 목록(「памятных монет」 꼴 모두)을 뺀다. 안보 판은 문학상, 제한속도·과속 단속, 전쟁 낱말 없는 문화유산 복원(슈호프 탑)을 뺀다. 정답지는 `audit24Filters.test.ts`. **26~28차 점검(B 유지, 12/26~27):** 군사·시장 용어를 일상어로 옮기던 오역을 문맥 단서가 있을 때만 고친다(`RULES`). strike 「파업」→「공격」(노조·근로자·walkout 단서가 있으면 그대로, 기존 「공습」 규칙 뒤에 둔다), 바다·선박·해협 단서가 있는 mines 「광산」→「기뢰」(채굴·광물 단서가 있으면 그대로), 「Major + 공세·공격」의 「소령」→「대규모」(사람 이름 앞 Major는 그대로), denies 「거부」→「부인」, 재고 draw 「무승부」→「감소」, accused 「혐의로 기소」→「혐의를 받아」(charged·indicted면 그대로), glut 「과잉 생산」→「공급 과잉」, 「필수소비재」, Archer 「궁수 곡사포」→「아처 자주포」, curbs 「연석」→「규제」, 「Hammers Kyiv」 「망치다」→「맹폭」, oligarchs 「과두제」→「올리가르히」, Ministry 「사역」→「부처」, 원유가 아닌 refiners 「정유업체」→「정제업체」, 제목 끝 「– military」 「– 군사」→「– 군 당국」. 회사 이름 없는 「this/consumer/unloved … stock」도 「재고」→「주식」. 용어집: 「Tanker Hit Off X」→「Tanker was Hit Off X」, 「Staying Long」→「keeping a long (buy) position」, 「Post … Weekly Draw」→「show a … weekly decline」, 「glut of」→「oversupply of」, 「Hammers X」→「heavily bombards X」. 뜻 검사: 배가 피격됐는데(「Hit Off」) 「…을 공격했다」, 재고 draw가 「증가」, 히브리어 동사 앞 부정어(「לא להשתתף」)가 있는데 「…할 것을 촉구」에 부정이 없으면 뒤집힘이다(히브리어 원문도 이 검사만은 본다). 트레이더 판은 시장조사 보도자료(CAGR·「Market to Reach $X by 20YY」)·고데기, 쇼핑 할인, 독자 편지, 크리스마스 영업시간, 다세대 주택, 박싱데이, 도로 사고(테슬라·로보택시·유조차·철도는 남김), 직원 연봉, 배당주 「buy and hold forever」, 배송 환불, 선물 되팔기, 무알코올 와인, 요트(제재·압류는 남김), AI 추모, 「How to trade it」, 러 중앙은행 XBRL·PL_Symbols 기술 문서를 뺀다. 안보 판은 부고(군·정보기관·외교·지휘관 낱말이 있으면 남김), 호텔 개발, 가수·배우 인터뷰, 스포츠 브랜드 행사, TV 편성표, 밀항, 히브리어 ATV 사고, 동물 구조, 식품 공장을 뺀다. 정답지는 `audit28Filters.test.ts`.

## 속보 배지에 물리 근거를 잇는다 (2026-12-20)

속보 배지(확인·유력·단독 보도·자료 없음)는 매체 등급과 통신사 받아쓰기만 셌다. 사건 파일에는 위성 열점·공습경보 같은 물리 근거로 판정하는 규칙이 있었지만 편집자 토큰으로만 붙었다. 이제 같은 함수가 자동으로 돈다.

- **자동 근거**: `src/lib/caseFile/autoSensors.ts`가 사건 앵커(위치·시각)에 위성 열점(FIRMS, 8km·±12시간), 공습 위협 항적(NEPTUN)과 이스라엘 공습경보(Tzeva Adom, 30km·±2시간), UKMTO 공격 경보(30km·±12시간)를 「사건 발생」 근거로 붙인다. 조회·봉인·강도 상한·거리 강등은 편집자 관측 탭과 같은 `serverFreeze`·`strengthCaps`를 거친다. 신뢰도 낮은 열점, 구역 이름이 정확히 맞지 않은 경보, 근거 없음은 맥락으로만 둔다. 공습 기록은 타격 사건에만, UKMTO는 해상 사건에만 본다.
- **붙이지 않는 것**: AIS·ADS-B는 그 자리에 배나 비행기가 있었다는 것뿐이라 사람이 보지 않고 뒷받침으로 쓰면 거짓 확인이 된다. 위성 사진은 비용 때문에 편집자 전용으로 남겼다.
- **사건 파일**: 공개 조사(`investigatePublic.ts`)가 VIINA 다음에 자동 근거를 붙이고, 판정은 저장할 때 규칙으로 다시 계산된다.
- **속보 배지**: 화면이 `useFlashPhysical(items)`(`src/lib/news/flashPhysicalStore.ts`)로 `/api/flash-physical`에 묻고, 결과 표를 `flashVerdictFor(item, pool, docs, lookup)`에 넘긴다. 공유 페이지(`/e/[id]`)는 서버에서 같은 함수(`flashPhysical.server.ts`)를 바로 부른다. 지도 레이어를 켰는지와 상관없이 묻는다. 배지가 레이어 설정에 따라 바뀌면 안 된다.
- **올리는 규칙**(`src/lib/news/flashPhysical.ts`): 사건 파일 규칙으로 「사건 발생」이 확인(서로 다른 종류의 중 근거 2개)이면 단독 보도·자료 없음은 유력으로, 유력은 확인으로 한 칸 올린다. 중 근거 1종이면 단독 보도만 유력으로 올린다. 내리지는 않는다. 센서에 아무것도 없다는 것은 일이 없었다는 뜻이 아니다.
- **대조 대상**: 좌표를 출처가 직접 준 Liveuamap 타격·선박 피격 글, UKMTO, NGA만 본다. RSS 속보 좌표는 제목에서 지명을 찾아 붙인 값이라 뺀다. UKMTO 경보는 UKMTO를 근거로 다시 세지 않는다.
- **화면**: 올렸을 때 근거 줄(`flashVerdictBasis`)이 무엇이 잡혔는지(종류·거리·시간차)와 보도만으로는 어느 칸이었는지를 함께 적는다. 툴팁은 매체 수 규칙 대신 이 근거 줄을 쓴다.
- **한계**: 속보 대조는 D1에 남은 최근 48시간 열점만 본다(NASA 보관 자료는 사건 파일에서만 부른다). 반경·시간 창은 편집자 기본값을 그대로 가져온 시작값이고, 실제로 얼마나 많은 속보가 올라가는지는 아직 재지 못했다. `CASE_EVIDENCE_HMAC_SECRET`이 없으면 근거를 봉인하지 못해 배지는 매체 판정 그대로다.

## 사건마다 위치·시각 근거를 공개한다 (2026-12-21)

속보 배지는 「몇 곳이 보도했나」를 센다. 위치·시각 근거는 다른 질문에 답한다. 지도에 찍힌 좌표가 어디서 왔고 본문 지명과 맞는지, 사건 시각을 무엇으로 아는지, 센서가 같은 자리·시각을 잡았는지, 사진·영상을 사람이 대조했는지다. 규칙만으로 계산하고 LLM·유료 서비스는 부르지 않는다.

- **코드**: 계산은 `src/lib/geoVerify/geoVerify.ts`의 `verifyIncidentGeo`, 문장은 `geoVerifyText.ts`, 테스트는 `geoVerify.test.ts`다. 화면은 `GeoVerifyView`(상태 없음, 서버·브라우저 공용)와 지구본용 `GeoVerifySection`이다. 지구본 사건 양피지(`StackItemParchment`)와 공유 페이지(`/e/[id]`)에 「위치·시각 근거」로 나온다.
- **좌표 출처**: Liveuamap 편집자·UKMTO·NGA가 보낸 좌표는 출처 좌표, 텔레그램·mapa.ua 대체 속보는 사전 도시 중심점, RSS는 우리가 제목·본문 지명으로 찾은 좌표, 사건 파일은 편집자 지정 또는 사전 좌표로 적는다.
- **지명 대조**: 본문에 나온 지명(전장 사전 전부, 텔레그램 사전 최선, 세계 도시 사전 최선, 나라 단위 제외)과 좌표의 거리를 잰다. 도시는 30km 안이면 일치, 150km를 넘으면 어긋남이다. 해역·지역 이름은 150km·800km다. 가장 가까운 지명으로 판단하므로 공격 주체 쪽 지명이 함께 나와도 어긋남으로 잡지 않는다. RSS는 같은 글에서 좌표를 찾았으니 대조하지 않는다.
- **수준**: 위치는 센서 일치 > 지명 일치 > 출처 좌표 > 편집자 지정 > 지명으로 추정 > 위치 어긋남 순이다. 센서 일치는 출처 좌표에 「중」 이상 센서 근거(`/api/flash-physical`, 속보 배지와 같은 결과)가 있을 때뿐이고, 어긋난 좌표는 센서가 잡아도 어긋남으로 남긴다. 시각은 센서 시각 일치, 출처 발생 시각(UKMTO), 본문 날짜, 편집자 지정, 발표 시각뿐, 날짜 확인 필요 순이다.
- **재게시 의심**: 본문 날짜가 발표보다 48시간 넘게 앞서면 「날짜 확인 필요」로 적는다. 발표보다 뒤 날짜(예정일)는 사건 날짜로 쓰지 않는다. 해가 없는 날짜는 발표 해로 보고 반년 넘게 뒤면 지난해로 본다. 「overnight」·「간밤」 같은 상대 단서는 적기만 하고 수준을 올리지 않는다.
- **본문 도시와 제목 나라 (2026-12-23)**: RSS 속보 좌표(`flashLocation.ts`)는 제목에 도시가 없으면 본문 도시를 쓴다. 「Drone strike hits US base in Iraq」 본문의 «Tehran denied involvement»에서 테헤란이 잡혔다. 이제 제목이 나라 이름을 가리키는데 본문 도시가 그 나라 상자 밖이면 쓰지 않는다(`titleCountryBounds.ts`). 「Iran-backed」는 이란을 가리키지 않는다. 상자는 대략이라 겹치는 곳은 받아들이는 쪽으로 틀린다.
- **자동으로 못 하는 것**: 사진·영상의 촬영 장소·시각 대조(지형·그림자·간판 대조)는 사람이 해야 해서 「아직 대조하지 않았습니다」로 적는다. 사전에 없는 지명은 대조하지 못한다. 센서 대조는 출처가 좌표를 준 타격·해상 사건만 한다. 본문 시각(시·분)은 시간대가 빠지기 쉬워 날짜만 읽는다.

## 사건 교차검증 한-영 브릿지와 비좌표 1차 신호 (2026-12-21)

보고서 카드(`ParchmentDossier`) 교차검증의 빈칸 두 개를 메웠다. 원문 영어가 없는 한국어 단신은 핵심어가 비어 `자료 없음`으로 빠졌고, 좌표가 없는 제재·거시·사이버·공역·해역 사건은 물리 센서(좌표 필요) 대조 밖이라 이미 받아 둔 1차 자료가 근거 목록에 안 붙었다.

- **한-영 브릿지**: `src/lib/news/koEnBridge.ts`의 `bridgeKoToEn`이 표에 적은 한국어 핵심 지명·기관·제재·에너지·해협·무기·거시·사이버 낱말만 대응 영문 토큰으로 글 끝에 덧붙인다. 한글이 없으면 그대로 두고, 이미 있는 영문 낱말은 다시 안 붙이고, 인도네시아·이란성·가자미·오만한·무기한·핵심·라파엘·한국은행은 다른 낱말로 읽지 않는다. `flashMatchText`·`newsItemMatchText`, `docsForFlash`, `articlesForFlash`, `polledDocsForFlash`, `analysisForFlash`(풀 제목 쪽 포함)가 이 함수를 거친다. `coreTerms`·`regionMismatch`·`talksOnly`·`macroDocFlashMatch`의 문턱은 그대로다. 한국어 글에 지명·전선 영문 토큰이 생겨 다른 전선 문서는 더 확실히 막힌다.
- **비좌표 1차 근거**: `src/lib/dossier/nonCoordEvidence.ts`의 `nonCoordPrimarySignals`가 좌표 없는 사건에서 사건 글이 이름으로 나온 나라(`nonCoordCountryIso2s`)와 사안이 맞고 시간창 안일 때만 이미 받아 둔 자료를 「1차 신호」 줄로 만든다. BGP 라우팅(통신·사이버, 7일 스냅샷), 전력 도매가(에너지, 영국·독일, 7일 스냅샷), 중앙은행 발표(거시 핵심어, 30일), SEC 공시(기업 이름 또는 미국 방산·에너지, 30일), DSCA 무기수출 공고(30일), EU 가스 저장고(에너지, 7일)다. `buildDossierEvidence`의 1차 묶음에 들어가고, `ParchmentDossier`는 이 근거가 있으면 단신 카드에서도 「연관 근거」를 연다. 판정 배지와 진입 깊이는 바꾸지 않는다.
- **센서·맥락**: `useCrossSensors`는 좌표 없는 사건에서도 사안이 걸리면(`needsNonCoordSignalSources`) 같은 무료 라우트를 읽는다. `gridAxis`는 `allowCoordinateFree`와 `countryIso2s`를 받을 때만 좌표 없이 나라 코드로 대조하고(기본은 예전처럼 좌표를 요구한다), `filingsAxis`는 사건 글이 가리킨 나라 코드들(`countryIso2s`)과 중앙은행 이름으로 대조한다. 주변 맥락 블록 문장도 좌표 없는 사건에서는 나라·주제로 대조했다고 적는다.
- **한계**: 브릿지는 표에 적은 낱말만 잇고 새 낱말을 추정하지 않는다. 한국어 회담 글은 브릿지가 영문 토큰을 한 번씩 더해 참석국 비중이 바뀌므로 아주 짧은 글에서는 제3국 문서가 섞일 수 있다. BGP·전력·가스는 사건 시각이 아니라 지금 받은 스냅샷이고 창 안에서만 붙인다. 글이 나라를 이름으로 부르지 않으면(대명사·약칭만 있으면) 붙지 않는다.

## 시세 날짜·핵심 해역·판정 매체 (2026-12-20)

최상급 점검에서 나온 빈 곳 세 개를 고쳤다. 천연가스가 12/08 값인데 「전일 대비 +21.65%」로 떴고, 호르무즈·바브엘만데브는 0척인데 상태 점검은 「정상」이었고, Facebook 게시물·여행 블로그도 독립 매체로 셌다.

- **시세 날짜**: FRED 일간 계열은 며칠 늦게 올라오는데, 예전에는 FRED가 Yahoo 시세를 늘 덮어썼다. 이제 값이 비었거나 FRED 관측일이 더 새로울 때만 FRED를 쓴다(`stockTickersFetch.ts`). Yahoo 값에도 날짜(`asOf`, 시세 시각 또는 마지막 일봉)와 원천(`quoteSource`)을 단다. 마지막 값 다음 날부터 평일이 이틀을 넘으면 묵은 값이라 서버가 `stale: true`를 달고 `changePercent`를 비운다(`quoteFreshness.ts`, 월간 FEDFUNDS는 62일). 호가창·시장 보드·자산 카드·모바일 데스크는 그 자리에 「12/08 기준」을 적는다(`formatMarketAssetChangeFor`). 등락률을 읽는 급변 경보도 같은 응답을 쓰므로 묵은 값으로 울리지 않는다.
- **Databento**: JSON 레코드의 `ts_event`는 맨 위가 아니라 `hd` 안에 있고, `symbol`은 `map_symbols=true`일 때만 붙는다. 예전 코드는 맨 위에서 찾아 봉을 하나도 못 읽어, 일봉은 늘 Yahoo로 떨어지고 1초봉은 늘 비었다. 읽기는 `src/lib/databento/jsonRow.ts` 한 곳이고, 요청에 `pretty_px`·`pretty_ts`·`map_symbols`를 붙인다. 실패하면 상태 코드와 본문 앞부분을 로그로 남긴다. 실제 키로 응답을 받아 보지는 못했다. 2026-12-23 점검에서 `/api/stock-tickers/futures-live`가 장중에도 8종 모두 `price: null`인데 `available: true`로 나갔다. 원인 후보는 Databento 과거 데이터 API가 이 키로 읽을 수 있는 끝(`data_end_after_available_end`, HTTP 422)을 현재 시각보다 앞에 두는 것이다(검색으로 확인한 일반 동작이고, 실제 키로 응답을 받아 보지는 못했다). 예전 코드는 이 오류와 시간 초과를 조용히 빈 값으로 삼켰다. 이제 읽을 수 있는 끝이 10분(시작값) 안이면 그 시각까지로 줄여 한 번 더 묻고, 그 밖의 실패는 `reason`·`availableEnd`로 응답에 싣는다. 값이 하나도 없으면 `available: false`다. **2026-12-23부터 Databento는 기본으로 꺼져 있다**(유료, 필성 지시). 키가 있어도 `DATABENTO_ENABLED=1`이 없으면 어떤 요청도 보내지 않고 Yahoo·FRED로만 간다(`databento/env.ts`). 이때 `/api/stock-tickers/futures-live`는 값을 비우고 `available: false`, `reason: "disabled"`, 「Databento off — paid live futures not subscribed」로 답한다(예전엔 「Databento key missing」이라 적었다).
- **시세 라이선스**: `sourceCatalog.ts`에 `market-quotes-yahoo`(license-required, 약관이 개인·비상업만 허락), `market-quotes-databento-cme`(license-required, CME 정보 라이선스), `market-quotes-fred`(allowed)를 넣었다. FRED 금(LBMA) 계열은 저작권 계열이라 뺐다.
- **핵심 해역 수집**: `aisAreas.ts`에 `core` 등급(호르무즈·바브엘만데브·대만해협, 웹 표본 `CHOKEPOINT_BOXES`와 같은 좌표, 합 62제곱도)을 두고 매 수집 맨 먼저 부른다. 익명 등급(100제곱도)에서 chokepoint 배치 18개 중 앞 7개만 부르던 문제는 회차마다 시작점을 옮겨 고쳤다. 바브엘만데브(43.3°E)는 아덴만 상자(44°E부터) 밖이었다.
- **상태 점검**: `/api/pipeline-health`가 1차 출처 다섯 곳에 더해 `freshness`(해역 세 곳의 최근 한 시간 위치 척수·가장 새 위치, WTI·브렌트·천연가스 기준일)를 싣는다(`src/lib/dataFreshness.ts`). 하나라도 정상이 아니면 `allOk`가 false이고, 상태줄 알약에 「핵심 데이터 n/6 정상」이 붙는다. D1·시세를 못 읽으면 「확인 불가」로 남긴다.
- **팟캐스트는 속보 hero가 아니다 (2026-12-23)**: RUSI 팟캐스트 「Episode 9: Sanctions in 2026」이 안보 낱말 때문에 A등급 hero로 떴다. `isHeroEligible`(`pipeline.ts`)이 제목이 「Episode N」·「podcast」·「webinar」로 시작하거나 들어 있는 글, 주소가 `/podcasts/`·`/episodes/`나 스포티파이·애플 팟캐스트·사운드클라우드인 글을 뺀다. 목록에는 그대로 남는다. 제목 속 일반 낱말 episode(`new episode as …`)는 건드리지 않는다.
- **모음·전망·기획은 속보 hero가 아니다 (2026-12-23 5차 점검)**: WSJ 기획 「The Costly Fleets of Retired Nuclear Submarines Clogging Up Docks」가 nuclear 한 낱말로 A등급 hero가 됐고, Kyiv Post 하루 모음 「Ukraine War News Today」와 연합뉴스 「[2027전망]」이 Flash에 올랐다. `isHeroEligible`(`pipeline.ts`)이 이제 하루치 모음(`isRoundupItem`: 제목 「news today」·「daily briefing」·「list of key events」·「day 1,032」, 요약 「This page compiles」)과 기획·해설(`isLongformNews`)을 뺀다. `featureAnalysisNoise.ts`는 대괄호 `[2027전망]`·`[연말결산]`, 「What X means for Y」·「2027 outlook」, 관사로 시작하고 사건 동사(says·strikes·kills·is 등 목록)가 하나도 없는 영어 명사구 제목을 기획으로 본다. 목록에서는 지우지 않고 뒤로 미루기만 한다. 같은 날 재점검에서 ISW 「Iran Update, December 22, 2026」가 A등급 hero로 떠서, 제목이 「…Update/Review/Assessment/Brief, 월 일, 연도」처럼 날짜로 끝나는 연구소 정기 보고서도 모음으로 본다. 「War update: 88 clashes …」처럼 사건이 제목에 든 글은 날짜로 끝나지 않아 남는다. 한계: 동사 목록은 사례로 잡은 시작값이라 목록 밖 동사만 쓴 관사 시작 속보는 hero에서 빠질 수 있다. WSJ·Fox·로이터 세계면 피드가 `middle-east`로 묶여 유럽 기사도 중동 전장으로 찍히는 문제는 그대로다(같은 주소를 여러 전장에서 받는데 `dedupeFeedsByUrl`이 첫 전장만 남겨서, 전장만 바꾸면 로이터 세계면이 통째로 다른 전장이 된다). 2026-12-23 재점검 뒤로는 `dedupeFeedsByUrl`이 여러 전장에 실린 주소에 `multiTheater`를 붙이고, `pipeline.ts`가 그 피드 기사만 제목 낱말로 전장을 다시 고른다(`theaterFromTitle.ts`, 한 전장 낱말이 가장 많으면 그 전장, 없거나 비기면 global).
- **같은 사건 묶기 (2026-12-23)**: 속보 판정의 묶음 열쇠(`newsClusterKey`)는 제목 앞 낱말 6개가 통째로 같아야 묶여, 같은 키이우 아파트 공격을 다르게 쓴 Ukrinform과 Ukrainska Pravda가 따로 서서 둘 다 단독 보도로 읽혔다. `pipeline.ts`는 이제 `groupSameEventKeys`(`src/lib/news/clusterKey.ts`)로 만든 열쇠를 쓴다. 나라 이름·보도 동사를 뺀 제목 낱말이 2개 이상, 작은 쪽의 60% 이상 겹치고 발행이 6시간 안이면 같은 사건이다(세 값 모두 시작값). 낱말 비교는 묶음의 첫 기사하고만 해서 체인으로 번지지 않고, 혼자인 기사는 예전 열쇠 그대로다. 한계: 같은 도시의 서로 다른 공격이 같은 6시간 안에 비슷한 낱말로 쓰이면 한 사건으로 잘못 묶여 확인 수가 부풀 수 있다. 실제 피드로 얼마나 묶이는지는 재지 못했다. 사건 배지 적중률 기록(`verdictAccuracy.ts`)은 아직 예전 열쇠를 쓴다. 같은 날 점검에서 제목이 한글·히브리어면 `newsClusterKey`가 빈 문자열이 되어 연합뉴스 북한-일본 기사와 Walla 시위 기사가 한 사건으로 묶이고 「확인, 6곳」이 뜬 것이 확인되어, `pipeline.ts`는 `eventGroupKey`를 쓴다. 영문 낱말이 둘 미만인 제목은 열쇠를 제목 자체(`u:…`)로 만들고, 한글·히브리어는 2자 이상 낱말로 같은 겹침 규칙을 적용한다. `newsClusterKey` 자체는 적중률 기록 때문에 그대로다. 재점검에서는 ISW 이란 보고서와 Critical Threats 에티오피아 보고서가 제목의 「December 22, 2026」만 겹쳐 한 사건으로 묶이고 「독립 출처 2곳」이 떴다. 월·요일 이름, today·week·daily 같은 날짜 낱말과 연도(1900~2099)는 겹침에서 세지 않는다.
- **판정 매체**: `isVettedOutlet`(`mediaTiers.ts`)을 통과한 곳만 독립 매체로 센다. 정부·군·기구 도메인, 등록 매체 도메인, 이름 목록에 있는 곳, 정해 둔 피드가 자기 도메인에서 낸 글(`feedItemOutletVetted`, `NewsStreamItem.outletVetted`)이 통과하고, 소셜·블로그 주소와 뉴스 모음 서비스 이름은 이름이 무엇이든 떨어진다. 떨어진 곳만 보도했으면 단독 보도까지이고 독립 매체 수는 0이다(`unvettedCount`). 데스크가 없는 곳의 「(Reuters)」 표기로 통신사 등급을 얻지 못한다. Ukrinform은 2등급으로 내렸다.
- **구글 뉴스 경유 글의 매체**: 구글 뉴스 글은 주소가 news.google.com 이라 주소로 매체를 못 가린다. `parseRssXml`이 `<source url>`을 `publisherUrl`로 읽고, `outletLinkFor`가 구글 뉴스 글이면 그 주소로 등급(`classifyMediaTier`)과 데스크 여부(`feedItemOutletVetted`)를 본다. 주소가 없으면 이름(`mediaByName` 별칭)으로 본다. 일본 일간지(닛케이·아사히·요미우리·마이니치·재팬타임스)와 i24NEWS·Fortune·The Defense Post·The Tribune을 레지스트리에 넣었다(필성 검수 대상). 이어서 Gulf News·Washington Times·India Today·Il Sole 24 Ore·Firstpost·서울경제·The Media Line을 2등급으로 넣었다(필성 승인).
- **확인·유력 동시 표시**: 속보 hero의 `heroStatus`가 판정과 따로 놀아 1등급 한 곳이면 hero는 확인, 판정은 유력이었다. 이제 `resolveHeroStatus`가 판정을 받아 확인일 때만 confirmed를 붙인다.
- **한계**: 핵심 해역에 실제로 배가 찍히는지는 Open Waters 수신소가 그 바다를 덮는지에 달렸다. 홍해·호르무즈는 지상 수신이 얇아 예전에는 Datalastic(위성 AIS, 유료)으로 메웠는데 구독을 끊었다. 상자를 매번 불러도 0척이면 상태 점검이 그대로 「비었거나 묵음」을 보여 준다. 2026-12-25부터 0척 줄에는 이유를 같이 적는다(지상 수신국이 적고 재배포 금지인 AISHub 출처는 기본으로 뺀다, 배가 없다는 뜻 아님). 해역별로 어느 출처가 몇 척인지는 D1에 출처 칸이 없어 점검이 구분하지 못한다. 목록 밖이지만 멀쩡한 지역 매체도 이제 독립 매체로 세지 않으니, 자주 보이는 매체는 `mediaRegistry.ts`에 근거와 함께 넣는다. D1 뉴스 아이템 표(`news_stream_items`)에는 `outletVetted` 칸이 없어 그 표에서 다시 읽은 글은 이름·주소로 다시 가린다.

## 2차 점검에서 나온 무료 정보 오류 (2026-12-21)

2026-12-20 2차 점검(받아오는 정보 C등급)에서 돈 들이지 않고 코드로 고칠 수 있는 것만 고쳤다. 유료 구독·라이선스가 필요한 것(바브엘만데브 AIS, Liveuamap 한도, Databento·Yahoo 약관)은 손대지 않았다.

- **UKMTO 중복·테스트 글**: `src/lib/ukmtoClean.ts`가 같은 해의 같은 사건 번호, 또는 사건 시각(분)과 좌표(소수 둘째 자리)가 같은 글을 한 사건으로 묶고 가장 늦게 게시한 갱신본만 남긴다. 번호가 1~9999 밖(`28082035`)이면 번호로 묶지 않는다. 「TEST TEST」·「this is a test」·유형·선명·장소 칸이 test인 글은 뺀다. 수집기(`workers/cron-ingest/src/ukmto.ts`)는 걸러 낸 id를 표에서 지우고, `/api/ukmto`도 내보내기 전에 같은 정리를 한다.
- **UKMTO 선명 칸 (2026-12-23)**: UKMTO가 이름을 밝히지 않을 때 선명 칸에 «tkr»·«cargo»·«.» 같은 선종 약자나 문장 부호를 넣는다. `/api/ukmto`가 `cleanUkmtoVesselName`으로 그런 값을 null로 내보낸다. 선종 칸은 따로 있다. 같은 날 실제 응답에서 «vsl»·«LNG TKR»·«LPG tanker»도 나와 「선종 앞말 + 선종」 꼴까지 비운다. 4차 점검 때 두 줄이던 253은 이날 응답에서 한 줄이었다.
- **UKMTO 좌표**: `/api/ukmto`가 `repairMaritimeAlert`(`maritimeAlertCoords.ts`)를 서버에서도 거친다. 지도만 고치던 때는 API를 읽는 점검·다른 화면에 사건 248이 알제리(28.25, 5.04)로 나갔다. D1에는 원천 좌표를 그대로 둔다. 2026-12-23 점검에서 해안 바로 앞 맞는 좌표(소하르 258번, 지잔 260번)가 1° 격자의 육지 칸이라는 이유로 바다 중심점으로 옮겨지던 것을 고쳤다. 이제 주변 8칸까지 모두 육지인 내륙 깊숙한 곳(`isDeepInlandPoint`)이거나 지역 경도 범위 밖일 때만 보정한다. 번호와 좌표가 둘 다 어긋나게 다시 올라온 글(253번과 28082035번)은 같은 날 같은 상세 문구(60자 이상)면 한 사건으로 묶는다(`ukmtoClean.ts`, 시작값). 2026-12-23 4차 점검에서 261번(「코르파칸 남동 7NM」)이 원천 좌표 25.27, 65.48(파키스탄 앞바다)로 되돌아간 것이 확인되어, 좌표가 바다 위여도 상세 문구의 「N NM 방향 of 지명」(지명이 사전에 있을 때)으로 계산한 좌표와 150km(시작값) 넘게 어긋나면 문구 좌표를 쓴다. 지명이 사전에 없으면 원좌표를 그대로 둔다. 5차 점검에서 259번(«32NM southeast of Al Faw», 원좌표 21.15, 48.93 사우디 내륙)이 알파우가 사전에 없어 북부 걸프 한가운데(28.6, 50.3)로 갔다. 알파우·라스타누라·주바일·라스알카이마·카사브·리마·디바·지잔을 사전에 더하고, 문구로 계산한 점은 1° 격자의 육지 칸이어도 내륙 깊숙한 곳(`isDeepInlandPoint`)이 아니면 쓴다(알파우 남동은 쿠웨이트만 칸이라 예전 검사로는 버려졌다). 259번은 29.59, 48.91로 간다. 아덴만 발하프·니시툰은 문구의 방향과 본문 속 좌표가 서로 맞지 않아 넣지 않았다.
- **UKMTO 원천**: 공개 API가 없다. 지금 주소는 ukmto.org가 쓰는 Royal Navy 서버이고, 사이트 약관은 Open Government Licence와 「개인 이용」을 함께 적는다. 상업 이용 전에는 UKMTO에 정식 피드와 허락을 받아야 한다(`sourceCatalog.ts` 그대로).
- **주제 밖 기사**: 스포츠·연예 판정이 속보 후보에만 걸려 크리켓 기사가 「검증됨」 목록에 남았다. 이제 `isOffTopicNewsItem`(`domesticNonSecurityNoise.ts`)이 목록·캐시 사본에서도 국내 소음과 스포츠·연예를 함께 뺀다. 갈래에 맛집 리뷰(`review`, 카테고리가 없으면 발행처 칸도 본다), 주·시 세제(`local-tax`), 전기자전거·킥보드 사고를 더했다. 작전·전략 낱말이 있으면 어느 갈래로도 빼지 않는다. 2026-12-23 5차 점검에서 남은 꼴로 데이터센터 개발·업계 기사(`data-center`, 국가·국부펀드·외국 자본 거래는 `isStrategicInvestmentNews`가 통과시키면 남긴다), 대기오염(`environment`, 전쟁·피격 낱말이 있으면 남긴다), 스포츠 전문 매체(발행처 이름에 Sports·ESPN 등, `isSportsOutletName`) 글을 더했다. 데이터센터 갈래는 지정학 피드에만 적용한다. 경제 피드(`topic: "economy"`, 「인프라·광물」·「AI·빅테크」)의 데이터센터 건설·기업 투자 기사는 경제 칸에 남긴다(`isDomesticNonSecurityNoise`의 세 번째 인자, 2026-12-23 필성 지적). 지정학 피드인 「Data Center & Sovereign AI Capex」 검색의 민간 기업 투자 기사는 지정학 목록에서 빠지고, 같은 주제는 경제 피드 「Google · Cables · DC」 등이 받는다. 같은 날 재점검에서 남은 꼴로 생활·연예(`lifestyle`)를 더했다. 연말 쇼핑 사기·선물 기사(쇼핑 낱말은 좁아서 강한 갈래), 배우·가수 부고, 브랜드 광고 영상, 「올해의 한자·단어」다. 제품 갈래에는 와인·주류·로봇·휴머노이드와 「수출」 동사를 더했다(무기 수출은 작전 낱말이 먼저 잡아 남긴다). `lifestyle`도 경제 피드에서는 빼지 않는다(연말 소비는 소비 지표). 서울 금융기관 이전, 인도 대사 임명, 무역보험공사 공장 지원 같은 경계 기사는 손대지 않았다. 번역이 빠진 빌드에서 히브리어 원문 부고가 남아, 히브리어 배우·가수 부고 꼴도 더했다. 같은 날 #1186 배포 뒤 재점검에서 안보 목록에 남은 기업 제휴(SK텔레콤·싱텔 6G 동맹, 무역보험공사의 두산 AI 공장 지원, 일본 경제단체 방중)는 약한 갈래 `corporate`, 「…: archive」 기록 기사는 `history`, 러시아 중앙은행 「Условия предоставления…」 같은 제도 안내문은 `notice`로 뺀다. history·notice는 제목 꼴이 분명해 강한 갈래로 둔다. 안보 낱말 alliance는 「6G alliance」에서는 안보 신호로 치지 않는다. corporate·notice는 경제 피드에서 빼지 않는다. 연합뉴스 탈북민 고용률 통계가 속보 B로 떠, `isHeroEligible`이 통계·설문 제목(`isStatisticsItem`)을 속보 후보에서 뺀다. 사상자·병력 통계는 남긴다. 6차 점검에서 남은 꼴: 안보 피드에 실린 시세 한 줄(`market`, 「Gold holds ground ahead of US inflation data」)과 식품 안전 단속(`consumer`)은 피드가 안보(`defense`)로 정해진 글에서만 뺀다. 피드를 모르는 속보 후보 판정과 경제 피드에서는 남긴다. 절도·사기로 징역을 받은 개인 사건(「car theft network」)은 강한 갈래 `court`로, 공공기관 서울 밖 이전은 `domestic-politics`로 뺀다(시위 낱말이 붙은 중앙은행 이전 기사는 남는다). 크리켓은 「spinner」·「all-rounder」와 선수 이름(Axar Patel 등)도 스포츠 낱말로 본다. 안보 피드의 경제면 글(카테고리 Economy·Business 등, Ukrinform 국유재산 매입 소식)은 `isEconomySectionItem`으로 속보 후보에서 뺀다. 제재·공격 낱말이 있으면 남긴다.
- **발행처 꼬리 (2026-12-23)**: `rssParser.ts`와 `pipeline.ts`가 「제목 - 꼬리」의 꼬리를 무조건 발행처로 뗐다. JPost 제목 끝 「- report」가 발행처 «report»가 되어 같은 사건의 독립 출처 하나로 세어졌고, Walla 제목 조각 「…פרסום ראשון」이 발행처 칸에 들어갔다. 이제 `looksLikeOutletName`이 report·analysis·live 같은 일반 낱말, 말줄임표로 시작하는 조각, 60자·7낱말 넘는 꼬리를 거르고 제목에 남긴다. 6차 점검에서 `pipeline.ts`의 출처 칸 계산(`fetchFeedItems`의 두 번째 map)이 같은 꼬리를 다시 떼어 Fox News 판정 근거가 「Fox News」·「report」 둘로 셌다. 그 자리도 `looksLikeOutletName`을 거친다.
- **오역 두 꼴**: 번역기에 넘기기 전에 `prepareEnglishForKoreanMt`(`translationKoPostEdit.ts`)가 "struck naval mines"를 "were damaged by naval mines"로, 나라 이름 뒤의 동사 courts를 woos로 바꾼다. 화면의 원문은 그대로다. 이미 캐시에 든 「기뢰를 공격」은 후처리로 「기뢰에 피격」으로 고치고, courts를 「법원」으로 옮긴 캐시는 쓰지 않고 다시 번역한다. 2026-12-23 점검에서 airstrike·missile strike 말고 그냥 strike(s)도 「파업」으로 나오는 것이 확인되어 후처리(`translationKoPostEdit.ts`)를 넓혔다. 원문에 strike와 군사·전장 낱말(killed·drone·Gaza·Odesa 등)이 함께 있고 노동 쟁의 낱말(workers·union·wages·hunger strike 등)이 없을 때만 「파업」을 「공습」으로 바꾼다. 낱말 목록은 사례로 잡은 시작값이다. 2026-12-23 5차 점검에서 남은 꼴도 후처리로 고친다: midterms의 「중간고사」→「중간선거」(시험·학생 낱말이 있으면 그대로), chastened의 「징계를 받은」→「쓴맛을 본」, 핵·군 buildup의 「건설」→「증강」, 기뢰에 걸린 배를 「기뢰 공격으로」라고 옮긴 것→「기뢰 피격으로」(원문이 struck·striking·hit … mine일 때만). 캐시에 든 번역도 읽을 때 같은 교정을 거친다(`translateGuard.ts`). 6차 점검의 「Gold holds ground」→「금은 앞서 나가고 있습니다」는 원문이 hold(s)/holding ground일 때 「앞서 나가고 있다/앞서 나간다」를 「보합세를 지키고 있다/지킨다」로 고친다.
- **텔레그램 대체 속보**: Liveuamap 한도가 다 차면 들어오는 텔레그램 글에 채널 성격을 단다(`telegramChannelAffiliation`, `src/data/telegramChannels.ts`). 국영 매체(@rian_ru·@PressTV·Fars·Tasnim·Saberin·WAM)는 「국영 매체」, 정부·군 채널은 「당사자 발표」로 출처 옆에 적고 「독립 보도로 세지 않음」을 붙인다. 빼지는 않는다. 대체 속보는 좌표가 지명 사전의 도시 중심점이라 물리 근거 대조(`flashPhysicalAnchor`)에서 뺀다.
- **전선 도시 좌표**: `telegramPlaceMatch.ts`에 니코폴·마르하네츠·크리비리흐·포크로우스크 등 전선 도시 29곳을 넣고, 같은 글에 주 이름(Dnipropetrovsk)이 함께 나오면 도시가 이긴다. 예전엔 더 긴 이름인 주 이름이 이겨 니코폴 속보가 100km 떨어진 드니프로 시에 찍혔다. 키이우 시의 «Дніпровський район»(드니프로우스키 구)도 짧은 어간 `дніпр`에 걸려 드니프로로 찍혔다(2026-12-23 점검). 글에 키이우 어간이 함께 있으면 그 짧은 어간은 건너뛰고, 러시아어 `киев` 어간을 사전에 더했다. 영어 경보 「Kyiv's Dnipro district」는 정확 일치에서 Dnipro(6자)가 Kyiv(4자)를 이겨 드니프로 시로 찍혔다. 같은 글에 키이우와 「Dnipro district/raion」이 함께 있으면 Dnipro 후보를 빼고, 「Kyiv's」처럼 정확 일치가 없으면 키이우로 둔다(2026-12-23).
- **시세 배지**: 선물·외환은 Yahoo가 `REGULAR`라고 해도 CME 주말 휴장 시간(금 17시~일 17시, 미국 중부)이거나 마지막 체결이 3시간 넘게 묵었으면 「휴장」이다(`isGlobexWeekendClosure`, `quoteStatus.ts`). Databento 값에는 「일봉 종가 · 12/18」 배지를 단다(새 갈래 `daily`).
- **상태 점검의 시세**: 시세 읽기 제한을 6초에서 20초로 늘렸다(`FRESHNESS_QUOTE_TIMEOUT_MS`). 서버 기억이 빈 인스턴스에서 6초로 끊겨 보드엔 값이 있는데 「받지 못함」이 떴다. 시간을 넘기면 「시세 응답이 늦어 이번 점검에서 확인 못함」으로 적는다.
- **FIRMS 홍해 묶음**: 전장 상자는 그대로 두고(수집기 기준선이 끊기지 않게) 에티오피아 고원 내륙을 제외 구역으로 뺀다(`FIRMS_THEATER_EXCLUSIONS`). 수집기·`/api/firms-fires`·화면 거르기가 같은 함수를 쓴다. D1에서 900개 상한에 닿으면 관측 시각이 새로운 점부터 남기고 `truncated: true`를 단다. 2026-12-23 4차 점검 뒤로 캄보디아·베트남 내륙(`indochina-inland`·`vietnam-central-highlands`)과 아라비아 내륙(`arabia-interior`, 리야드)도 제외 구역이다. 상자가 겹치는 곳(중동∩홍해, 우크라이나∩흑해)은 수집기가 상자마다 한 줄씩 쌓으므로(기준선이 상자별로 센다) `readFirmsFromD1`이 max의 두 배를 읽고 제외 구역과 겹친 줄(`firmsFireDedupeKey`)을 거른 뒤 max까지 채운다. 하르툼은 수단 내전 열점이라 빼지 않았다. 같은 날 뒤로 `readFirmsFromD1`은 전장마다 따로 새 관측부터 읽고(`theater` 칸) `allocateFirmsByTheater`로 돌아가며 뽑는다. 900개를 관측 시각순으로 한꺼번에 자르면 불이 많은 전장이 상한을 다 먹었다. 적은 전장은 다 들어가고 남는 몫을 많은 전장이 나눠 쓴다.
- **한계**: 12/15 WTI가 Yahoo 77.73, Databento 75.92로 다른 원인은 실제 키로 응답을 받아 봐야 해서 확인하지 못했다(월물 롤오버 또는 Databento 일봉이 정산가가 아닌 UTC 자정 기준 종가일 가능성). 주제 밖 판정과 오역 교정은 점검에서 본 꼴만 잡는다. 국영 채널 목록은 소유 구조를 확인한 채널만 넣었다. 제외 구역 안의 수단 동부(가다리프·카살라) 열점도 함께 빠진다.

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

## 핵심 해역 위성 AIS (2026-12-21)

호르무즈·바브엘만데브·대만해협은 Open Waters가 덮지 못해 0척이 나온다. `DATALASTIC_API_KEY`를 넣으면 수집기가 이 세 곳(`DATALASTIC_CORE_ZONE_IDS`, `src/lib/datalasticAis.ts`)을 다른 구역보다 먼저, `DATALASTIC_CORE_POLL_HOURS`(기본 3시간)마다 부른다(`planZones`). `DATALASTIC_ZONE_SET=core`면 세 곳만 부른다. 키가 없으면 예전과 같다. 업체 비교·크레딧 어림·약관 한계는 `docs/ais-satellite.md`에 있다. 구독은 필성이 정한다.

## 2026-12-15 첫 화면 정리: 자동 순회·영토분쟁·허브 탭 삭제

상단 띠의 자동 순회(Sentinel), 영토분쟁 탭, 허브 탭과 거기에 딸린 영토분쟁 창·핫스팟 패널·영유권 에피소드 데이터를 지웠다. 묻기 버튼과 AS OF 날짜 바는 지우지 않고 `src/lib/firstScreenChrome.ts`의 플래그(`SHOW_TOP_BAR_ASK_BUTTON`, `SHOW_TIME_SCRUBBER`)로만 숨겼다.
- 지도 위 허브 마커, 뉴스 전장 필터, `AxisArmsPanel`·`AxisRegimePanel`은 허브 데이터(`HUB_DEFINITIONS`, `hubNav.ts`)를 그대로 쓰므로 남겼다. 허브 탭이 없어도 이 코드는 살아 있다.
- 오버레이 큐의 `"intro"` 슬롯은 어디서도 안 쓰지만 테스트 네 파일이 참조해서 남겨 뒀다.
- 지도 레이어 「분쟁·영토」와 `disputeAlerts`는 탭과 별개라 그대로다.

## 번역은 한 번만, 하루 상한까지만 (2026-12-17)

공식 번역 API(DeepL·Google)를 켠 채 사흘 돌렸더니 약 30만 원이 나왔다. 하루 기사가 4,800건 안팎인데 화면을 열 때마다 같은 제목을 다시 번역했고, 서버 쪽 기억은 워커 인스턴스 메모리라 인스턴스가 바뀌면 사라졌다. 다음 장치를 둔다. 코드는 `src/lib/translateGuard.ts`, `koreanTranslate.ts`, `/api/translate-text`다.
- 같은 글은 D1(`llm_result_cache`, 종류 `translation`, 30일)에 남겨 인스턴스가 달라도 다시 번역하지 않는다. 키는 언어와 원문의 해시다. gtx 결과는 품질이 낮아 남기지 않고, 공식 API 결과만 남긴다.
- 공식 키가 첫 공급자일 때만 하루 글자 수를 센다. 기본 상한은 20만 자(`TRANSLATE_DAILY_CHAR_BUDGET`로 바꾼다)이고, 넘으면 번역하지 않고 원문을 돌려준다. 사용량은 인스턴스 메모리에 세다가 30초마다 D1 값과 맞춘다. 인스턴스가 동시에 쓰면 조금 덜 세므로 정확한 한도가 아니라 안전망이다. 20만 자는 실측이 아니라 시작값이다.
- 브라우저의 `translateTextsBatch`는 이미 받은 번역을 메모리에 두고, 같은 글은 한 번만 보낸다. 번역이 실패해 원문이 돌아온 글은 담지 않는다.
- `/api/translate-text`는 IP당 분당 30회, 글 하나 1,200자, 요청 하나 12,000자까지 받는다. 넘는 글은 번역하지 않고 원문을 돌려준다. 요청마다 글자 수를 로그로 남긴다(`route: "translate-text"`).
- 요금은 Google 콘솔의 일일 쿼터로도 막는다. 코드의 상한과 별개로 두 겹이다.
- 한계: 화면 상한은 글자 수일 뿐이라 한 번 번역된 글을 다른 언어로 다시 번역하면 그 값은 따로 센다. 실제 배포에서 D1 캐시가 적중하는 비율은 아직 재지 못했다.
- **유료가 안 되면 원문(2026-12-26)**: 공식 키(DeepL·Google)가 하나라도 있으면 gtx로 넘어가지 않는다. 키가 실패하거나 하루 상한에 걸린 글은 원문 그대로 둔다(필성 2026-12-23 「지금처럼 원문 두기」). 예전에는 DeepL이 실패하면 조용히 gtx 번역이 나갔다. 공식 키가 없으면 지금처럼 gtx를 쓰고, `TRANSLATE_FREE_FALLBACK=off`면 그때도 원문을 둔다(`freeFallbackEnabled`, `translateProviders.ts`). 2026-12-26 확인으로 Vercel 운영 환경 변수에는 DeepL·Google 키가 없어 운영 번역은 전부 gtx다. 워커 공식 문서 수집의 Anthropic→gtx 순서는 그대로다.
- **지어낸 유명인 이름**: gtx가 맨 성씨를 유명인으로 채운다(「Kim」→「김연아」, 「Pak」→「박세리」). 원문에 그 사람 이름이 없으면 사후 교정이 성씨만 남기고, 북한 맥락의 맨 「Kim」은 김정은으로 고친다(`HALLUCINATED_NAMES`, `translationKoPostEdit.ts`). 정답지는 `audit26Misreads.test.ts`.
- **흔한 낱말 지명(2026-12-26)**: 미얀마 기사의 「tyre」(타이어)가 레바논 티레로 찍혔다. 흔한 낱말과 철자가 같은 별칭(tyre, 아랍어 「صور」(사진들), 소총 이름 Kalashnikov, 말레이어 bandar)은 같은 글에 그 지역 단서가 있을 때만 지명으로 읽는다(`src/lib/geo/ambiguousPlaceWords.ts`, gazetteer·공습 지명 사전 공용). 문맥을 못 보는 제목 일괄 치환(`PLACE_TITLE_PHRASE_KO`)에서는 뺀다. 편집 데스크의 「제목 나라 밖 핀 떼기」 상자에 미얀마·수단·아프가니스탄·파키스탄을 더했다(「수단」은 한국어 낱말이라 영어 꼴만 본다). 세계 도시 사전(`worldCities.ts`)의 Nice 같은 이름은 손대지 않았다.

## 외부 API 비용은 네 겹으로 막는다 (2026-12-24, 필성 지시)

방문자가 늘어도 유료 호출이 같이 늘지 않게 하는 선이다. 코드를 대조해 보니 셋은 이미 있었고 둘이 비어 있어 메웠다.
- **서버가 한 번 모아 캐시에 둔다**: 크론 워커가 주기대로 받아 D1·메모리에 두고 화면은 그 사본만 읽는다(뉴스·AIS·FIRMS·UKMTO). 번역은 D1 캐시와 하루 글자 상한(위 「번역은 한 번만」). 새 읽기 경로를 만들면 엣지 캐시를 같이 건다(위 「누구에게나 같은 읽기는 엣지에 둔다」).
- **수집 주기는 원천마다 다르다**: 핵심 해역·Datalastic 코어 구역은 `DATALASTIC_CORE_POLL_HOURS`, 나머지는 월 크레딧에서 하루 몫(`paceAllowance`)만 쓴다. 사건이 걸렸을 때만 간격을 좁히는 장치는 아직 없다.
- **재시도는 상한이 있다**: Claude SDK는 `maxRetries: 1`, 보고서 재작성은 2회, GDELT 4회, adsb.lol 2회. 실패하면 마지막 사본이나 규칙 폴백을 보인다.
- **하루 상한(서킷 브레이커)**: 유료 원천(ADS-B·MarineTraffic·Datalastic·OpenSky)은 `reservePaidApiCall`(`paidApiGuard.ts`), 서버 키 Claude는 `reserveLlmDailyCall`(`llmCallGuard.ts`, 기본 `LLM_DAILY_CAP` 100회)이다.
- **2026-12-24에 메운 곳 둘**: (1) 하루 상한이 보고서 세 경로에만 걸려 있어 등불 원고·공습경보 브리핑·질문창 같은 다른 서버 키 경로는 상한 밖이었다. 이제 `callClaudeMessages`가 서버 키일 때 직접 센다. 유저 BYOK는 세지 않고, 이미 잡고 부르는 쪽은 `capReserved: true`로 두 번 세지 않는다. 상한에 걸리면 `{ ok: false, status: 429, dailyCap: true }`를 돌려줘 호출부가 규칙 폴백으로 간다. (2) 유료 원천 가드는 D1이 죽으면 상한 없이 열렸다. 이제 이 인스턴스 메모리로 세고 상한을 넘기면 막는다. 가드를 일부러 끈 로컬·테스트는 그대로 통과한다.
- 한계: 메모리 카운터는 인스턴스마다 따로라 D1이 죽은 동안 합계는 인스턴스 수 × 상한까지 갈 수 있다. 크론 워커의 고정 호출(Datalastic 월 크레딧, ADS-B 월 6,500회)은 이 가드 밖에서 자기 예산 장치를 쓴다. 상한 숫자(Claude 100회, ADS-B 25회 등)는 실측이 아니라 시작값이다. 실제 D1 장애 상황은 재현하지 못했고 단위 테스트로만 확인했다.

## PR 브랜치에는 Vercel 미리보기가 없다 (2026-12-19)

빌드 비용을 줄이려고 `vercel.json`의 `git.deploymentEnabled`로 `main`·`dev` 말고는 Vercel 배포를 껐다(필성 결정). PR에는 미리보기 주소가 붙지 않으므로 «Vercel 프리뷰에서 확인한다»고 쓰지 않는다. 화면을 봐야 하면 브랜치를 `dev`에 올리거나 `vercel deploy`로 한 번 배포하자고 필성에게 묻는다. 문서만 바뀐 `main` 배포는 빌드를 건너뛴다. 자세한 규칙은 `docs/vercel-build-cost.md`에 있다.

## Vercel 운영 배포는 머지 직후가 아니라 1시간 묶음이다 (2026-12-25)

main 머지마다 돌던 운영 빌드를 1시간에 한 번으로 묶었다(필성 결정). `.github/workflows/vercel-hourly-deploy.yml`이 매시 7분에 앱 코드가 바뀌었을 때만 배포 훅을 부른다. 그래서 머지 직후 Vercel 운영 배포를 기다리며 «배포 성공»을 확인하지 않는다. 운영 반영은 다음 정각 7분 배포 뒤에 확인하고, 급하면 필성에게 Actions에서 이 워크플로를 손으로 돌리자고 묻는다. Cloudflare Workers Builds와 인제스트 워커 배포는 이 변경과 상관없다.

## 새 PR은 dev로, main에는 매시 자동으로 올라간다 (2026-12-25, 2026-12-26 자동화)

`dev`는 개발자 확인용, `main`은 유저가 보는 화면이다(필성 결정). GitHub 기본 브랜치도 `dev`다. 새 PR의 기준 브랜치는 `dev`이고, 워크플로 파일을 바꾸는 PR도 `dev`로 올린다(손으로 누르는 버튼과 정시 워크플로는 기본 브랜치의 파일을 쓴다). «dev를 main으로»(`.github/workflows/promote-dev-to-main.yml`)가 매시 2분에 자동으로 dev를 `main`에 합치고(필성: «자동으로 올라가도록 설정»), 바뀐 게 있으면 Vercel 운영 배포를 바로 부른다. 그래서 dev에 머지된 것은 1시간 안에 유저 화면에 뜬다고 보고한다. main이 dev의 조상이면 앞당기고, 아니면 병합 커밋으로 합치며, 충돌이면 멈춘다. 올리기 전에 그 dev 커밋의 CI(`ci.yml`) 성공을 확인한다(`scripts/check-dev-ci.mjs`, 2027-01-01). 진행 중이면 다음 정시로 미루고, 실패·기록 없음·조회 실패면 멈춘다. 합친 결과가 dev와 `README.md` 말고 다르면 멈춘다. GITHUB_TOKEN 푸시가 못 일으키는 인제스트 워커 배포·README 갱신을 직접 부른다. dev는 저장소 규칙상 PR로만 바뀐다. dev 화면은 합칠 때마다 빌드하지 않는다. 화면 확인이 필요하면 필성에게 Actions의 «dev 미리보기 만들기»(`.github/workflows/dev-preview.yml`)를 눌러 달라고 하고, `brave-new-world-git-dev-kangps7675-6068s-projects.vercel.app`에서 본다.

## 누구에게나 같은 읽기는 엣지에 둔다 (2026-12-21)

화면이 사용자마다 따로 묻는 읽기 경로가 응답을 엣지(Vercel CDN)에 두지 않으면, 사용자가 늘어난 만큼 함수가 돌고 그 함수가 상류를 친다. 응답이 사용자와 상관없는 곳은 엣지에 둔다. 헤더 값은 `src/lib/httpCacheHeaders.ts`의 `CDN_CACHE`에 모은다.
- **등불 사진 뉴스**(`/api/lamp-news`): 주 패키지를 `preferLive`로 읽어 접속마다 RSS를 새로 긁고 번역하고 기사 페이지 og:image까지 다시 받았다. 이제 news-stream 사본(메모리 → D1, 크론이 10분마다 데움)을 먼저 읽고, 사본이 「모으는 중」일 때만 끝까지 긁는다. 고른 결과는 인스턴스 메모리(`lampNewsMemo.ts`)와 엣지에 5분 둔다. 빈 결과는 두지 않는다.
- **속보 계열**(`/api/news-stream`, `/api/market-macro-news`): 브라우저 캐시만 있고 엣지 캐시가 없었다. `Vercel-CDN-Cache-Control`로 엣지에만 20초(유예 20초)를 둔다(`cdnOnlyCacheHeaders`). 브라우저 쪽 `stale-while-revalidate=120`을 엣지가 같이 쓰면 조용하던 뒤 첫 요청이 2분 넘게 묵은 속보를 받으므로 엣지 값은 따로 짧게 잡았다. 「모으는 중」 응답은 엣지에 두지 않는다.
- **속보 사본 읽기 (2026-12-23)**: 운영 `/api/news-stream`이 배포 직후 12분, 그 뒤에도 몇 분마다 빈 「모으는 중」을 냈다. `?live=1`로 새로 긁으면 바로 채워졌고, 폴리마켓 근거 API는 같은 D1 표에서 2분 전 사본을 읽었다. 메모리 사본(90초)이 없는 요청은 D1을 700ms만 기다렸는데, 사본 한 줄(번역 포함 수백 KB)을 읽는 데 그보다 오래 걸린 것으로 보인다(확정은 못 함). 이제 D1 읽기는 첫 응답 예산과 따로 4초(`NEWS_CACHED_READ_BUDGET_MS`)를 기다리고, 그래도 못 읽으면 90초가 지난 메모리 사본(2시간까지)을 지난 사본으로 내려보내고 뒤에서 새로 긁는다. 응답 머리 `X-News-D1: hit|miss|timeout;Nms`가 D1 결과와 걸린 시간을 보여 주므로, 배포 뒤 이 값으로 원인을 확인한다. 응답 뒤 빌드는 Workers `waitUntil` 한도(약 30초) 안에 못 끝나면 끊길 수 있어, 메모리 사본만으로 버티던 구조는 그대로 약하다. #1178 배포 뒤에도 기본 사본(`default:ko`)이 계속 「모으는 중」이라, D1 읽기·쓰기가 삼키던 오류를 `newsD1Diagnostics()`(`d1NewsSnapshots.ts`)로 남긴다. 읽기는 `no_row`·`too_old:<시각>`·`parse_failed`·`error:<문구>`·`hit:<시각>`, 쓰기는 `ok` 또는 `error@snapshot|items:<문구>`와 바이트 수다. 「모으는 중」 응답 본문에만 `diag`로 싣는다(아이솔레이트마다 따로 남는 값이다).
- **속보 아이템 쓰기와 D1 값 상한 (2026-12-23)**: 진단값을 켜 보니 `news_stream_items` 쓰기가 「Failed query: insert …」로 실패하고 있었다. D1은 한 문장에 묶는 값을 100개까지만 받는데 17칸을 40줄씩(680개) 넣었다. 이제 `d1RowsPerInsert(칸 수)`로 한 번에 5줄씩 넣는다. 진단값은 키마다 마지막 쓰기(`writes`)와 빌드 시작·끝(`builds`)을 남기고, 오류는 Drizzle이 감싼 D1 원인(`cause`)을 앞에 둔다. default:ko 사본이 8시간 넘게 안 바뀐 원인은 이 PR 배포 뒤 `builds`·`writes`로 가른다. 배포 뒤(04:12Z) 같은 인스턴스에서 default:ko 빌드가 시작만 있고 40초가 지나도 끝·쓰기 기록이 없었다. 빌드가 끝난 뒤 D1 쓰기를 따로 「응답 뒤 작업」으로 걸어, 20~40초 빌드 뒤에 오는 쓰기가 응답 뒤 시간 한도에 잘린 것으로 본다. 이제 `buildAndCacheOnce`가 D1 쓰기까지 기다리고 끝난다. 크론 데우기(`/api/news-stream/warm`)도 쓰기를 기다린다. 같은 날 04:19Z 진단에서 스냅샷 쓰기는 되고 아이템 쓰기가 「UNIQUE constraint failed: news_stream_items.id」로 깨졌다. 같은 글이 두 피드에서 같은 id로 들어와 목록에 두 번 실렸기 때문이다. `pipeline.ts`가 id로 한 번만 남기고, `flattenItems`도 겹치는 기본 키를 거른다. 빌드는 그 인스턴스에서 66~104초 걸렸다(여러 판이 한 인스턴스에서 같이 돌 때). #1189 배포 뒤(04:33~04:48Z) 패키지 판(geo-trader·frontline-live)은 D1 쓰기가 ok인데 기본 판(default:ko·en)은 계속 too_old였다. 기본 판은 피드가 가장 많아 빌드가 가장 길고, 크론 데우기 요청 하나가 여덟 판을 다 빌드하다 요청 한도에 잘린 것으로 본다(크론 로그는 확인 못 함). 이제 크론 워커(`workers/cron-ingest/src/newsWarm.ts`)가 판마다 `?packages=…&lang=…`로 따로 부르고(기본 한국어 판 먼저, 두 판씩), 앱의 데우기 라우트는 `packages=default`를 기본 판 하나로 읽는다. `NEWS_WARM_URL`에 이미 packages·lang이 있으면 예전처럼 한 번만 부른다. 같은 날 04:48Z geo-trader 아이템 쓰기가 다시 UNIQUE로 깨졌다. 목록 중복은 이미 막았으니, 같은 키를 두 인스턴스가 거의 같이 쓰며 지우기와 넣기가 엇갈린 것으로 본다. 아이템 넣기는 `onConflictDoNothing`으로 이미 있는 줄을 건너뛴다(스냅샷 줄은 먼저 upsert되어 읽기에는 영향이 없었다). 10차 점검(05:42~05:45Z)에서 기본 판 쓰기는 ok로 찍히는데 새 인스턴스가 읽는 사본은 계속 12/22 19:25Z 것이었다. 새 인스턴스가 옛 사본을 읽고 → 뒤 번역 보정(`repairLocalizationInBackground`)이 그 옛 사본을 옮겨 다시 쓰면서 새 빌드가 쓴 사본을 덮은 것으로 본다. 이제 스냅샷 upsert는 `excluded.fetched_at >= fetched_at`일 때만 갈아 끼우고, 쓰기 진단에 쓴 사본의 `payloadFetchedAt`을 남긴다. 분쟁 감시·전선 판은 `feedsForPackages`가 기본 판과 같은 피드를 돌리는데 키만 달라 따로 빌드되다 저장본이 없었다(`conflict-watch:en` no_row). `usesDefaultNewsBuild`/`canonicalNewsPackages`가 경제 피드를 부르지 않는 묶음을 기본 판 키로 접고, 데우기 라우트·크론은 기본 판과 geo-trader만 데운다. 11차 점검에서 한국어 판 제목이 원래 한국어 기사 말고는 원문으로 나왔다. 하루 번역 상한 때문인지 공급자 고장인지 가르려고, `translateWithGuard`가 캐시·번역·상한 거절(`budgetDenied`)·공급자 실패(`providerFailed`)를 세고 뉴스 사본 `translation` 칸에 오늘 쓴 글자 수·상한과 함께 싣는다(인스턴스가 뜬 뒤 누적). 12차 점검에서도 기본 판 저장 ok 2분 뒤 새 인스턴스가 어제 사본을 읽었다(#1195로 안 고쳐짐). 이제 쓰기가 끝나면 같은 키를 다시 읽어 저장된 `fetched_at`이 쓴 사본과 다르면 결과를 `ok verify:stored=…`(또는 `verify:no_row`)로 남기고, 진단값 `backend`에 이 인스턴스가 붙은 D1 경로(Workers 바인딩 `binding`·REST `http`)를 싣는다. 운영 점검: `/api/news-stream?diag=1`은 그 인스턴스의 진단값과, 붙은 데이터베이스에 든 판마다의 `fetched_at`(`stored.keys`, 기사 내용 없음)을 낸다. 크론 데우기 응답의 판마다 `write`에도 쓰기 결과(다시 읽어 확인한 것까지)가 실린다. **원인(2026-12-23 07:20Z 확인):** 운영 인스턴스가 Workers 바인딩이 아니라 REST(`d1Http.ts`)로 붙어 있었고, Next 14가 서버 fetch를 POST까지 데이터 캐시에 담아 같은 SQL·같은 값의 기본 판 읽기가 지난밤 19:25 응답을 16ms 만에 되풀이했다(같은 인스턴스의 다른 질의는 07:19 새 사본을 봄). 그래서 `d1Http.ts`의 질의는 `cache: "no-store"`로 보내고, `getDb`는 OpenNext 문맥(`Symbol.for("__cloudflare-context__")`)에서 바인딩을 먼저 잡으며, 프로덕션에서 REST로 붙은 인스턴스는 다음 호출에 바인딩이 보이면 바인딩으로 옮긴다. REST로 D1을 읽는 새 코드도 데이터 캐시를 끄고 보낼 것. `getDb`는 첫 연결을 인스턴스 안에서 재사용하므로, 바인딩을 못 잡은 인스턴스가 REST로 다른 데이터베이스에 붙었는지 이것으로 가른다.
- **그 밖**: 텔레그램 수집 상태 60초, 동영상 뉴스 120초, 북한 미사일 보도 후보 120초(엣지가 비면 요청마다 Google News RSS 세 곳을 친다).
- **폴링 읽기**: `/api/liveuamap`은 정상 피드만 엣지 10초(유예 20초), `/api/polymarket/track-record` GET은 엣지 60초(유예 120초). 둘 다 내용 지문(ETag)으로 변경 없음을 304로 알린다(아래 「폴링은 바뀐 게 없으면 304로 건너뛴다」).
- 사용자마다 다른 응답(`deviceId`를 받는 반응 수, 사건 파일, 편집자 경로)과 시각이 생명인 경보(공습 Tzeva Adom은 이미 8초)는 이 목록에 넣지 않는다.
- `src/lib/edgeCacheSharedReads.test.ts`와 `src/app/api/lamp-news/route.test.ts`가 지킨다.
- 한계: 실제 엣지 적중률과 함수 호출이 얼마나 줄었는지는 배포 뒤 Vercel 사용량에서 봐야 한다. 이 작업 환경에서는 재지 못했다.

## 같은 읽기 주소는 브라우저에서도 한 번만 (2026-12-25)

실서버 첫 화면 기록에서 `/api/navarea`·`/api/energy-anomalies`·`/api/bgp-routing`·`/api/treasury-auctions`·`/api/polymarket/book` 같은 주소가 한 시점에 두 번 이상 나갔다. 훅마다 자기 모듈 안에 `cachedJson`(키 이름이 서로 달라 다른 훅의 값을 못 봄)이나 맨 `fetch`를 따로 둔 탓이다.
- 클라이언트 공용 JSON 읽기는 `src/lib/clientJsonCache.ts`의 `fetchClientJson(url, { ttlMs })`를 쓴다. 키는 주소 하나이고, 진행 중 요청 합치기와 TTL을 여기서 맡는다. TTL을 주지 않으면 진행 중 요청만 합치고, 실패와 `{ ok: false }`는 기억하지 않는다.
- TTL은 그 데이터의 폴링 주기보다 짧게 준다. 예측시장 호가 5초, 목록 10초, 항행경보·군사훈련 15초, notam·전력·BGP·열점 60초, 공식 원문 15분, 포트워치 10분. 라우트가 `no-store`를 보내므로 브라우저 HTTP 캐시는 쓰이지 않는다.
- 랜딩 막(`[data-landing-covered="true"]`) 아래에서는 지오피드·전선 통제면·NGA 항행경보 폴러를 쉬게 한다. `useLiveGeoFeedPolling`은 `paused` 상태가 첫 커밋 전에 false로 시작하던 틈을 막으려고 effect 안에서 `isLiveGeoFeedPollingPaused()`를 한 번 더 본다. GlobeDashboard의 전선 통제면 5지역과 NGA 항행경보 effect는 `landingCovered`를 의존성으로 둔다.
- `clientJsonCache.test.ts`와 `useLocalizedTextMap.test.ts`(번역 묶음이 끝난 뒤 한 번만 `setMap`), `frontlineClientCache.test.ts`가 이 규칙을 지킨다.
- 한계: 실제 배포 뒤 요청 수가 얼마나 줄었는지는 이 작업 환경에서 재지 못했다. 단위 테스트와 브라우저 기록 대조로만 확인했다.

## 마우스 위치는 대시보드 상태가 아니다 (2026-12-18)

지구본을 돌리고 줌할 때 끊기는 원인 가운데 하나가, 지도 위 마우스 위치(`hoverPointer`)와 그 자리의 위경도(`hoverGlobeCoords`)를 `GlobeDashboard`의 `useState`로 들고 있던 것이었다. 마우스가 움직일 때마다(초당 60~120번) 8천 줄짜리 본문과 훅 75개가 통째로 다시 돌았다. 드래그 중에도 마우스는 움직이므로 돌리는 동안 계속 돌았다.
- 값은 `src/lib/hoverPointerStore.ts`(컴포넌트 밖 저장소)에 두고, 대시보드는 `setHoverPointer`·`setHoverGlobeCoords`로 쓰기만 한다. 읽는 곳은 `src/components/globe/HoverCardLayer.tsx` 하나이고, 호버 카드 계산(`buildHoverCard`)도 거기서 한다. 마우스가 움직이면 이 작은 컴포넌트만 다시 그려진다.
- 위치는 정수 px, 위경도는 0.01도 안쪽 움직임이면 구독자에게 알리지 않는다.
- `hoverPointerStore.test.ts`가 `GlobeDashboard`에 이 둘의 `useState`가 돌아오는 것을 잡는다. 호버 카드가 필요한 새 값은 `HoverCardLayer` 속성으로 넘기고, 마우스 위치처럼 자주 바뀌는 값을 대시보드 상태로 만들지 않는다.
- 한계: 렉이 얼마나 줄었는지는 재지 못했다(코드로 원인만 찾았다). React Profiler로 마우스를 움직이는 동안 `GlobeDashboard` 렌더 횟수가 0에 가까운지 확인해야 한다. 대시보드 상태 194개 중 폴링·카메라 이동(`isCameraMoving`)이 바꾸는 것들은 아직 그대로다.

## 지도가 왜 다시 그려지는지 재는 법 (2026-12-18)

지구본이 끊긴다는 말을 짐작으로 고치지 않으려고, 지도(`MapGlobeView`)가 다시 그려질 때 어떤 속성이 바뀌었는지 세는 도구를 두었다. 코드는 `src/lib/mapRenderProbe.ts`이고 `pausedMapGlobePropsEqual.ts`의 비교 함수가 부른다. 판정 결과는 바꾸지 않는다.
- 쓰는 법: 브라우저 콘솔에서 `window.__CV_MAP_PROBE__ = true`를 입력하고 지구본을 10초쯤 돌린 뒤 `__cvMapProbeReport()`를 입력한다. 다시 그리게 만든 속성 이름과 횟수가 표로 나오고, 비교 횟수와 다시 그린 횟수도 함께 나온다. `__cvMapProbeReset()`으로 처음부터 센다. 켜지 않으면 비교마다 속성 하나를 읽는 비용만 든다.
- 같은 값을 매 렌더 새 객체나 새 함수로 만들어 넘기면 얕은 비교에서 걸린다. 표에서 횟수가 많은 속성이 그런 자리다. 그 속성은 `useMemo`·`useCallback`으로 안정화한다.
- 첫 측정(2026-12-18, 배포 화면, 지구본을 가끔 돌리며 157초): 지도 비교 96번이 전부 다시 그리기로 끝났다. 막는 장치가 한 번도 못 막았다. 다시 그리게 한 속성은 함수 위주(`firmsLat`, `onGlobeClick`, `heatmapColorFn` 등) 70여 개가 96번 모두 바뀌었고, 데이터 속성(`pointsData` 등)도 96번이었다. `selectGlobeMapProps`가 입력(params)이 하나라도 바뀌면 속성 전체를 새로 만들어서 그 안의 함수가 전부 새 함수가 되기 때문이다. 표 아래 칸 `params`는 그 입력 가운데 무엇이 바뀌었는지 센다.
- 표는 두 개가 나온다. 위(`reasons`)는 지도에 내려간 속성, 아래(`params`)는 그것을 새로 만들게 한 `GlobeDashboard` 쪽 입력이다. 고칠 자리는 아래 표에서 횟수가 많은 입력이다.

- 두 번째 측정(2026-12-18, 배포 화면, 181초): 지도 비교 159번이 전부 다시 그리기였다. 아래 표(`params`)에서 8개가 대시보드 렌더 317번 모두 바뀌었다: `configureGlobe`, `conflictZoneFromPath`, `handleGlobeClick`, `handleGlobePointClick`, `handlePathClick`, `handlePolygonClick`(훅 안에서 그냥 `function`으로 선언돼 매 렌더 새 함수), `globeDisplayPoints`, `htmlOverlayMarkers`(`useMemo`인데 안쪽 입력이 불안정). 그 아래로 `conflictClusterRings`·`firmsCombatFireIds`·`firmsDisplayPoints` 84번, `aircraftSymbols`·`createHtmlOverlayElement` 40번, 라이브유에이 클릭 함수 묶음 36번이 이어진다.
- 클릭 처리 함수 넷과 `configureGlobe`는 `src/lib/useStableCallback.ts`로 감쌌다. 겉으로 보이는 함수는 하나이고 부를 때만 최신 함수를 부른다. 이벤트 때만 불리는 함수에만 쓴다. 지도가 결과로 화면을 다시 계산하는 접근자(색·라벨)에 쓰면 바뀐 줄 몰라 화면이 낡는다. `conflictZoneFromPath`는 지도가 경로를 분류하는 데 쓰므로 `useCallback`으로 두고 `conflictZoneByPath`가 바뀔 때만 새로 만든다.
- `useDepsProbe`(`src/lib/useDepsProbe.ts`)는 `useMemo`의 입력 중 무엇이 바뀌었는지를 같은 `params` 표에 `memo:<이름>.<입력>`으로 센다. 지금 `globeDisplayPoints`와 `htmlOverlayMarkers`에 달려 있다. 이 둘의 뿌리를 찾으면 떼어도 된다.
- 세 번째 측정(2026-12-18, #861 배포 뒤): 위 여섯 개는 표에서 사라졌다. 매 렌더 바뀌는 건 `globeDisplayPoints`와 `htmlOverlayMarkers`(561번 중 561번)뿐이었고, `memo:` 줄이 뿌리 넷을 짚었다: `staticGlobePoints`, `airportPortHtmlMarkers`, `landActivityMarkers`, `navalActivityMarkers`(560번). 앞의 둘은 `useGlobeStaticLayers`에 넘기는 `gemShow`를 대시보드가 객체 리터럴로 매번 새로 만들어 `visibleStaticPoints`의 `useMemo`가 매번 다시 돈 탓이다. 뒤의 둘은 레이어가 꺼졌을 때 `: []`로 새 빈 배열을 넘긴 탓이다. `gemShow`는 `useMemo`로, 빈 목록은 모듈 상수 `EMPTY_LIST`로 바꿨다. 입력에 객체 리터럴이나 `[]`를 직접 쓰지 않는다(`stableMapInputs.test.ts`가 이 둘을 지킨다).
- 네 번째 측정(2026-12-18, #861·#862 배포 뒤, 168초): 지도 비교 136번 중 다시 그린 것은 106번(78%)이다. 이전 측정은 전부(100%)였다. 매 렌더 바뀌던 입력은 사라졌다. 남은 가장 큰 몫은 `memo:htmlOverlayMarkers.neptunHtmlMarkers` 82번이었다. 화면에 든 위협만 거르는 `visibleNeptunThreats`가 카메라가 움직일 때마다 내용이 같아도 새 배열이 되어 아래 마커 배열을 통째로 다시 만들었다. `src/lib/useStableArray.ts`가 내용(원소 참조)이 같으면 이전 배열을 돌려주게 했다. 거르는 함수가 원본 객체를 그대로 돌려줄 때만 소용이 있다. 원소를 매번 복사해 만드는 목록에는 쓰지 않는다.
- 그 아래 입력들은 12~20번대이고 실제 데이터가 바뀌는 횟수로 보여 고치지 않았다. 이 수정의 효과는 아래 다섯·여섯 번째 측정에서 쟀다.
- 글꼴 404(2026-12-18): 지도 라벨 6곳(`MapGlobeView`)이 `Open Sans Regular`와 `Arial Unicode MS Regular`를 묶어 요청해서 OpenFreeMap 글리프 서버가 404를 돌려줬다(`Noto Sans Regular`는 200). 한 글꼴로 바꿨다. `osmTiles/style.ts`는 글리프 서버가 `demotiles.maplibre.org`라 Open Sans를 그대로 쓴다. 이 404가 끊김의 원인인지는 재지 못했고, 라벨 글자 모양이 바뀌었는지는 화면으로 보지 못했다.
- 다섯·여섯 번째 측정(2026-12-18, #865 배포 뒤): 다섯 번째(144초)는 배포가 끝나기 전에 시작했을 수 있어 옛 빌드일 수 있다. 여섯 번째(117초)가 새 빌드다. 초당 다시 그린 횟수는 4차 0.63번, 5차 0.53번, 6차 0.33번이고 `neptunHtmlMarkers`는 0.49번, 0.31번, 0.11번이다. 비교 대비 다시 그린 비율은 67%로 4차(78%)와 비슷하다. 비교 횟수 자체가 줄었으므로 비율이 아니라 초당 횟수로 본다. 측정마다 돌린 정도와 시간이 달라 오차가 있다.
- 일곱 번째 측정(2026-12-18, 6차와 같은 빌드, 180초): 지도 비교 197번 중 127번 다시 그렸다. 초당 0.71번으로 6차(0.33번)보다 많은데, 코드가 같으므로 이번에 더 많이 돌리고 줌했기 때문으로 본다. 그래서 두 측정은 비교하지 않는다. 다시 그린 127번 가운데 `conflictClusterRings`·`firmsCombatFireIds`·`firmsDisplayPoints`가 92번, `staticGlobePoints`·`airportPortHtmlMarkers`가 85번 바뀌어 둘이 약 70%를 차지했다.
- 뿌리 둘을 찾아 고쳤다. 앞의 셋은 `useFirmsTheaterDisplayModel`의 `visibleFirmsFires`가 카메라 위치를 입력으로 받아 화면 안 화재 점을 거르는데, 결과가 같아도 카메라가 움직일 때마다 새 배열이 되는 것이 원인이다. 뒤의 둘은 `useGlobeStaticLayers`의 `visibleStaticPoints`가 같은 이유로 새 배열이 되는 것이다(`staticGlobePoints`는 점마다 복사하므로 그 앞에서 감싼다). 둘 다 거르는 함수가 원본 객체를 그대로 돌려주는 것을 코드에서 확인하고 `useStableArray`로 감쌌다. 효과는 이 수정이 배포된 뒤 같은 방법으로 다시 잰다. 공항·항만은 지구본에서 이미 뗐으므로 `airportPortHtmlMarkers`는 이름만 남은 정적 마커 목록이다.
- 측정한 PC는 Intel i3-8145U(코어 2개, 스레드 4개), RAM 8GB, UHD 620이다. `deviceFitsExtras()`가 약한 기기로 잡는 사양이고, 측정 때 초경량 모드가 켜져 있었을 가능성이 높다(켰는지는 확인하지 못했다). 필성은 이 PC에서 잘 돌아간다고 했다. 초경량을 해제하면 이미지가 안 뜨고 지연이 심해서, 초경량 모드(자동 전환과 레이어 패널 토글)는 그대로 둔다. 끊김이 줄었는지는 프레임으로 재지 못했고 체감 말씀만 있다. 2026-12-18에 해제 때 지도·레이어가 다시 만들어지던 원인들을 아래 「Ultra-Lite를 꺼도 지도를 다시 만들지 않는다」대로 고쳤다. 실제 필성 PC에서 나아졌는지는 아직 못 봤다.

## 인프라 선은 소스에 한 번 올리고 켜고 끄기만 한다 (2026-12-27, 필성 지시)

해협 주변 케이블·파이프라인 같은 선 층을 더 촘촘하게 깔기 전에, 선이 많아져도 지도가 다시 그려지지 않는 틀부터 만들었다(필성: 「무조건 재랜더링 꽉 막는 방향으로」). 이 PR은 틀만 있고 지도에는 아직 연결하지 않았다. 연결은 호르무즈 한 곳 시범부터 하고, 그때 데이터·출처·확인일을 같이 붙인다(준비 중).
- **순수 계산(`src/lib/staticLineLayer.ts`)**: `buildStaticLineFc`가 `public/data/lite/*.json.gz`와 같은 줄 모양(`{ i, n, k, p }`, `p`는 [경도, 위도])을 GeoJSON으로 바꾼다. 날짜변경선을 넘는 선은 끊고, 점이 하나뿐이거나 좌표가 깨진 줄은 선으로 만들지 않는다. `createStaticLineController`가 소스 하나와 레이어 둘(번짐 `-glow`, 중심선 `-core`)을 붙이고, 켜고 끄는 일은 `visibility`만 바꾼다. 같은 값이면 지도를 건드리지 않고, 스타일을 다시 읽어 사라졌을 때만 같은 데이터로 다시 붙인다. `loadStaticLines`는 주소당 한 번만 받고 실패는 기억하지 않는다.
- **컴포넌트(`src/components/globe/StaticLineLayer.tsx`)**: 화면에는 아무것도 그리지 않는다. props는 문자열·불리언 다섯 개뿐이라 부모가 렌더마다 새 객체를 만들어 넘길 수 없다. react-map-gl의 `<Source>`·`<Layer>`를 쓰지 않고(부모 렌더마다 스타일과 비교한다) 지도 API를 직접 부른다. 꺼져 있는 동안에는 받지 않고, 처음 켜질 때 한 번 받는다.
- **자료 주의**: 저장소의 라이트 파일은 `.json.gz`라 브라우저가 바로 읽지 못한다. 이 컴포넌트는 압축하지 않은 평범한 JSON 주소를 받는다. 라이트 파일은 선 하나가 평균 14~25점이고(케이블 80개 2,007점, 가스 700개 13,699점, 석유 400개 7,426점, 해저 파이프 256개 3,681점) 실제 해저케이블 수에 크게 못 미쳐서 곡선이 꺾여 보일 것이다. 층은 「새 기능·레이어 추가 기준」대로 계속 꺼 둔다.
- **테스트**: `staticLineLayer.test.ts`(날짜변경선·깨진 줄·라이트 케이블 자료 읽기, 100번 켜고 꺼도 소스·레이어를 다시 만들지 않음, 같은 값 무동작, 스타일 재로드 뒤 복구, dispose, 요청 합치기, 컴포넌트가 `useState`·`Source`·`Layer` 없이 원시 props만 받는 것).
- **한계**: 화면을 보지 못했고(샌드박스에 WebGL이 없다) 지도 실제 연결은 아직 없다. 번짐 폭·불투명도·줌 시작점은 시작값이다. 점 수가 늘면 `geojson-vt`의 `tolerance`(지금 0.5)와 줌별 타일 나누기를 다시 봐야 하고 재 보지 못했다.

## 가만히 있는 지도의 맥동은 약한 기기에서 멈춘다 (2026-12-18)

지구본을 건드리지 않아도 지도가 계속 다시 그려지는 원인 셋을 찾았다. 속보 네온(120ms마다), FIRMS 불꽃(125ms마다), 공습 불꽃(90ms마다)이 `setPaintProperty`로 색만 바꾸는데, 한 번 칠할 때마다 지도 전체가 다시 그려져서 합치면 초당 25번쯤 된다. 코드는 `MapGlobeView`의 `idlePulseOk`(초경량이 아니고 `deviceFitsExtras()`가 true일 때만 켜짐)다. 초경량·약한 기기에서는 세 맥동을 멈추고 아이콘은 정지한 채로 보인다.
- 일반 기기에서는 그대로 돈다. 이 값이 프레임에 얼마나 영향을 주는지는 재지 못했다(클라우드 브라우저에 WebGL이 없다). 필성 PC에서 초경량을 켠 채 Chrome 성능 기록으로 확인해야 한다.
- `idlePulseGate.test.ts`가 세 효과의 의존성에서 이 값이 빠지는 것을 잡는다.
- 같은 게이트를 중국 도련선 점선 흐름과 미사일 사거리 점선(둘 다 100ms)에도 붙였다. 틱마다 `isLayerVisible`로 레이어가 실제로 보이는지 확인한다. 도시 불빛·야경 불투명도 갱신은 `src/lib/paintCache.ts`로 이전에 넣은 값과 같으면 `setPaintProperty`를 건너뛴다.

## 폴링 응답은 내용이 같으면 state를 덮어쓰지 않는다 (2026-12-18)

15초·150초·180초·300초 폴러가 응답 내용이 그대로여도 새 JSON 객체와 배열로 state를 바꿨다. 그러면 `GlobeDashboard`와 `MapGlobeView`가 다시 돌고 GeoJSON을 다시 만든다. 비교 헬퍼는 `src/lib/pollingDedupe.ts`에 두고 각 폴러가 쓴다.
- 비교할 때 `fetchedAt`처럼 매번 달라지는 시각 필드는 뺀다. 빈 목록은 모듈 상수 `EMPTY`를 같이 쓴다.
- LiveUA 15초, Tzeva Adom, NewFeeds 이란, news-stream 150초, NGA·NewFeeds 인라인 폴러, 우크라이나 통제면, FIRMS·UKMTO·NAVAREA·군사훈련, 폴리마켓 뉴스 연결 목록이 내용 비교를 거친다. 숨은 탭에서는 `visibleInterval`이나 `document.hidden`으로 폴링을 건너뛴다.
- Tzeva·NewFeeds 레이어가 꺼져 있으면 파생 점 목록이 모듈 상수의 빈 배열을 돌려줘 대시보드 쪽으로 전파되지 않는다. 자동 경보로 레이어를 켜는 백그라운드 폴링은 그대로 둔다.
- FIRMS는 카메라 위치를 ref로 읽어 이동할 때마다 인터벌이 해제·재등록되지 않게 했고, 데이터가 한 번 온 뒤에는 폴링 때 loading을 왕복하지 않는다.
- 수신함 「새 속보」 수는 1분마다 다시 세지 않고 30분 창을 넘기는 시각에만 다시 센다.
- `pollingDedupe.test.ts`·`paintCache.test.ts`·`idlePulseGate.test.ts`·`pollingDedupeWiring.test.ts`가 비교 규칙과 각 훅의 연결을 지킨다. 실제 화면에서 렌더 횟수가 얼마나 줄었는지는 재지 못했다.

## 폴링은 바뀐 게 없으면 304로 건너뛴다 (2026-12-21)

위 「폴링 응답은 내용이 같으면 state를 덮어쓰지 않는다」로 참조와 재렌더는 줄였지만, 15초·30초 폴러는 여전히 응답을 받아 JSON을 매번 파싱했다. 이제 응답 본문의 내용 지문을 ETag로 붙이고, 브라우저가 `If-None-Match`로 그 지문을 보내면 304로 본문 없이 답한다.
- 내용 지문: `src/lib/pollingEtag.ts` — 최상위 키 순서를 무시하고 `stableStringify`한 문자열로 만든다. `fetchedAt`·`budget`처럼 응답마다 달라지는 껍데기는 `omitKeys`로 뺀다. `jsonWithContentEtag(request, payload, { headers, omitKeys })`가 ETag를 붙이고, `If-None-Match`가 맞으면 본문 없는 304(같은 Cache-Control 포함)를 돌려준다.
- 클라이언트: `src/lib/conditionalPolling.ts`의 `fetchJsonIfChanged(url, { etag })` — 지난 ETag를 보내고 304면 `{ changed: false }`로 끝내 JSON 파싱·state 갱신·리렌더를 통째로 건너뛴다. 엣지·프록시가 304 대신 같은 ETag의 200을 주면 본문을 읽지 않고 취소한다. ETag는 훅 인스턴스의 ref가 들고 있다(전역 캐시 아님 — 다시 마운트됐을 때 304만 받고 빈 화면이 남지 않게).
- 붙인 곳: `/api/liveuamap`, `/api/telegram-alerts`, `/api/telegram-alerts/status`, `/api/tzeva-adom`, `/api/newfeeds-attacks`, `/api/polymarket/track-record` GET. 훅은 `useLiveuaObserveFeed`와 `useLiveOsintPolling`(Tzeva·NewFeeds·텔레그램 속보·수집 상태).
- 텔레그램 속보는 `setTelegramAlerts(payload.alerts ?? [])`로 30초마다 새 배열을 넣고 있었다. 내용이 같으면 이전 배열을 유지한다(`sameContent`). `syncTelegramEmbed`가 2분마다 상태를 `loading`으로 되돌리던 것도 `idle`일 때만으로 바꿨다.
- 엣지 캐시: `/api/liveuamap`은 정상 피드만 10초(유예 20초), `/api/polymarket/track-record` GET은 60초(유예 120초) 둔다(`CDN_CACHE.liveuamap`·`CDN_CACHE.trackRecord`). 실패·빈 응답은 두지 않는다. 나머지 폴링 라우트는 이미 `s-maxage`/`CDN_CACHE`가 있었고, 클라이언트 코드가 외부 호스트를 직접 부르는 곳은 없다.
- 기존 폴링 주기는 그대로다: LiveUA 15초, Tzeva 15초, 텔레그램 속보 30초·수집 상태 120초, NewFeeds 5분. 숨은 탭에서는 `visibleInterval`이 멈춘다.
- `pollingEtag.test.ts`, `conditionalPolling.test.ts`, 각 라우트의 `route.test.ts`, `pollingDedupeWiring.test.ts`가 지킨다.
- 한계: 실제로 304가 얼마나 돌아오는지(엣지가 조건부 요청을 처리하는 방식 포함)는 배포 뒤에 확인하지 못했다. 테스트는 라우트 핸들러와 클라이언트 헬퍼 단위로만 돌렸다.

## 저사양·모바일 첫 진입은 보조 레이어를 내리고 시작한다 (2026-12-21)

초경량(Ultra-Lite) 자동 전환·Compact 프리셋·렌더 단계 경량화는 이미 있었다. 남은 자리는 첫 화면 히어로에 들어 있던 장식·참조 레이어였다.
- `LOW_SPEC_FIRST_VISIT_OFF`(`src/lib/firstScreenLayers.ts`): 해·달 장식(`showCelestial`), 구름, 밤 쪽 폭발 섬광(`showStrikeFlash`), 도시 이름, 항행경보 빗금(`showMilitaryWarningZones`), 군사훈련 구역(`showMilitaryExercises`), CRINK 축(`showAxisNetwork`).
- 적용: `firstVisitLayerPrefs`(저장된 layerPrefs가 없을 때만 — `readFirstVisitDevice()`가 코어 4개 이하·메모리 4GB 이하 또는 `data-compact`/Compact 미디어쿼리(폭 768px 이하·터치 1024px 이하)일 때), `buildDomainOverviewPrefs`의 `ultraLite` 경로(초경량·Compact 첫 화면), `buildCompactPrefs`(모바일 Compact 칩 프리셋).
- `ULTRA_LITE_FORCE_OFF`에 `showCelestial`을 추가했다(캔버스 오버레이와 자체 타이머를 돌린다). 첫 진입 기본값이라 사용자가 레이어 패널에서 켜면 저장되어 유지된다.
- 저장된 `layerPrefs`에는 적용하지 않는다. `lowSpecFirstVisitLayers.test.ts`가 지킨다.

## GDELT 위치 핀을 symbol 레이어로 옮긴다 (2026-12-21)

남아 있던 가장 큰 HTML `<Marker>` 묶음인 GDELT 위치 태그(최대 100)·티어 핀(최대 64)을 `src/lib/gdeltPinSymbols.ts`의 symbol 레이어(`gdelt-pins`)로 옮겼다. 아이콘은 16종(티어 4 × 최신 2 × 링 2)을 `locationPinSvg`로 한 번 굽는다. 호버·클릭은 지도 픽킹(`queryRenderedFeatures`)이 찾은 핀을 `onGdeltPinHover`/`onGdeltPinClick`으로 넘겨 기존과 같은 동작(호버 미리보기·좌표로 인텔 열기)을 한다.
- `useGlobeOverlayModel`의 `htmlOverlayMarkers`에서 `globePoints`·`gdeltTagHtmlMarkers`를 뺐다 — 다시 넣지 말 것.
- 항공기·AIS symbol 레이어 id가 상위 `interactiveLayerIds` 목록에 빠져 픽킹이 안 되던 것도 `MapGlobeView`에서 함께 채웠다.
- 아직 HTML `<Marker>`로 남은 것: 뉴스 네온(최대 72), 충돌 이벤트(최대 64), 정적 인프라(최대 72), 텔레그램 네온(36), 군사훈련·해상·육상 활동·함선 이동·리프워치·전략 자세 등 소규모 단위. 사상자 HTML 마커는 지금 빈 목록이다.
- `gdeltPinSymbols.test.ts`가 모델·아이콘 등록·배선을 지킨다. 화면에서 아이콘 크기·호버를 직접 보지는 못했다.

## 끝난 훈련은 지구본에서 자동으로 내린다 (2026-12-25, 필성 지시)

군사 훈련(`showMilitaryExercises`)과 훈련 통제구역(`showMilitaryWarningZones`)은 끝나는 날이 지나면 지구본에서 빠진다. 새로 들어온 것, 직접 정리한 것(`exerciseBriefs.ts`), D1에 있던 것, 해협 신호의 것을 가리지 않는다.
- **판별**: `src/lib/exerciseEnded.ts`. 날짜만 적힌 끝(`2026-12-24`)은 그 날 UTC 끝까지 진행 중이고, 시각이 적힌 끝은 그 시각이 지나면 끝이다. 통제구역은 취소 시각이 지났으면 끝이고, 종료 시각만 지난 경우는 날마다 반복하는 일정 표시가 없을 때만 끝으로 본다.
- **끝나는 날을 모르면 내리지 않는다**: 일정이 안 적혔다는 것이 끝났다는 뜻은 아니다. 뉴스에서 뽑은 훈련은 끝나는 날이 비어 있어 이 규칙으로는 안 내려간다. 그쪽은 기사가 14일 창을 벗어나면 서버 목록에서 빠진다.
- **어디서 거르나**: 서버 `GET /api/military-exercises`(기본)가 끝난 훈련을 빼고(`?all=1`은 지난 기록까지), 화면은 `useEpisodePostureOverlays`가 10분마다 기준 시각을 한 칸씩 넘겨 켜 둔 채로 끝난 훈련도 새로고침 없이 내린다. 일반 항행경보 쪽에서는 끝난 구역에 묶인 피처를 계속 가려, 훈련 구역이 일반 경보로 되살아나지 않는다.
- **한계**: 반복 일정이 있는 통제구역은 종료 시각만으로 내리지 않는다. 훈련 구역이 사라지는 모습은 화면으로 못 봤고 단위 테스트로만 확인했다. 10분 간격은 시작값이다.

## 새 훈련이 지구본에 뜨기까지의 지연 (2026-12-25, 필성 지시)

`/api/military-exercises`는 새 훈련을 뉴스·공식 문서 피드에서 찾는다. 지연은 네 겹이 쌓여 최악 15분쯤이었다: 엣지 캐시 120초, 인스턴스 후보 캐시 10분, 피드 fetch의 Next 데이터 캐시 300초, 화면 폴링 3분. 이제 엣지 30초(유예 60초), 인스턴스 3분, 피드 fetch 60초, 화면 90초다. 최악은 6분쯤이다.
- 비용: 피드는 구글 뉴스 RSS 11곳이라 호출 요금은 없지만, 인스턴스마다 3분에 한 번 11곳을 받는다. 화면 폴링은 엣지가 30초 응답을 쥐고 있어 사용자가 늘어도 함수는 30초에 한 번만 돈다.
- 한계: 구글 뉴스 RSS가 기사를 올리는 시간은 우리가 줄일 수 없다. 숫자는 모두 시작값이고 운영에서 재 보지 못했다.

## VIINA 최근 72시간 사건 점 (2026-12-25, 필성 지시)

전선(`showUkraineControl`)을 켜면 VIINA가 보도한 공습·포격·드론·교전 같은 사건이 지구본에 점으로 찍힌다. 별도 레이어 스위치는 없고 전선 스위치를 따른다.
- **기간과 색**: 자료가 닿은 마지막 날부터 3일이다. VIINA의 날짜는 보도일이라 시각은 모르고 하루 단위다. 그래서 「72시간」은 마지막 날을 포함한 3일이다. 마지막 날은 빨강(`#ff2a2a`), 하루 전은 주황, 이틀 전은 옅은 노랑이다. 색·크기·불투명도는 화면으로 못 본 시작값이다.
- **자료**: `src/lib/ukraineEvents/recentDots.ts`가 월별 격자(R2 `viina/ukraine-events/grid/`, 하루 한 번 갱신)에서 뽑는다. 위치가 주·군 단위로 뭉개진 줄(`precise`가 아님)과 유형 표시가 없는 줄은 뺀다. 점 상한은 1,500개(시작값)이고 넘으면 새 날·기사 많은 순으로 남긴다.
- **오늘 사건이 아닐 수 있다**: 마지막 날은 오늘이 아니라 자료가 닿은 날이다. VIINA가 며칠 늦으면 점도 그만큼 묵은 것이다. 화면에 자료 기준일을 적는 줄은 아직 없다.
- **정책**: 사건 목록은 공개 API로 내지 않는다. 새 경로 `GET /api/render/ukraine-events`는 `ukraine-control`처럼 렌더 세션 쿠키와 same-origin 게이트(`assertViinaRenderAccess`)를 통과한 화면에만 답한다. 응답에는 좌표·날짜·유형·기사 수만 있고 기사 제목·주소·본문은 없다. 단, 「사건 목록 원본은 어디에도 싣지 않는다」던 사건 지도 PNG 방침보다 한 걸음 나간 것이다(`docs/copyright-checklist.md`는 이벤트 마커 표시를 허용한다). 유료화 전 법률 자문 때 이 경로를 같이 본다.
- **코드**: `src/lib/viinaEventDots.ts`(색·GeoJSON), `src/lib/useViinaEventDots.ts`(30분마다 읽음), `MapGlobeView`의 circle 레이어 `viina-event-dots`. 테스트는 `recentDots.test.ts`·`viinaEventDots.test.ts`다.
- **콜아웃**: 마지막 날(빨강) 점에만 「공습 · 기사 4건」 같은 글이 점 옆에 붙는다. 줌 6부터 뜨고 겹치면 기사 많은 쪽이 남는다(`viina-event-dots-callout`).
- **재호출**: 화면은 앞 요청이 끝나기 전에는 다시 부르지 않고, 숨은 탭에서는 건너뛴다. 실패하면 2분부터 두 배씩 늘려(상한 30분) 다시 묻고, 못 받은 동안은 마지막 점을 그대로 둔다. 404(자료 없음)는 오류로 세지 않는다. 서버는 동시 요청을 R2 한 번 읽기로 합치고, 자료가 없을 때도 2분은 다시 읽지 않는다. 렌더 세션 발급이 한 번 실패해도 그 결과를 기억하지 않아 다음 시도에 다시 받는다(`viinaPrefetch.ts`). 숫자는 시작값이다.
- **시간 초과 막기 (2027-01-02)**: 이 경로가 3시간에 93번 300초를 다 채우고 끊겼다. R2 REST 읽기(`readR2Object`)에 시한이 없었고, 동시 요청을 합치는 약속(`inflight`)이 한 번 멈추면 같은 인스턴스의 다음 요청이 전부 그 약속을 기다렸다. 지금은 R2 한 번에 15초(`UKRAINE_R2_READ_TIMEOUT_MS`, 본문까지), 읽기 전체 20초, 함수 상한 30초(`maxDuration`)다. 시한이 지나면 약속을 버리고 2분은 다시 기다리지 않는다. 그동안은 24시간 안의 마지막 좋은 값을 `X-Viina-Stale: 1`로 내주고, 그것도 없으면 502다. 달 하나만 못 읽은 값은 2분만 기억한다. 두 달 격자는 한꺼번에 읽는다. `readR2Object`의 시한은 선택(`timeoutMs`)이라 공식 문서 PDF 스트림은 예전처럼 시한 없이 읽는다. 왜 R2 응답이 멈췄는지는 로그에 남지 않아 모른다. 이제 `[render/ukraine-events]`·`ukraine events:` 경고로 남는다.
- **한계**: 클릭·호버는 없다. 범례도 아직 없다. 샌드박스에 WebGL이 없어 지구본 위 모습은 못 봤다. R2에 격자가 실제로 올라와 있고 Vercel에 R2 읽기 키가 있는지는 배포 뒤 이 경로가 404를 주는지로 확인해야 한다.

## VIINA 72시간 재생 (2026-12-26, 필성 지시)

전선(`showUkraineControl`)이 켜져 점이 있을 때, 지구본 아래 칩 줄의 「72시간 재생」 단추(`data-viina-replay-button`)를 누르면 사흘치 점이 오래된 날부터 하루씩 터진다. 날마다 2.6초이고 마지막 날 뒤에 0.7초 머문다(시작값). 끝나면 평소 페인트로 돌아간다. 중지 단추는 화면 위쪽 표시줄에 있다.
- **방식**: 점 자료는 그대로 두고 점 레이어의 페인트 식에 지금 시각을 넣어 프레임마다 다시 칠한다(`ViinaReplayController`, 30ms 간격). 점마다 `rt`(재생 시작에서 터지기까지의 ms)와 `ring`(날마다 앞쪽 60개에 1)을 `buildViinaDotGeoJson`이 달아 둔다. 터지는 순간 흰색으로 4배쯤 커졌다가 0.5초에 가라앉고, ring이 1인 점 둘레로 링이 번진다. 계산은 `src/lib/viinaReplay.ts`, 상태는 `viinaReplayStore.ts`(프레임마다 대시보드가 다시 그려지지 않게 컴포넌트 밖), 표시줄은 `ViinaReplayHud.tsx`다.
- **말하는 범위**: VIINA의 날짜는 보도일이라 하루 안의 순서를 모른다. 같은 날 점은 좌표로 정한 고정 난수 순서로 터진다. 이 순서는 사건의 선후가 아니고, 표시줄에도 「날짜 단위 자료라 하루 안의 순서는 알 수 없습니다」를 적는다. 재생이 보여 주는 것은 날짜 순서와 하루치 규모까지다.
- **모션 줄이기**: 흰 번쩍임·커짐·링이 빠지고 점이 날짜별로 나타나기만 한다. 숨은 탭에서는 시계가 멈췄다가 돌아오면 이어 간다.
- **한계**: 화면을 보지 못했다(샌드박스에 WebGL이 없고 PR 브랜치에는 미리보기가 없다). 길이·크기·링 반경·점 1,500개를 30ms마다 다시 칠하는 비용은 모두 시작값이고 재지 못했다. 약한 기기에서 끊기면 간격이나 `ring` 수부터 줄인다. 소리는 넣지 않았다.

## 사건 파일의 판정 이력 (2026-12-18)

사건 파일 페이지(`/case/[id]`)에 「판정이 바뀐 기록」 구간을 달았다. 판정은 근거에서 나오고(`computeClaimVerdict`), 근거가 붙거나 빠질 때마다 `case_revisions`에 그때의 사건 파일 전체가 추가로 남는다. 이 구간은 그 스냅샷을 앞뒤로 비교해 전체 판정이 바뀐 자리만 보인다. 새로 저장하는 값은 없다.
- 계산은 `src/lib/caseFile/verdictHistory.ts`의 `buildVerdictHistory`다. 단계마다 직전 단계와 비교해 새로 붙은 근거(출처 종류·역할·강도·보여 주는 것)와 빠진 근거 개수를 적는다. 판정이 안 바뀐 수정에서 붙은 근거는 다음 단계에 합쳐 잡힌다(테스트가 지킨다).
- 맨 위 한 줄에 처음 기록에서 「확인」까지 걸린 시간과 「확인」에서 내려간 횟수를 적는다. 「확인」에 못 이르렀으면 그렇다고 적고 시간을 짓지 않는다. 판정을 못 읽는 수정 기록은 건너뛰고 건수를 밝힌다.
- 편집자 override는 전체 판정(`caseFile.verdict`)에 들어간 값을 그대로 읽는다. override만 바뀐 수정도 판정이 달라지면 단계로 잡힌다.
- 한계: 사건 파일은 `CASE_EDITOR_SECRET`을 가진 편집자가 만든 것만 있어서 이 이력도 그 사건에만 쌓인다. 피드의 속보 전체에는 이력이 없다. 실제 D1의 수정 기록으로는 확인하지 못했고 테스트용 스냅샷으로만 돌렸다. 화면 모습도 못 봤다.

## Ultra-Lite를 꺼도 지도를 다시 만들지 않는다 (2026-12-18)

Ultra-Lite를 끌 때 지도가 다시 그려지고 레이어와 소스가 붙었다 떨어지던 자리를 걷어냈다. 켜는 동작과 보이는 모습은 그대로다.
- **대시보드 한 번 더 그리기**: `handleUltraLiteToggle`이 끌 때 바뀌는 값이 없어도 `applyLayerPrefs`를 불러 `applyGeneration`이 올라갔다. 레이어 설정이 이미 같으면 건너뛴다(`layerPrefsEqual`, `layerPrefsForUltraLiteToggle`).
- **지도 속성 전체 재생성**: `selectGlobeMapProps`가 `ultraLite`만 바뀌어도 접근자·콜백 100여 개를 새로 만들었다. 나머지 입력이 같으면 지난 props를 그대로 두고 `ultraLite`만 바꾼다. `mapRenderProbe`에는 `ultraLite` 한 건으로 센다.
- **캔버스 크기 다시 잡기**: `setPixelRatio`가 캔버스를 지우고 다시 그렸다. 픽셀 비율 상한은 지도가 처음 뜰 때 한 번만 맞추고 토글 때는 바꾸지 않는다.
- **레이어·소스 붙였다 떼기**: 밤하늘·공습 섬광·야경·도시 불빛·3D 건물을 조건부로 마운트하지 않고 늘 붙여 둔 채 `visibility`와 받는 파일만 바꾼다. 야경의 작은 도로 파일(`roadsMinor`)은 초경량에서 빈 FeatureCollection을 쓰고 끌 때 주소로 바꾼다.
- **겹쳐 도는 효과**: 밤 음영 효과 의존성에서 `ultraLite`를 뺐다. 토글 전용 효과는 산맥 음영 과장·지형 과장·저줌 위성 바탕 셋만 제자리에서 맞춘다. `applyBasemapTerrain`, `applyBasemapHillshade`, `applyBasemapSatelliteImagery`는 같은 설정이면 다시 칠하거나 `setTerrain`을 부르지 않는다. `applyNightSide`는 레이어가 이미 국경선 바로 앞이면 `moveLayer`를 건너뛴다.
- `useUltraLiteAutoOffer`는 `onApply` 참조가 바뀔 때마다 FPS 측정을 중단하고 다시 시작하지 않도록 콜백을 ref로 읽는다. 야경 불빛 세기 효과는 Ultra-Lite에서 숨긴 레이어를 건드리지 않고, 끄는 순간 보이게 된 레이어의 세기를 바로 맞춘다.
- 회귀 검사: `src/lib/ultraLiteOffStability.test.ts`, `ultraLiteMode.test.ts`, `useGlobeMapGlobeProps.test.ts`, `basemapMode.ocean.test.ts`, `basemapMode.satellite.test.ts`, `nightSideLayer.test.ts`.
- 한계: 실제 브라우저에서 토글 화면과 프레임은 보지 못했다(샌드박스에 WebGL이 없다). 맥동 셋(`idlePulseOk`)은 초경량을 끄면 다시 돌기 시작하며 이번 변경 대상이 아니다.

## 진영색 한 번에 켜고 끄기 (2026-12-18)

레이어 패널 「군사」 맨 위에 「진영색」 체크박스를 달았다(`showFactionColors`, 기본 켜짐, 위쪽 고정). 끄면 진영 면(축 허브·위성국, 동맹 블록)과 전선 통제면(`showUkraineControl`)이 함께 사라진다.
- 개별 설정(`showAlliedBlocs` 등)은 건드리지 않는다. `GlobeDashboard`가 설정값과 마스터를 곱한 실효값만 아래로 내리므로, 다시 켜면 끄기 전 상태 그대로 돌아온다.
- 허브·위성국 면은 전에 설정 게이트가 없어 늘 그려졌다. 이제 마스터가 끄면 `useBlocPolygonLayers`가 빈 면을 돌려주고, 클릭 대상 목록에서도 빠진다.
- 전선 통제면은 `showUkraineControl`이 VIINA·해칭·수집까지 같이 묶고 있어, 끄면 그 계산도 같이 멈춘다.
- 레이어 칸 수에 세지 않는다(`CAP_EXEMPT_KEYS`). 첫 화면 레이어 수 테스트도 이 키를 세지 않는다.
- 경제·물류·항적 모드에는 진영 면이 없어 이 체크박스가 아무 효과가 없다. 그래서 지정학(`conflict`) 모드 패널에서만 보인다(`modes: ["conflict"]`).
- 지경학 진영(`showGeoEconBlocs`, 서방·반서방·비동맹·혼합 국가 면)은 같은 날 코드째 지웠다(필성 지시: 남는 건 지정학). 레이어 항목, 설정 키, 지도 소스·레이어, 호버, `geoeconBlocCountryPolygons.ts`와 굽는 스크립트가 없다. 저장된 설정에 이 키가 남아 있어도 읽지 않는다. 경제 화면(`isEconomyViewer`)에는 이제 진영 면이 없다.
- 한계: 화면에서 눌러 보지 못했다. 테스트(`factionColorsSwitch.test.ts`)는 연결만 지킨다.

## 항모 위치는 트래커에 안 나온 함을 믿지 않는다 (2026-12-30, 필성 「항모 위치 완벽하지 않은 듯」)

USNI 주간 트래커는 배치 중인 함만 싣는다. 그래서 자동 갱신(`buildCarrierSnapshot`)은 실린 함만 고치고, 안 실린 함은 시드의 옛 좌표가 그대로 남았다. 12/30에 확인한 어긋남은 셋이다: 링컨(태국 레암차방 → 12/12 브레머턴 새 모항, DPIA), 니미츠(브레머턴 → 7/9 노퍽, 2027년 3월까지 연장), 포드(노퍽 모항 → 7/7 노퍽 해군조선소 PIA). 시드를 근거 URL·기준일과 함께 고쳤다.
- **트래커에 없는 배치 중 함**: 가장 새 트래커 본문(1,500자 이상)에 함번·함명이 없고, 배치 중(`deployed`)이며, 그 함의 `asOf`가 트래커 발행일보다 앞서면 `trackerAbsentAsOf`(발행일)를 단다(`markTrackerAbsent`). 트래커에 한 척도 안 잡히거나 본문이 짧으면 읽기 실패로 보고 아무것도 달지 않는다. 다시 트래커에 나오면 지운다.
- **화면**: 미 항모는 근거가 10일을 넘기거나(`US_CARRIER_EVIDENCE_STALE_DAYS`, 외국 함정은 30일 그대로) `trackerAbsentAsOf`가 있으면 마커를 옅게(opacity 0.55) 그리고 툴팁·호버·모달에 「n일 전 확인」 또는 「YYYY-MM-DD USNI 트래커에 없음 · 배치가 끝났을 수 있음 · 위치 미확인」을 적는다. 좌표는 지우지 않는다.
- cron 워커의 항모 확인 간격은 3시간에서 1시간으로 줄였다(`US_CARRIERS_POLL_MIN_INTERVAL_MINUTES`로 바꾼다).
- 한계: 트래커가 안 싣는 함의 위치는 여전히 공개 보도로 사람이 시드에 넣어야 한다(링컨·니미츠·포드처럼). 자동으로는 「위치 미확인」까지만 한다. 이 환경에서 화면은 못 봤고, USNI 12/28 원문(실린 함: 조지 워싱턴 요코스카, 부시·루스벨트 아라비아해)은 웹에서 읽었다. 칼 빈슨·트루먼·스테니스·레이건·아이젠하워의 현재 위치는 확인하지 못해 시드 그대로다.

## 첫 화면은 네 전장만, 확대하면 나머지도 (2026-12-26, 필성 지시)

속보 첫 화면의 전장 핀은 우크라이나(흑해 포함)·중동(이란·레바논·시리아)·대만·한반도 네 곳만 켠다(`FIRST_SCREEN_FOUR_THEATERS`, `firstScreenLayers.ts`). 남중국해·쿠릴·발트·일본·캅카스·중앙아시아 핀은 `FIRST_SCREEN_BREAKING_OFF`에 넣어 기본 OFF로 내렸다. 지운 것이 아니라 레이어 서랍에서 켤 수 있고, 저장된 사용자 선택과 재방문 병합 기준(`DEFAULT_LAYER_PREFS`)은 그대로다. 해운 연재 패키지(`FIRST_SCREEN_MARITIME_ON`)는 해협과 닿은 남중국해·흑해를 쓰므로 건드리지 않았다.
- **확대하면 나머지도 보인다**: `globeLodTier`가 `regional`·`near`·`village`이면 전장 필터를 풀어 모든 전장의 핀을 보여 준다(`src/lib/conflictTheaterZoom.ts`의 `theatersForZoom`, `useIncidentMarkers`가 호출). 핀은 화면 안 것만 그리므로 지구 전체를 볼 때는 늘지 않는다. 이 해제는 서랍에서 직접 꺼 둔 전장에도 적용된다. 기본값과 사용자가 끈 값을 가르는 칸이 없다.
- **이번에 하지 않은 것**: 열점·훈련 구역·구름·군 지휘부 같은 다른 층을 확대할 때만 나오게 하는 일은 하지 않았다. 열점(`showFirmsFires`)은 랜딩이 약속한 층이라 테스트가 켜져 있음을 지키고, 훈련 구역은 2026-12-19 결정으로 기본 표시다. 다른 층은 별도 결정 뒤에 한 층씩 옮긴다.
- **재렌더 방지 (2026-12-26)**: `theatersForZoom`은 전장 전체 집합을 목록마다 한 번만 만들어 같은 참조로 돌려준다. 해제 계산은 `conflictEventMarkers` `useMemo` 안에서 한 번만 부르고, 그 `useMemo` 입력에는 `globeLod.tier`만 쓴다. `conflictTheaterZoom.test.ts`가 둘을 지킨다. 렌더 횟수를 프로파일러로 잰 것은 아니다.
- 한계: 첫 화면에서 네 전장 밖 핀이 사라지는 모습과 확대 단계에서 다시 나오는 시점은 화면으로 보지 못했다. `regional` 단계 기준은 기존 줌 단계를 그대로 쓴 시작값이다. 판정이 낮은 속보 점도 확대하면 함께 나온다.

## UKMTO는 최신 사건만 Flash, 시그널 탭은 최신 위주 (2026-12-25, 필성 지시)

원천이 묵은 사건을 늦게 올리거나 번호를 고쳐 다시 올리면 「새 경보」로 읽혀 Flash가 울렸다.
- **Flash**: 새 경보 동의 창(`useMaritimeAlertBriefs`)과 위쪽 속보 배너 후보(`GlobeDashboard`의 `bannerArrivals`)는 발생 시각이 12시간 안인 UKMTO 사건만 받는다(`UKMTO_FLASH_MAX_AGE_MS`, `isUkmtoFresh`). 발생 시각을 모르면 최신으로 보지 않는다. 지도 빗금과 시그널 목록에서는 지우지 않는다.
- **시그널 UKMTO 탭**: 최신순에서 최근 14일 안 사건만 최대 30건 싣는다(`selectLatestUkmtoForDesk`). 14일 안 사건이 없으면 가장 최근 5건만 둔다. 날짜는 행에 그대로 나온다.
- 숫자(12시간·14일·30건·5건)는 시작값이다. 테스트는 `src/lib/liveDesk/ukmtoLatest.test.ts`다.
- 한계: 발생 시각이 날짜만 있는 사건은 UTC 자정으로 읽어 실제보다 늦은 시각으로 계산된다. 화면에서 Flash가 뜨는 모습은 보지 못했다.

## 비군사 전략 인프라 라임 별 (2026-12-25, 필성 지시)

군사시설 말고 해협과 항로에 닿은 에너지 터미널·항만도 사건 근거로 쓴다. 지도에는 라임색 별 13곳으로 찍는다. 호르무즈·홍해·흑해·발트해·동지중해의 터미널과 항만이고, 라스 타누라·라스 라판·하르그 섬·푸자이라·샤히드 라자이·얀부·에일라트·노보로시스크·CPC·프리모르스크·우스트루가·오데사·하이파다.
- **범위**: 발전소·송전망·철도·케이블 경로 같은 지도 백과 층은 계속 막는다(「새 기능·레이어 추가 기준」). 이 목록은 사건이 터졌을 때 「그 자리에 이런 시설이 있다」를 보이고 원유·LNG·곡물 같은 자산과 잇는 짧은 표다. 시설을 늘릴 때는 해협·항로에 닿았는지부터 본다.
- **자료**: `src/data/strategicInfraSites.ts`. 값마다 출처 URL(위키백과 문서)과 확인일(`2026-12-25`), 좌표 상태를 둔다. 문서에 좌표가 없는 라스 라판·샤히드 라자이·CPC는 기존 감시 목록(`energyFacilities.ts`)의 근사 좌표를 쓰고 `coordStatus: "unverified"`로 적는다. 화면 카드에도 「좌표: 미확인」이라고 나온다. 검사는 `strategicInfraSites.test.ts`가 군사 자료와 같은 `validateNavalEvidence`로 한다.
- **색**: 라임 `--cv-infra`(`#a3e635`, tailwind `cv-infra`). 판정 민트(`cv-ok`)와 랜딩 형광(`cv-neon`)을 피했다. 지도는 어두운 바탕 하나라 색도 하나다. 코드에서 말하는 「라이트 모드」는 초경량(Ultra-Lite)이고, 초경량과 일반 모드가 같은 심볼 레이어를 쓴다. 지상 전략시설 3D 층의 군사 색(`#34d399`)과 같은 초록 계열이라 비슷해 보일 수 있다. 별 모양과 어두운 윤곽으로 구분하려고 했고, 화면으로는 확인하지 못했다.
- **코드**: `src/components/globe/StrategicInfraLayer.tsx`(별 이미지를 캔버스로 구워 등록하고 스타일이 다시 읽힐 때 다시 등록, 누르면 이름·역할·출처·확인일·좌표 상태 카드), `src/lib/strategicInfraStar.ts`. 설정 키 `showStrategicInfra`(기본 켜짐, 지정학 화면에서만, 레이어 칸 수와 첫 화면 개수에 세지 않는다). 레이어 패널 「전략 인프라 (비군사)」.
- **확대해야 보인다 (2026-12-26, 필성 지시)**: 초록별(이 레이어)과 검은별(전략 핵시설 마커)은 빨간별(전략태세)과 같은 경계(`GLOBAL_CHROME_MAX_ZOOM` 3.4, `src/lib/globeGlobalChrome.ts`)로 지구 전체 줌에서 숨는다. 초록별은 심볼 레이어 `minzoom`, 검은별은 줌 3.4 미만에서 마커를 만들지 않는 것으로 건다. 테스트(`starMarkersZoomGate.test.ts`)는 소스 문자열만 본다. 3.4는 빨간별에서 가져온 값이고 초록·검은별에 맞는지는 화면으로 못 봤다.
- **한계**: 위키백과 문서를 읽은 보관본으로 확인했고 가동 상태는 그 뒤에 바뀌었을 수 있다(에일라트는 2025년 7월 가동 중단 보도가 문서에 있고 지금 상태는 확인하지 못했다). 별 크기·줌별 크기는 화면으로 못 본 시작값이다(샌드박스에 WebGL이 없다). 후데이다·아덴·초르노모르스크·투압세·타만은 문서를 확인하지 못해 뺐다. 첫 화면 개수 검사(`firstScreen.test.ts`)에서 이 키를 세지 않도록 예외에 넣었다.

## 주요국 10개국 전군 편제 · 군사동향 카테고리 (2026-12-25, 필성 지시)

핵심 10개국(미국·중국·러시아·한국·일본·북한·이란·영국·프랑스·인도)의 **공개 지휘부·전구·함대·서비스 본부**를 편제 트리(`parentId`)와 좌표로 올린다. 「지도에도 추가, 시그널엔 군사이동동향 위주, 화면 좌측에 군사동향 카테고리」 지시.
- **자료**: `src/data/majorMilitaryOob.ts`(147개 지휘부 · 100개 본부 사이트). 값마다 출처 URL·확인일(`2026-12-25`)·`confidence`(official/public/estimate)·`coordPrecision`(base/city)을 둔다. 좌표는 Wikidata P625·기존 저장소 OSINT 좌표·공개 문서 좌표이고 `(0,0)`은 없다. 북한 10곳은 모두 `estimate`(「공개 추정 · 공식 미발표」)로 적는다. 같은 건물·기지에 모인 지휘부는 `siteId`를 공유해 지도 마커 한 점으로 묶는다.
- **레이어 패널**: 새 top-level 카테고리 「군사동향」(`military-trend`)을 「군사 · 안보」 뒤에 더하고 그 안에 「주요국 전군 편제 (지휘·전구·함대)」(`major-military-oob` → `showMajorMilitaryOob`, 기본 OFF, 지정학 모드 전용) 하나를 둔다. 기존 「군사 · 안보」 카테고리와 항목은 그대로다.
- **지도**: `src/components/globe/MajorOobLayer.tsx` + `src/lib/majorOobIcon.ts` — 군종별 다이아몬드 아이콘(합동 앰버·전략 적색·해군 파랑·공군 하늘·우주 보라·육군 초록), MapLibre 심볼 충돌 배치로 겹침을 솎아 낸다. 호버는 가벼운 미리보기 카드, **클릭**해야 드로어가 열리고 flyTo 한다.
- **함대 ↔ 추적 함정**: `src/lib/majorOobFlagshipLinks.ts` — 저장소의 `usCarriers.ts`·`foreignCarriers.ts` 위치 문구(모항·배치)와 맞을 때만 잇는다(예: 7함대↔요코스카 USS George Washington, 북해함대↔칭다오 랴오닝, 자위함대↔이즈모·가가). 함대의 「실시간 위치」 점은 만들지 않고, 문구가 바뀌면 연결이 끊긴다. 규칙에 없는 지휘부·인도 항모(자료에 사령부 소속 없음)·`nuclearSubs.ts`(72시간 공개 확인 기록)는 잇지 않는다.
- **드로어**: `src/components/globe/MajorOobDrawer.tsx` — 데스크톱 오른쪽 슬라이드, 모바일(<768px) 바텀 시트. 지휘 계층·하위/형제 지휘부·연결 함정(공개 위치·기준일)·이미 받아 둔 속보 중 이 지휘부에 걸리는 최근 동향(`majorOobActivity.ts`, 없으면 「최근 확인된 동향 없음」)·권역 수렴 관측·출처 링크. `prefers-reduced-motion`에서는 슬라이드 모션을 끈다.
- **시그널 「군사동향」 탭**: `LiveFlashDesk` 카테고리 탭에 `mil`(「군사동향」/“Mil. Moves”)을 국방부 탭 뒤에 더한다. `src/lib/militaryMovementSignal.ts`가 군사 주체 + 움직임 낱말을 둘 다 가진 속보만 고른다(함정·훈련·미사일·전개·경계·지휘부). 국내 정치·시장·스포츠는 거른다.
- **훈련 연장 · 다중 축 수렴 관측**: `src/lib/exerciseConvergenceWatch.ts` — 나라·분쟁을 하드코딩하지 않고 좌표 하버사인 반경(기본 600km)·롤링 72시간으로 신호를 클러스터로 묶는다. 종료 예정일이 지났는데 종료·철수 확인이 없는 훈련(`exerciseExtended`)이거나, 같은 클러스터에 3개 이상 독립 축(훈련 공지·항행경고·군용기/군함 밀집·공식 경고·발사/탄착 위험)이 모이면 「훈련 연장 · 다중 축 수렴 관측」 띠를 띄운다. 「침공 임박」 같은 예측 문구는 쓰지 않는다. 입력은 `useExerciseConvergenceObservations.ts`가 이미 받아 둔 상태 + `/api/military-exercises?all=1`(10분 TTL, 무료 라우트)만 쓴다.
- **한계**: 지구본 화면에서 눌러 보지는 못했다(샌드박스에 WebGL 없음). `GlobeDashboard.tsx`는 파일이 커서 이 환경에서 scoped `tsc`가 메모리 초과로 돌지 않았다(다른 변경 파일은 전부 통과, lint·vitest로 확인). `showMajorMilitaryOob`는 기본 OFF다. 수렴 관측의 군용기·군함 밀집은 이미 받아 둔 목록이 있을 때만 보인다(항적 피드가 꺼져 있으면 그 축은 비어 있다).

## 지구본 세 모드는 질문 하나씩 채운다 (2026-12-26, 필성 지시)

좌측 「모드 선택」(`src/lib/globeModes.ts`)의 세 프리셋은 레이어 값만 바꾼다. 모드마다 답하는 질문을 하나 두고, 그 질문을 받치는 근거 레이어만 켠다.
- **관측**: 지금 어디서 뭐가 터졌나. 사건 핀, 위성 열점, UKMTO 피격, 항행경보, 이스라엘 공습경보, GPS 재밍, 우크라이나 공습 위협 항적(넵튠)을 켠다. 이 센서들은 속보 배지 판정에 쓰는 신호와 같다. 선박·군용기·진영색·구름·훈련은 끈다.
- **전술**: 누가 어디에 어떤 전력을 두고 있나. 전선·선박·군용기·훈련·탄착군에 항모·핵잠 관측·주요국 전군 편제를 더한다. 출처와 확인일이 있는 군사 OSINT만 올린다.
- **거시·진영**: 이 사건이 어느 자산에 닿나. 진영색·해협·에너지 터미널에 제재 대상·무기금수·물류 스트레스를 더한다.
- 한계: 이번 변경은 레이어 값뿐이다. 모드를 고를 때 오른쪽 도크 첫 탭과 왼쪽 시장 보드를 같이 여는 연동은 아직 없고, 첫 화면 기본값은 어느 프리셋과도 맞지 않는다. 화면은 보지 못했다(샌드박스에 WebGL이 없다).

## 메뉴 창은 지도 톤과 상관없이 어둡다 (2026-12-26, 필성 지시)

좌상단 「메뉴」 창(`TopMenuDropdown`, `UtilityChromeMenu`)이 지형(밝은) 지도에서 흰 판(`bg-white/95`)으로 바뀌는데, 안의 항목 글자는 연한 `cv-*` 색이라 거의 안 보였다(필성: 「여전히 안보인다」). 밝은 지도 분기(`useBasemapTone`)를 두 파일에서 걷고 IBM 어두운 불투명(`bg-cv-termBg`, 테두리 `cv-termLine`, 글자 `cv-termText`, 호버 앰버, 모서리 2px)으로 고정했다. 사람 눈이 맞춘 값이 아니라 기존 토큰을 그대로 썼다.
- 정답지는 `src/components/menuDarkTone.test.ts`다.
- 한계: 화면은 보지 못했다(샌드박스에 WebGL이 없다). 같은 문제가 있는 다른 창은 아직 찾지 않았다. 지형 지도에서 `useBasemapTone`으로 흰 판을 만드는 곳이 더 남아 있다.

## 지형으로 바꾸면 구름도 켠다 (2027-01-01, 필성 「지형모드일때 구름이 안켜지는 것 같은데」)

모드 프리셋(관측·전술·트레이더)이 `showClouds: false`로 시작하고 지형 패치(`terrain-war`)는 구름 키를 건드리지 않아, 지형으로 바꿔도 구름이 꺼진 채였다. 지형 레이어 순서가 구름을 가리는 문제는 아니다(구름은 속보 핀·지명 바로 아래, 위성 사진은 바다 면 아래에 들어간다).
- `applyTerrainViewPatch`(`osintVisualHierarchy.ts`)가 지형 패치에 더해, 기기가 되면(`!ultraLite && deviceFitsExtras()`) 구름을 켠다. 약한 기기·초경량은 새로 켜지 않고, 사용자가 켜 둔 구름도 끄지 않는다. 지형에서 인텔로 돌아오면 관측 패치가 다시 구름을 끈다.
- 한계: 코드로만 확인했고 화면은 못 봤다. 필성 PC(UHD 620)는 약한 기기라 자동으로는 안 켜지고 하단 체크 줄에서 직접 켜야 한다. 구름 레이어 상한(30) 때문에 다른 레이어가 많으면 구름이 먼저 빠질 수 있다.

## 심층 「연례·기획보고서」 — 연례 보고서와 기획 보고서 두 갈래, CSIS 새 글 실시간 탐지 (2027-01-02, 필성 지시)

필성 「연례보고서를 연·월례보고서로 바꾸고 그 안에 카테고리 두개로 나누고…」 → 같은 날 「월례가 아닌데.. 그 카테고리와 타이틀은」 → 「기획 보고서」·「연례·기획보고서」로 확정. CSIS는 달마다 내지 않고 수시로 내서 「월례」를 버렸다.
- 심층 보고서 사이드바 탭 이름이 「연례·기획보고서」(영어 Annual & feature reports)이고, 안의 카드 목록이 「연례 보고서」·「기획 보고서」 두 갈래로 나뉜다(`DeepAnnualReportList`, `data-deep-cadence`). 갈래는 `AnnualReport.cadence`(`annual`·`feature`, 비우면 annual)이고 목록·이름은 `reportsByCadence`·`CADENCE_LABELS`(`src/data/annualReports/index.ts`)다. 보고서함 선반(`AnnualReportShelf`)도 같은 두 갈래다. 데이터 이름 `ANNUAL_REPORTS`는 그대로다. 옛 값 `monthly`는 모두 `feature`로 바꿨다.
- 기획 쪽 노트는 CSIS 「The First Battle of the Next War」(`csisFirstBattle2023.ts`, 2023-01, PDF 165쪽 중 요약 5쪽만), 「Last Rounds? Status of Key Munitions at the Iran War Ceasefire」(`csisLastRounds2026.ts`, 12쪽 전체), 「Flipping the Script」(`csisFlippingScript2026.ts`, 58쪽 중 PDF 1~16쪽만)다. 인용은 7·13·9건이 `scripts/verify-annual-report-quotes.py`로 원문과 맞는다. PDF는 CSIS 파일 서버(`csis-website-prod.s3.amazonaws.com`)에서 받아 로컬에서 읽었다(저장소에 두지 않는다). 쪽수는 PDF 뷰어 기준이고, 앞부분이 로마 숫자 쪽번호인 보고서는 인쇄 쪽번호와 다르니 반드시 스크립트로 맞춘다(Flipping the Script는 요약이 PDF 8쪽부터다). 표지 이미지·CSIS 로고는 쓰지 않았다.
- **새로 올라온 CSIS 글(`/api/csis-new-analysis`, 같은 날 추가)**: 탭 맨 아래 「새로 올라온 CSIS 글 · 유형 미확인」 칸이 CSIS 새 분석 글을 제목·날짜·링크만으로 보인다. 원천은 구글 뉴스 RSS 검색 `site:csis.org/analysis when:21d` 한 곳이고(`src/lib/csisNewAnalysis.ts`), 서버 메모리 15분·엣지 15분, 실패하면 지난 사본을 두고 없으면 빈 목록(no-store)이다. 발행처가 CSIS가 아닌 글, 21일 넘은 글, 미래 시각 글, 이미 노트가 있는 보고서 제목(정규화한 제목이 서로 들어 있으면 같은 글로 본다), 같은 제목 중복을 뺀다. 최대 20건. 링크는 구글 뉴스 중계 주소라 누르면 구글을 거쳐 CSIS로 간다. 본문·요약·표지는 싣지 않는다.
- **왜 유형을 모르나**: `www.csis.org` 기사 페이지는 우리가 이름을 밝힌 요청(`CrossCheckGlobe/1.0 (contact@crosscheckglobe.com)`)에도 403이다(2027-01-02 확인, 사이트 약관은 읽지 못했다). 헤더를 바꿔 뚫지 않는다. 그래서 서버는 글이 보고서인지 논평인지 모르고 모두 「유형 미확인」으로 적는다. CSIS에서 공식 피드·접근 허락을 받으면 이 탐지를 기사 페이지 읽기로 바꿔 「Report」 유형만 올릴 수 있다(요청 메일 초안은 대화에만 있고 보내지 않았다).
- **정기 갱신(예약 작업 「기획보고서 노트 갱신」, 매일 KST 10:23)**: 새 세션이 새로 올라온 CSIS 글 중 PDF가 있는 보고서를 골라 PDF 표지로 유형을 확인하고, 위와 같은 규칙으로 최대 3편 노트를 쓰고 `dev`로 PR만 올린다(머지는 사람이). 서버에서 AI가 자동으로 요약하지 않고(비용·근거 규칙 때문), 쪽수와 인용을 원문으로 대조한 사람 검수 대상 초안이다. 논평·브리프·Critical Questions는 받지 않는다. 노트가 머지되면 같은 제목이 새 글 칸에서 빠진다.
- **테스트**: `csisNewAnalysis.test.ts`(꼬리 제거·발행처·기간·기존 노트 제외·중복·상한), `src/app/api/csis-new-analysis/route.test.ts`(응답 모양·이름 밝힌 User-Agent·실패·메모리 사본).
- **한계**: 화면은 못 봤다. 구글 뉴스 RSS는 「개인 리더용·비상업」이라는 고지가 붙어 있다(저장소의 다른 구글 뉴스 RSS 경로와 같은 처지이고 유료화 전에 정리해야 한다). 구글 뉴스가 CSIS 글을 잡는 데 걸리는 시간과 누락률은 재지 못했다. 이 칸은 신호일 뿐 실시간 보고서 탐지가 아니다(보고서 여부는 예약 작업이 하루 한 번 본다). 21일·20건·15분은 시작값이다. Flipping the Script는 본문(다섯 가지 방법·개혁·권고)을 읽지 않았다. PDF 표지 줄(「A Report of the CSIS … Program」)은 보고서마다 없을 수 있다(Flipping the Script 표지는 「A Report of the CSIS Futures Lab」).

## 구름 껍데기 높이는 실제 값이다 (2027-01-02, 필성 「대각선일 때 실제 높이 수준으로」)

`CLOUD_SHELL_ALTITUDE`를 0.0045(약 29km, 과장)에서 0.0018(약 11.5km, 실제 구름 꼭대기 수준)로 낮췄다. 3D 두께용 바닥 껍데기(`CLOUD_SHELL_BASE_ALTITUDE`)도 0.0018에서 0.0004(약 2.5km, 실제 구름 바닥 수준)로 낮춰 두께(약 9km)를 실제 구름층에 맞췄다. 위 「구름 껍데기」 절의 29km 기술은 이 값으로 대체된다.
- 한계: 화면은 못 봤다. 높이가 줄어 정면에서는 땅과의 어긋남(시차)이 거의 안 보이고, 비스듬한 시점에서 윤곽 근처에서만 떠 보인다. 구름 그림자 위치도 같이 가까워진다. 너무 납작해 보이면 값을 올린다.
## 지형에서도 야경을 켤 수 있다 (2027-01-02, 필성 「지형일때도 야경뷰 가능하도록」)

야경 렌더링은 지형 보기에서도 막혀 있지 않았다(밤 음영은 `nightToneForMode`로 지형 톤이 따로 있다). 막은 것은 둘이었다. 지형 전환 패치가 야경을 기본 OFF로 내렸고, 켜는 스위치가 관측창 범례에만 있었다.
- 하단 체크 줄에 「야경」 칸(`nightside`, `showNightSide`)을 더했다. 인텔·지형 어느 쪽에서나 켠다.
- `applyTerrainViewPatch`는 사용자가 켜 둔 야경을 지형으로 바꿀 때 끄지 않는다. 기본값은 여전히 OFF다.
- 한계: 화면은 못 봤다. 지형(위성) 바탕 위 야경 불빛의 밝기·대비는 확인하지 못했다. 약한 기기(필성 PC)는 야경 전체를 받지 않고 도시 점·면적·큰 고속도로만 올린다.

## 속보 카드는 폴링마다 갈아치우지 않고 쌓는다 (2027-01-02, 필성 「쌓인 속보카드가 계속 실시간으로 쌓이도록」)

서버가 주는 속보 사본은 최신 확인 매체 창이라 폴링마다 창 밖으로 밀려난 글이 우측 속보창에서도 사라졌다. 이제 `GlobeDashboard`가 폴링 결과를 이미 쌓인 카드 위에 얹는다(`accumulateFlashDeskItems`, `flashDeskFeed.ts`). 한 번 받은 카드는 24시간(`FLASH_DESK_MAX_AGE_MS`) 안이면 남고, 같은 id는 새 값으로 바뀌고, 최신순 200건(`DESK_MAX_ROWS * 2`)까지 쥔다. 창에 보이는 건 갈래마다 100건 그대로다. 언어를 바꾸면 쌓은 카드를 비운다. 뉴스 스트림 폴링은 150초에서 60초로 당겼다(`BottomIntelStack`의 `NEWS_STREAM_FAST_POLL_MS`, 서버 엣지 캐시 20초 위). 쌓은 카드는 탭 메모리에만 있어 새로고침하면 서버 사본에서 다시 시작한다.
- 한계: 화면은 못 봤다. 60초 폴링으로 뉴스 스트림 읽기가 2.5배 늘지만 엣지 캐시가 받아 함수 호출은 크게 늘지 않는다고 보는데 배포 뒤 사용량은 재지 못했다. 쌓는 동안 서버가 나중에 정정·삭제한 글도 카드에 남는다.

## 속보 노트의 「무슨 일」은 본문 기사 요약이다 (2027-01-02, 필성 「연례보고서 형태 느낌으로. 기사요약」)

속보 노트(`FlashNoteReportModal`)의 「무슨 일」이 연례 보고서 노트처럼 역할이 붙은 줄로 나뉜다(`src/lib/flashNote/articleDigest.ts`). 모델·번역·네트워크 호출이 0건이고, 이미 받아 둔 본문에서 문장을 고르고 자르기만 한다.
- 관측: 본문 전체에서 최대 5문장. 첫 문장은 늘 넣고 나머지는 수치·발표 동사·공격 같은 사건 낱말·고유 이름·앞쪽 위치로 점수를 매겨 고른 뒤 원문 순서로 세운다. 다시 쓰지 않는다. 줄마다 「핵심 사건·수치·규모·발표·입장·세부」 이름표가 붙는다.
- 형광펜: 문장 안의 수치·금액에만 칠한다(`**…**`, 연례 보고서 노트와 같은 표시). 원문 대목이지 우리 문장이 아니다.
- 주장: 따옴표 안 발언 최대 2개를 「기사 속 발언」으로 싣고 15낱말(한국어는 15어절) 이하로 자른다.
- 본문이 짧거나 없으면 줄을 만들지 않고 「수집된 본문이 없어 제목·출처만으로 정리했습니다」를 적는다. 저작권·구독 안내 문장은 요점에서 뺀다.
- 한계: 점수 기준과 5문장은 시작값이고 실제 기사로 적중을 재지 못했다. 고르기만 해서 문장이 길면 군더더기가 남는다. 화면은 못 봤다. AI 요약 버튼은 없다(쓰는 사람이 늘면 누를 때만, D1 캐시·하루 상한·근거 가드를 거쳐 붙인다). 테스트는 `articleDigest.test.ts`다.

## 관측창(2번) 고정 핀 카드를 누르면 예측시장 창이 열린다 (2027-01-02, 필성 지시)

필성 「2번모드 각각 창 누르면 폴리마켓 예측창이 뜨도록 해라. 좌측 하단 예측시장 그거처럼」. 관측창에서 인프라 점·화재·군용기·GPS 교란 셀을 눌러 꽂는 고정 핀 카드(`data-globe-pin-card`)를 누르면, 왼쪽 독 맨 아래 「예측시장」 단추와 같은 길(`onOpenPredictionMarketStable`)로 시장 큰 창의 「폴리마켓·칼시」 칸이 열린다. ✕ 버튼은 예전처럼 핀만 푼다. 다른 모드의 핀 카드는 그대로 눌러도 아무 일 없다(`DashboardWatchers`가 `globeMode === "observe"`일 때만 열기 함수를 넘긴다).
- **한계**: 「각각 창」을 핀 카드로 읽었다. 관측창 범례 줄이나 다른 창까지 뜻한 것이면 따로 붙여야 한다. 카드가 어느 마켓과도 이어져 있지 않아서 열리는 것은 예측시장 목록 첫 화면이고, 그 사건의 마켓을 골라 주지는 않는다. 화면은 보지 못했다(브라우저가 없다).

## 지구본 나라별 속보 배지 (2027-01-02, 필성 지시)

필성 「사건 영상이나 속보 같은거 지구본에 다 표시하게 할까? 대략적인 국가 위에 말야」 → 「글케 갑시다. 근데 배지가 누를 수 있는게 있고 아닌게 있더라」. 좌표를 못 찾은 속보를 나라 한가운데에 핀으로 찍으면 정확한 위치처럼 읽혀서, 핀이 아니라 나라 위 「최근 24시간 N건」 배지로 보인다.
- **계산(`src/lib/globeFx/countryBadges.ts`)**: 속보 갈래 카드의 제목(원문·번역 둘 다)에 이름으로 나온 나라(`nonCoordCountryIso2s`)를 24시간 창 안에서 센다. 한 카드가 센 나라는 셋까지다. 나라 중심점(`countryCentroid`)을 모르는 나라는 0,0에 찍지 않고 뺀다. 제목 글자만 읽고 새 호출·번역·LLM은 0건이다.
- **지도(`CountryBadgeLayer.tsx`)**: 원(`country-badge-dot`)과 숫자(`country-badge-num`)를 지도 소스 한 곳으로 그린다(상태·react-map-gl 컴포넌트 없음, 저장소 구독으로만 갱신, 대시보드 리렌더 없음). 줌 5.5 위에서는 접는다. 정확한 핀과 구분되게 어두운 원에 시안 테두리다.
- **배지는 전부 눌린다**: 원·숫자 둘 다 클릭 대상이고 올리면 손가락 커서가 된다. 누르면 우측 속보창이 속보 갈래로 넘어가 그 나라 이름이 든 카드만 보이고(시그널 갈래는 거르지 않는다), 고른 배지는 앰버로 바뀐다. 같은 배지를 다시 누르거나 속보창 위쪽 필터 칩(`data-desk-country-filter`)을 누르면 푼다. 필터 칩에 「국가 단위 · 정확한 위치 아님」을 적는다. 배지 건수가 사라진 나라는 필터도 같이 풀린다.
- **언제 서나**: 우측 속보창이 떠 있고 폰이 아니고 랜딩 막이 걷힌 뒤에만 서고, 5분마다 24시간 창을 다시 센다. 관측창(2번)·트레이더창처럼 속보창이 없는 화면에서는 걸러 보일 곳이 없어 배지를 두지 않는다.
- **테스트**: `src/lib/globeFx/countryBadges.test.ts`(창·중심점·나라 수 상한·토글·필터 해제·배선 소스 검사).
- **한계**: 화면을 보지 못했다(샌드박스에 브라우저가 없다). 나라 이름이 제목에 없고 도시·기관 이름만 있는 속보는 안 센다. 「United States」 같은 큰 나라가 배지 건수를 많이 먹는다. 원 크기·줌 5.5·24시간은 시작값이다. **영상 건수는 이번에 넣지 않았다**(카드 안 영상 칩이 그대로 있고, 배지 카드의 「영상 N」은 준비 중). 같은 날 본 「눌리는 배지와 안 눌리는 배지」 중 기존 지도 위 칩(`WorldTensionChip`·`FreightStressChip`·`StraitTransitChip`·`PortWatchStressChip`·`MarketSessionChip`·`SwpcStatusChip`)은 이 PR에서 손대지 않았다.

## 새 기능·레이어 추가 기준 (2026-10-17)

새 레이어·패널·모드는 **케이스 파일(기사 확인)의 증거 또는 판정에 연결될 때만** 노출한다.
발전소·철도·케이블·사일로·국경선처럼 속보의 원본이 아닌 지도 백과는 넣지 않는다. 그 층은 `src/lib/layerLab.ts`에서 항상 꺼 두고, 데이터 파일은 저장소에 두지 않는다. `NEXT_PUBLIC_LAB=1`로 되살리지 않는다. (2026-12-27 예외 — 관측창 핵심 범례 11개가 쓰는 인프라 16키는 위 「OSINT 관측창 시각 체계」의 「실험실 게이트 해제」대로 해제했다.)
군사 OSINT 층(기지·항모·핵잠·핵시설)은 위 「제품 컨셉」 조건을 채우고 사건·속보에서 열리는 곳이 있을 때만 둔다. 그 조건이 있어도 발전소·철도·케이블 같은 지도 백과 층은 계속 막는다.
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
- 새 레이어·패널은 위 「새 기능·레이어 추가 기준」을 그대로 따른다. 케이스 파일의 증거나 판정에 연결될 때만 노출한다. 군사 OSINT와 투자 방향은 「제품 컨셉」을 따른다.
- 이메일(2026-12-15 코드 기준): 매일 한국시간 아침 7시(UTC 22:00, `EMAIL_DIGEST_CRON`)에 일간 브리핑이 한 번 나간다. 구독자가 저장한 국가·언어로 한국어 판(`kr`)과 영어 글로벌 판(`global-en`)이 갈리고, 글로벌 판은 고른 언어로 하루 한 번 번역한다. 내용은 전선별 새 소식과 공식 문서 원문이며 한국어 판에는 한국 시사점이 붙는다. 해운 요약은 본 브리핑을 못 만들었을 때의 대체용이다. 분야 7개 심층 보고서는 선택 가입이고 분야마다 정해진 요일에 간다. 코드는 `workers/cron-ingest/src/emailSub.ts`와 `src/lib/insight/dailyBriefingDispatch.ts`다. 베타 얼리버드 예약(`tier: "earlybird"`)은 같은 구독 행에 `tier='earlybird'`·`earlybird_reserved_at`을 남기고(`drizzle/0068_email_subscriber_earlybird.sql`), 같은 주소 첫 예약일 때만 `EARLYBIRD_NOTIFY_EMAIL`로 운영자에게 한 통 보낸다(비어 있으면 알림만 건너뛴다). `RESEND_API_KEY`와 `EMAIL_FROM`이 없으면 아무것도 보내지 않으므로 실제 발송 여부는 Resend 대시보드로 확인한다. 2026-12-23까지 `EMAIL_FROM`은 Resend 시험용 주소 `onboarding@resend.dev`였다. 이 주소는 Resend 계정 주인에게만 배달되므로 구독자 메일이 나가려면 `crosscheckglobe.com` 도메인 인증과 시크릿 교체가 필요하다(`docs/email-sender-domain.md`). `workers/cron-ingest/src/mailFrom.ts`가 주소만 든 값에 `CrossCheckGlobe` 이름을 붙이고, 시험용 주소면 로그에 경고한다. 동의 문구(`emailConsent.ts`)와 랜딩 설명은 이 내용과 맞춰 둔다. 주 4회 발송은 만들지 않았다(`주 4회`라고 쓰지 않는다).

## 전략 투자 속보 (2026-12-16)

경제 피드의 시장 속보(연준·금리·실적)는 그대로 첫 화면 속보 배너에 안 올린다. 시세판과 보드는 따로 있다(「제품 컨셉」). 예외 하나: 정부·국부펀드·국영기업·외국 자본이 항만·반도체·핵심광물·해저케이블·데이터센터·조선·송유관에 돈을 넣거나, 투자 심사(CFIUS, 대외투자 규제)가 걸린 기사는 어느 나라 것이든 지정학으로 본다. 미중이 가장 크게 걸릴 뿐 별도 조건이 아니다.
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

## 중앙은행 직통 발표 피드 (2026-12-18)

예측 시장 창의 매크로 신호 아래에 Fed·ECB·BOJ 공식 RSS 발표를 바로 읽는 줄을 붙였다(`CentralBankFeedStrip`).
- 피드: Fed `press_monetary.xml` + `press_all.xml`, ECB `rss/press.html`, BOJ `en/rss/whatsnew.xml`. 키 없이 열리고 2026-12-18 19:40 KST에 `curl`과 로더로 세 기관 모두 200과 항목을 확인했다(기관마다 최근 10건, 발표 시각은 UTC ISO).
- 코드: `src/lib/centralBankFeed.ts`(파싱·분류), `src/app/api/central-banks/route.ts`(5분 메모리 캐시 + CDN 5분, 실패 시 `no-store`), `src/components/globe/macro/CentralBankFeedStrip.tsx`·`useCentralBankFeed.ts`. 마운트는 `PolymarketPanel.tsx`의 `MacroSignalStrip` 아래 한 줄이다.
- `Promise.allSettled`로 기관별로 따로 읽는다. 한 기관이 죽으면 그 기관만 빼고 `sources`에 `ok:false`를 남기며, 셋 다 실패하면 `ok:false`와 빈 배열이다. 받은 값이 없으면 화면은 빈칸이라고 적는다.
- Fed 전체 피드는 규제·집행 조치가 대부분이라 통화정책·긴급 유동성·스왑·외환·QT/QE 항목만 더한다. 기관별 최근 10건만 싣는다.
- `tier: "high"`는 금리 결정(FOMC 성명·의사록·경제 전망, ECB 통화정책 결정·성명, BOJ Money Market Operations 지침 변경·보완예금기관 약관 개정), 긴급 유동성·스왑·외환 개입, QT/QE다. 연구논문(`(Research Paper)`)과 통계 표는 제목에 ETF 매입 같은 말이 있어도 normal이다. 핵심어는 `centralBankFeed.ts`의 사전에서 최대 4개를 뽑는다.
- 화면: 기관 배지(FED·ECB·BOJ), `중요` 딱지, 발표 시각(UTC), 원문 링크, 핵심어 태그, 기관 필터와 「본부 위치」 단추(워싱턴 DC·프랑크푸르트·도쿄 좌표로 `onGoToLocation` 호출). 한/영 문구를 둔다. 처음 6건만 보이고 나머지는 펼친다.
- 한계: 실제 화면은 브라우저로 못 봤다. 테스트는 픽스처로 파싱·분류·부분 실패·전체 실패를 지키고, 라이브 확인은 로더(`loadCentralBankFeed`)를 스크립트로 한 번 돌린 것뿐이다.

## 달러 유동성 · CFTC COT 극단치 (2026-12-19)

왼쪽 「오늘 시장이 움직인 사안」 카드 아래에 접히는 Intel 줄(`LiquidityCotStrip`)을 붙였다. 새 우측 도크 탭은 만들지 않았다.
- 유동성(`GET /api/dollar-liquidity`): 재무부 Fiscal Data의 Daily Treasury Statement Operating Cash Balance에서 TGA 종가 잔액(최근 30영업일), 뉴욕연은 ON RRP 역환매 결과(최근 45일), SOFR 최근 10영업일을 키 없이 읽는다.
  - TGA 종가 잔액 행은 `close_today_bal`이 `"null"`이고 값이 `open_today_bal` 칸에 실려 온다(2026-12-18 확인). `close_today_bal`이 수치면 그걸 쓰고, 아니면 `open_today_bal`을 쓴다. 백만 달러를 십억 달러로 바꾼다.
  - 순유동성 방향은 TGA·ON RRP의 주간 변화 합만 본다. 양수면 흡수(drain), 음수면 공급(supply)이다. 연준 자산(WALCL)은 빼고 본 값이라 화면에도 그 한계를 적는다. 둘 중 하나를 못 받으면 계산하지 않는다.
  - 세 원천을 `Promise.allSettled`로 따로 읽는다. 하나가 죽으면 그 계열만 `ok:false`이고 순유동성 방향도 비운다. 셋 다 실패하면 `ok:false`·no-store다. 30분 메모리 캐시, CDN 10분.
- COT(`GET /api/cftc-cot`): CFTC Socrata 공개 API의 Legacy Futures Only(`6dca-aqww`)에서 WTI 원유(067651)·금(088691)·구리(085692)·미 10년 국채(043602)·일본 엔(097741)·S&P 500 E-mini(13874A)의 비상업 롱·숏을 읽는다. Disaggregated 보고서(`72hh-3qpy`)의 관리형 머니는 WTI·금·구리 세 상품에만 붙인다(10년 국채·엔·E-mini는 이 보고서에 없다).
  - 최근 260개 주간 보고(5년)를 표본으로 순포지션(롱−숏)의 중위순위 백분위를 잰다. 90%ile 이상 롱 극단, 10%ile 이하 숏 극단, 75/25%ile은 편중이다. 표본은 260주로 잘라서 쓴다.
  - 비상업 보고서가 실패하면 `ok:false`·빈 목록, 관리형 머니만 실패하면 시장 목록은 그대로 두고 그 원천만 `ok:false`다. 6시간 메모리 캐시, CDN 1시간.
- 화면: 접힌 줄에 주간 순유동성 방향과 COT 극단 시장 수를 적고, 펼치면 TGA·ON RRP·SOFR(값·직전 대비·1주 전 대비·기준일·원문 링크), 주간 순유동성 방향, COT 6종(순포지션·주간 변화·백분위 막대·스파크라인·관리형 머니)을 그린다. 못 받은 값은 「자료 없음」으로 둔다. 마운트는 `MarketMoversCard.tsx`의 `MarketAssetBoardView` 아래 한 줄이다.
- 라이브 확인(2026-12-19 02:15 KST, 로더 실행): TGA $924.399B(2026-12-16, 직전 -$11.306B, 전주 +$101.374B), ON RRP $19.502B(2026-12-17, 직전 +$9.631B, 전주 +$16.857B), SOFR 4.17%(2026-12-17, 직전 -1bp, 전주 +2bp), 주간 순유동성 흡수 +$118.231B. COT 보고일 2026-12-14, 6개 시장 260주 표본. WTI 비상업 +32,008(0.2%ile, 숏 극단)·관리형 머니 -7,675(3.3%ile, 숏 극단), 금 +167,713(35.2%ile), 구리 +13,443(42.9%ile), 미 10년 -698,896(53.7%ile), 일본 엔 +14,778(73.3%ile), S&P 500 E-mini -37,585(76.3%ile, 롱 편중).
- 한계: 실제 화면은 브라우저로 보지 못했다. 단위 테스트는 픽스처로 파서·실패 처리·화면을 지킨다. 순유동성 방향은 TGA·ON RRP만 반영하므로 연준 대차대조표(WALCL)나 그 밖의 요인은 빠져 있다.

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

## 서비스명 = CrossCheckGlobe (2026-12-16 VerdictGlobe → 2026-12-24 CrossCheckGlobe)

서비스명은 **CrossCheckGlobe**다. 사용자에게 보이는 이름은 `src/lib/brand.ts`(`BRAND_NAME`)만 거쳐 쓴다. 옛 이름(Strait Desk·Brave New World·GeoWatch·CONFLICT-VIEW·VerdictGlobe)은 화면에 남기지 않는다.
- 브랜드 표기는 2026-12-16에 `CONFLICT-VIEW` → `VerdictGlobe`로, 2026-12-24에 도메인 전환과 함께 `CrossCheckGlobe`로 바꿨다. 코드·테스트·메일 제목·앱 표시 이름·OG 카드가 여기 해당한다. 한글·영문 모두 `CrossCheckGlobe`로 쓴다(공백 없음).
- **주소는 `https://www.crosscheckglobe.com`이다 (2026-12-24 가비아에서 `verdictglobe.com` → `crosscheckglobe.com` 전환).** `NEXT_PUBLIC_SITE_URL` 기본값이 이 주소이고, canonical·OG·공유·메일 링크·네이티브 앱이 여는 주소·User-Agent에 적힌 URL은 전부 이 값이다. `crosscheckglobe.com`은 www로 308 리다이렉트된다. 옛 주소 `https://conflict-view.vercel.app`과 옛 도메인 `verdictglobe.com`·`www.verdictglobe.com`으로 들어온 페이지 요청(GET·HEAD, `/api` 제외)은 미들웨어가 같은 경로의 새 주소로 308 넘긴다(`src/lib/legacyHostRedirect.ts`, 끄려면 `LEGACY_HOST_REDIRECT=off`). `/api`는 넘기지 않고, 옛 주소·옛 도메인은 API 출처 허용 목록(`src/lib/apiOriginGuard.ts`)과 봇 허용 패턴에 호환용으로 남긴다.
- 인프라 식별자는 바꾸지 않는다: localStorage·IndexedDB 키 `straitdesk-*`, 설정 파일 `src/config/straitdesk.config.ts`, 도메인 `straitdesk.app`, 외부 호출 User-Agent `StraitDesk/…`·`ConflictViewBot/…`·`conflict-view/0.2`, npm 패키지명 `strait-desk`, Cloudflare 워커 `conflict-view-ingest`, D1 `conflict-view-db`, R2 `conflict-view-data`, 앱 id `com.philsolution.conflictview`, 프리미엄 퍼널 해시 솔트 `verdictglobe-pro-funnel-v1`, 추가 출처 환경변수 `VERDICTGLOBE_ALLOWED_ORIGINS`, 엠블럼 컴포넌트 심볼 `VerdictGlobeEmblem*`·파일명 `VerdictGlobeEmblem.tsx`. 바꾸면 방문자 설정·배포·스토어 등록이 끊긴다.
- 이미지로 구워진 이름 — `public/brand/og-1200x630.png`는 2026-12-24 `CrossCheckGlobe` + 새 원형 엠블럼으로 다시 구웠다(`scripts/generate-og-card.mjs`). 앱 아이콘·스플래시·파비콘·`emblem-full.png`/`emblem-mark.png`도 같은 날 새 원형 엠블럼으로 교체했다. 브랜드 자산을 다시 구우면 `layout.tsx`·`manifest.ts`·`/api/og/*` 폴백의 `v=` 버전을 올린다.
- 소유확인 메타: `naver-site-verification`은 2026-12-24 `crosscheckglobe.com`용으로 새로 받은 토큰(`67452f579aeb23d372de82ab285d6bac53d8fbc1`)이 `src/app/layout.tsx`에 들어 있다. Google 소유확인 메타 태그는 코드에 없다(Search Console은 새 도메인을 다시 등록해야 한다).

## 2026-11-06 세슘(위성) 제거

세슘은 뺀다. 지금 방향(근거 확인·연결·이니셔티브·시나리오·분기점)에서 세슘이 핵심인 곳이 없고, 번들·성능·유지보수 부담만 남기 때문이다.
- 1단계(완료): `SATELLITE_ENABLED = false` 스위치로 위성 진입을 전부 막았다(「위성으로 보기」 버튼, 모드 전환·부팅 복원, 진입 게이트·모드 스위처의 위성 항목). 빌드에서 세슘 에셋 복사도 뺐다. 스위치 파일(`satelliteAccess.ts`)은 4단계에서 지웠다.
- 2단계(완료, 2026-11-12): 묶음 PR로 죽은 코드를 지웠다. A(#426) 세슘 지구본·전용 훅·`satelliteLayers`, B(#428) `cesium` 패키지·에셋 스크립트·그리기 함수.
- 3단계(2026-11-12): 위성 전용 관측대 UI(하루 스크러버·해협 투어·리플레이·센서 칩·범례)와 녹화(`cesiumRecordClip`)를 지웠다.
- 4단계(완료): 위성 뷰어 모드 자체를 걷어냈다. `ViewerMode`에서 `"satellite"`를 빼고(`"live"`는 lab용으로 남김), GlobeDashboard와 훅의 `isSatelliteViewer`·`viewerMode === "satellite"` 분기, 세슘 핸들(`satelliteHandle.ts`)·관측 체험/페이월(`observeAccess.ts`, `ObservePaywallOverlay`)·확인 배너(`FlyToConfirmBanner`)를 지웠다. 속보·워치보드의 「위치로 가기」(`switchToObserveAndFly`, 이름만 옛것)는 이제 모드 전환 없이 지도에서 바로 flyTo만 한다. 옛 `?mode=satellite` 링크와 저장된 위성 모드는 지정학으로 열린다. `next.config.mjs`의 `swcMinify: false`도 뺐다(Next 14 기본값 true로 복귀).
- 4단계 뒤에 남은 것: `satellite-eye` 패키지 id(`viewPackages.ts`), 안 쓰이던 컴포넌트 `LiveuaFlashParchment`·`IntelDeskTipCard`·`TheaterSitrepBook`·`LiveuaEventFocusCard`는 2026-12-16에 지웠다(`LiveuaFlashToast`는 GlobeDashboard가 쓰고 있어 남겼다). 그 상태(`theaterSitrepRegion` 등), 항상 닫히는 `incidentSpace` 사건 창, `docs/` 옛 문서의 위성 설명(문서 상단에 제거 표시를 달았다). 별도 PR로 지운다.

## 색 토큰 (2026-12-15)

어두운 면의 색은 IBM Carbon g100 값을 따른다. `globals.css`의 `--cv-*`가 원본이고 tailwind에서는 `bg-cv-layer`, `border-cv-line/40`, `text-cv-text2`로 쓴다. 베이지 양피지는 사건 파일과 보고서에서만 `cv-paper`·`cv-ink` 계열로 쓰고, 어두운 면에 섞지 않는다.
- 새 코드에서 hex나 `sky-200/15` 같은 임의 값으로 면 색을 정하지 않는다. 기존 화면은 한 면씩 PR 하나로 옮긴다.
- 옮긴 면: 상단 띠(`HoverNav`), 왼쪽 도구줄, 레이어 칩, 수신 띠, 랜딩, `/corrections`, `/lead-record`, 위쪽 가운데 군사 훈련 경보(`ExerciseOfferBanner`, 2026-12-25. 지도가 비친다는 필성 지적으로 바탕을 불투명한 `bg-cv-layer`로 바꿨다. 경보 배너 바탕에 투명도를 붙이지 않는다). 나머지는 아직 옛 값이다. 랜딩은 형광 초록 `cv-neon`, 바탕 `cv-void`, 테두리 `cv-hairline`을 따로 쓴다. 앱 안의 판정 초록 `cv-ok`와 겹치지 않게 하려는 것이므로 `cv-neon`을 판정 표시에 쓰지 않는다.
- 글꼴(IBM Plex)은 이 PR에 없다. 별도 PR로 정한다.
- 랜딩의 글자색 투명도는 `text-cv-text/55` 아래로 내리지 않는다(2026-12-16). 바탕 `cv-void` 위에서 30%는 대비 2.4:1이라 읽히지 않고, 55%가 5.7:1이다. 아이콘·번호 같은 장식만 예외이며 `landingContrast.test.ts`가 지킨다.

## 2026-12-16 밤의 지구 — 낮/밤 경계와 야경 (장식 레이어 예외)

「새 기능·레이어 추가 기준」의 예외 둘째. 지구본의 밤 반구와 도시 불빛은 케이스 파일의 증거가 아니라 지구본 자체의 빛이다. 값은 `src/lib/solarTerminator.ts`가 시각만으로 계산하고(외부 호출 0회), 음영 타일은 `src/lib/nightSideLayer.ts`가 브라우저 안에서 굽는다. 도시 불빛은 위성 사진을 쓰지 않고 벡터로 직접 깐다(2026-12-17, 아래).
- 레이어 자리: `night-side-shade` → 스타일의 첫 국경선(`boundary_*`) → 지명 → 속보 핀·통제면·전선. 도시 불빛 레이어(`night-lights-*`, `night-city-glow`류)는 지도 컴포넌트가 직접 올리고 마지막 진영 면 바로 위로 옮긴다(`placeNightLightsAboveBlocs`). 밤 음영이 땅·바다·도로를 누르고, 국경선·통제면·마커는 그 위에 남는다.
- 밤 경계는 다각형이 아니라 픽셀별 태양 고도 래스터다. 적도분점 무렵 경계가 자오선이 되는 구간과 극점 감김에서 위경도 다각형이 반드시 깨지기 때문이다. 페이드 폭은 태양 고도 +1.7°~−11°.
- 타일 프로토콜은 소스를 넣기 전에 등록한다(2026-12-18). 스타일 로드·컨텍스트 복구 콜백이 `mapLoaded` 효과보다 먼저 `syncNightSide`를 불러, 프로토콜 등록 전에 `nightshade://` 주소가 소스에 들어가면 지도가 그 주소를 못 읽고 콘솔에 «URL scheme "nightshade" is not supported»가 타일 수십 개만큼 찍혔다(초경량 모드 화면에서 확인). `syncNightSide`와 `syncCloudCover`가 켤 때마다 등록을 먼저 부른다(전역 한 번). 구름은 같은 구조라 같이 고쳤고 오류를 본 적은 없다. 이 오류로 화면이 어떻게 달랐는지, 고친 뒤 사라졌는지는 아직 못 봤다(`tileProtocolOrder.test.ts`는 호출 순서만 지킨다).
- 전 세계 야경(2026-12-17, `src/lib/nightLightsGlobal.ts`): NASA Black Marble 타일을 걷어냈다. 그 타일은 줌 8(한 칸 약 500m)에서 끝나 키우면 네모 칸이 깨져 보였다. 대신 Natural Earth 10m(퍼블릭 도메인)의 도시 점(불빛 기준 인구 4천 이상 6,391곳)·도시 면적(11,855곳)·도로(큰 길 9,925줄, 간선·일반 도로 20,556줄)를 `scripts/build-night-lights-vector.py`로 줄여 `public/data/night-lights/*.json`(합 약 11MB)에 두고, MapLibre의 점·면·선 레이어로 칠한다. 벡터라 어디까지 키워도 깨지지 않는다. 지구 전체~줌 11.5를 이 자료가, 줌 7.5부터는 아래 바탕지도 벡터(`CITY_GLOW_SPECS`)가 맡고 겹치는 구간(줌 8~11.5)에서 이쪽이 서서히 꺼진다. 최대 줌은 16이다(2026-12-17, `MAPLIBRE_MAX_ZOOM`; 타일은 줌 14까지라 그 위는 확대만 된다. 줌 16.2까지는 그려지고 16.5부터 타일이 통째로 사라진다는 것을 실제 바탕지도에서 확인했다. 이전 13.8에서는 가로등·건물 점이 닿지 않았다). 약한 기기·초경량 모드는 14에서 멈춘다(`MAPLIBRE_LITE_MAX_ZOOM`, `mapGlobeRef`의 `getMaxZoomCap`). 이에 맞춰 `MIN_GLOBE_ALTITUDE`를 0.14에서 0.08로 낮췄다. 시가지 면 칠(`night-city-glow`)은 최대 0.08로 낮추고 줌 10.5~12.5에서 빠진다. 면 얼룩이 토지이용 지도처럼 보였기 때문이다. 건물 점은 줌 12.5부터 켜고 줌 16에서 0.75배까지 키우며, 건물 면 칠은 낮 지도처럼 보여서 0.1의 어두운 호박색으로 낮췄다. 가로등 점은 이전보다 2배 가까이 키웠다. 밤에는 3D 건물(`3d-buildings`) 색을 어두운 남색과 따뜻한 불빛 색 여덟 가지로 섞는다(`src/lib/nightBuildings.ts`, 밤의 정도는 같은 가중치). 낮 색은 그대로다. 이스탄불 밤 화면에서 줌 12·13.8·15.5·16을 보고 잡았다. 3D 건물 밤색(`nightBuildings.ts`)은 보지 못했고(내 브라우저 창에 `3d-buildings` 레이어가 없었다), 다른 도시와 기울인 화면도 못 봤다. 줌인할수록 디테일이 늘어야 하므로(2026-12-17, 필성 지시) 바탕지도 길 선은 줌 8.5~10.5에, 가로등 점은 줌 10.5(큰 길)·11(골목)부터 켜고, 줌 14 아래는 px 간격을 줄여 확대할수록 촘촘해지게 한다. 건물 점은 줌 13.5부터다. 이 줌 값은 실제 바탕지도 위에서 확인하지 못한 시작값이다. 리얼리티즘이 기준이다(2026-12-17, 필성 지시): 인구가 많다고 다 환하지 않다. 전력이 모자라거나 전쟁으로 꺼진 나라는 굽는 단계에서 어둡게 둔다(`scripts/build-night-lights-vector.py` 상단, 자료의 `e`=밝기 비율·`p`=불빛 기준 인구, 근거는 `meta.json`의 `lightAdjustments`). 나라 값은 두 가지 중 작은 쪽이다. 하나는 World Bank 전력 접근률(SDG 7.1.1, 2024, CC BY 4.0, `scripts/data/wb-electricity-access-2024.csv`)로, 97.5% 미만인 나라를 `(접근률/100)^1.5`로 줄이고 바닥은 0.05다(남수단·차드처럼 접근률이 한 자릿수·10%대인 나라도 수도 정도는 희미하게 남는다). 지수 1.5는 접근이 있어도 공급이 불안정한 점을 거칠게 넣은 시작값이다. 다른 하나는 접근률 통계가 못 잡는 나라의 근거 있는 값(`COUNTRY_OVERRIDE`)이다: 북한 0.1(NASA 지구관측소: 평양 말고는 거의 불빛이 없다), 예멘 0.47·우크라이나 0.79(NASA Black Marble 분석, Tarnas 외 2026: 평균 야간광 -53.3%·-21.0%), 시리아 0.3(2015년 위성 분석 -83%이고 지금 값은 모른다), 쿠바 0.65(Bloomberg 2026-02: 동부 도시 최대 -50%). 레바논·아프가니스탄·아이티·베네수엘라 0.6은 로이터가 전한 위성 분석에서 «큰 감소»라고만 했고 크기는 모르는 추정이다. 도시와 구역은 따로 덮어쓴다(`CITY_OVERRIDES`, `REGION_OVERRIDES`): 평양은 330만 대신 불빛 기준 30만에 면적 0.45, 하르툼·옴두르만은 야간광 -65~67%를 따라 0.34, 가자 지구는 SARI Global(2025-06)이 85% 넘는 감소를 보고해 0.15다. 이 값들은 통계에서 계산한 시작값이지 실측 밝기가 아니다. 나라를 더할 때는 근거를 스크립트 주석과 `meta.json`에 같이 적는다. 접근률 통계는 우크라이나·이라크·러시아·이란·팔레스타인을 100%로 적어 전쟁 정전을 못 잡는다. 이 표는 지금 화면에 쓰이지 않는다(아래 NASA 절). 한계: 도로는 큰 길뿐이고 도로 자료가 드문 지역(일부 아프리카·중앙아시아·러시아 내륙)은 도시 점과 면적만 보인다. 위성 야경이 보여 주던 시골 불빛·어선·가스 불꽃은 없다. 굵기·색·번짐·불투명도는 검은 배경에 놓고 유럽·미국·지구본 전체를 본 뒤 잡은 시작값이고, 실제 바탕지도와 겹친 모습은 못 봤다.
- 전 세계 야경은 피처마다 밤낮을 따로 가린다(2026-12-17). 예전엔 지도 중심 하나의 태양 고도로 켜고 꺼서, 지구 전체를 볼 때 중심이 밤이면 낮 쪽 도시에도 불이 들어왔다. 지금은 자료의 `la`·`lo`(도형 바운딩 박스 중심, 소수 1자리)로 불투명도 식 안에서 그 자리의 태양 고도를 계산한다(`nightWeightExpression`, 곡선은 `nightShadeWeight`와 같다). 태양 위치는 1분마다·이동이 끝날 때 식에 박아 넣는다. 낮 쪽 피처는 불투명도 0이라 그려지지 않는다. 긴 도로는 중심 하나로 정하므로 밤낮 경계에 걸친 도로는 통째로 켜지거나 꺼진다. 날짜변경선에 걸친 도형은 중심이 틀릴 수 있다. `la`·`lo`는 `scripts/build-night-lights-vector.py`의 `with_center`가 넣는다. 바탕지도 길·가로등 불빛(`CITY_GLOW_SPECS`)과 3D 건물 색은 줌 7 넘게 확대한 화면에서만 의미가 있어서 아직 지도 중심 하나로 정한다.
- 낮 쪽 햇빛(2026-12-16)은 새 레이어가 아니라 같은 `night-side-shade` 타일에 얹는다. 같은 태양 고도 값으로 칠하므로 경계가 어긋나지 않고, 알파는 낮은 해 쪽 최대 9%, 직하점 13%다(`daySunlightColor`, 코드 상수 `DAY_LIGHT_*_ALPHA`. 한때 16%·30%였다가 육지가 가려져 2026-12-17에 낮췄다). 따로 끄는 토글은 없다.
- 켜고 끄는 토글은 없다(2026-12-16). 레이어 패널 항목을 지웠고 저장된 `showNightSide` 값은 더 읽지 않는다. 초경량 모드에서도 켜 둔다. 초경량 모드와 약한 기기에서는 도시 점·도시 면적·큰 고속도로만 올리고 작은 도로 파일과 도시 둘레 번짐은 받지 않는다(`nightLightsGlobalSpecsFor`, `lite`). 레이어 캡 슬롯은 쓰지 않는다(배경 조명).
- 확대 야경(2026-12-16): 줌 7.5부터는 바탕지도 벡터가 맡는다(`CITY_GLOW_SPECS`, `nightSideLayer.ts`). 위 전 세계 야경은 줌 8.5~10.5에서 서서히 꺼진다. 2026-12-19 23:05 "야경 확대해도 밝게 보였으면 해", "어느순간 밝은게 안보여"로 줌 5~8 구멍을 메웠다: 히트맵 세기를 줌 5~11에서 0.75~1.0으로 유지(예전 줌 6 0.35·8 0.25), 전역 층 페이드 끝을 12→13, 도로선 상한 0.9→1.0·0.85→1.0·0.8→1.0, 번짐 0.28→0.5, 가로등·건물 점 상한 0.8~0.92와 점 크기 약 30% 상향, 시가지 면 0.08→0.16, 건물 면 0.1→0.24. `3d-buildings`(인텔 줌 13·지형 줌 14부터)가 불빛을 덮지 않도록 `placeNightLightsAboveBuildings`가 불빛 레이어를 건물 위로 올린다. 실제 야경은 가로등이 켜진 길의 그물이라 길을 가는 선으로 밝힌다: 큰 길(`motorway`·`trunk`·`primary`)은 줌 7.2부터, `secondary`·`tertiary`는 8.2부터, `minor`·`service`는 8.6부터(2026-12-17에 앞당기고 폭·농도를 올렸다 — 아래 「확대 야경은 점보다 길 선 그물이 먼저 읽힌다」 절). 모든 길 아래에 넓고 흐린 번짐 층(`night-road-bloom`, 줌 7.2부터)을 깔아 길이 촘촘한 시가지가 한 덩어리로 밝아지게 한다. 점묘(2026-12-16): 가로등과 건물 창을 바탕지도 타일의 길·건물에서 어디서나 점으로 찍는다. 미리 굽는 데이터도, 도시별 파일도 없다. 길에는 `symbol-placement: line`으로 일정 간격 점줄을 찍는데(`night-lamps-a`·`-b`는 골목 이상, `night-lamps-major`는 큰 길), 간격은 줌 14→17에서 8배(지표면 약 30·43·50m로 거의 고정)이고 두 줄의 주기를 달리해 자로 잰 듯 서지 않게 했다. 건물은 다각형마다 점 하나(`night-building-dots`, 줌 15부터)이다. 점 이미지(`nightLampSprite`)는 캔버스 없이 계산한 32×32 픽셀이고 색이 다섯 가지(나트륨 주황·호박·따뜻한 흰색·차가운 흰색·연두)라 `NIGHT_LAMP_PALETTES`에서 고른다. 길은 종류(`class`)로, 건물은 `id`와 `render_height`로 만든 값을 8로 나눈 나머지로 색을 고른다. 건물 쪽 값이 타일에 없으면 한 색으로 몰릴 수 있고 이 점은 화면에서 확인하지 못했다. 길 선과 시가지 면 색도 종류로 갈린다: 큰 길 주황, 간선 호박, 골목 따뜻한 흰색, 서비스 도로 차가운 흰색, 주거 주황·상가 푸른 흰색·공업 연두. 점 위치는 길과 건물에서 계산한 것이지 실제 가로등·창 위치가 아니다. 건물 윤곽은 줌 13부터 약하게, 시가지 면(`landuse`)은 옅은 바탕으로만 깐다. 처음엔 시가지 면만 칠했는데 동네 크기 얼룩이 되어 야경처럼 안 보여 길 중심으로 바꿨다. 낮에 보이면 안 되므로 `MapGlobeView`가 지도 중심의 태양 고도로 밤의 정도를 구해 이동이 끝날 때와 1분마다 `line-opacity`·`fill-opacity`를 바꾼다. 줌 7 넘는 화면은 몇 도 폭이라 중심 하나로 충분하다고 본 값이고, 밤낮 경계 위에서 확대하면 한쪽이 어긋날 수 있다. 시골 도로에도 선이 그려지는 한계가 있다. 줌 10 이상에서 촘촘함을 올린 값(번짐 0.28, 골목 0.8, 건물 0.34, 점 0.8·0.55·0.8)은 화면을 보고 잡은 게 아니라 시작값이다. 약한 기기·초경량 모드에서는 번짐 층 없이 길 선 세 종류(큰 길·중간 길·골목)와 큰 길 가로등만 올리고 줌 14까지만 그린다(`cityGlowSpecsFor`, `CITY_GLOW_LITE_MAX_ZOOM`, 2026-12-17에 12에서 14로 올림). 줌 14는 타일 원본 줌이라 이 소스에서 새 타일을 더 받지 않고, 시가지 면·골목 가로등·건물은 이 등급에서 뺀다. 전에는 줌 12 위에서 불빛이 사라져 일반 모드와 전혀 다르게 보였다. 실제 약한 기기에서의 부담은 재지 못했다.
- 전쟁 피해 지역의 불 꺼짐 이미지(ETH 건물 파손 추정을 구운 `warDarkness.ts`)는 2026-12-17에 코드·이미지·굽는 스크립트째 지웠다(필성 지시: 전쟁 지역의 어둠은 NASA 값을 따른다). 이유는 두 가지다. 어둠의 근거를 위성이 본 불빛 하나로 두려는 것이고, 이 층은 2024-02에서 끝나 그 뒤의 복구와 정전을 담지 못한다. 제거할 때 계산해 보니 도시 점에서는 NASA 위에 겹쳐 눌리지 않았다(도시 점 124곳 중 ETH가 5% 넘게 칠한 곳은 8곳). 마리우폴은 NASA가 0.99로 밝게 읽는데 ETH가 눌러 어둡게 해서 둘이 어긋났다. 건물 단위 파손 추정으로 2024년 이후를 채우는 시도(PWTT)는 건물 단위 AUC 0.788, 1km 칸 단위 0.75라 쓰지 못했다. 닫힌 #836 브랜치(`feat/pwtt-gap-scripts`)에 스크립트와 채점 기록이 남아 있다. 다시 살리려면 Zenodo 15088349의 ETH 자료를 받아 새로 굽는다.
- 밤 쪽 폭발 섬광(`StrikeFlashOverlay`, `src/lib/strikeFlash.ts`, 2026-12-16): 판정이 확인인 공습 불꽃이 15분 안에 올라왔고 그 자리의 태양 고도가 −6° 아래일 때, 1.8초 동안 주황 불빛이 번졌다 꺼진다(소리 없음, 동시에 3개까지). 페이지를 열 때 쌓여 있던 불꽃은 번쩍이지 않는다. 토글은 `showStrikeFlash`(기본 켜짐, 「지도 · 지명」, 레이어 캡 슬롯 안 씀). 초경량 모드는 끈다. 불꽃 아이콘 아래에 깔려 그 위를 가리지 않는다.
  - 불꽃 후보(2026-12-17): 드론·미사일·유도폭탄은 `liveuaConfirmedStrike`, 공습·로켓·포격·폭발은 `src/lib/strikeBlast.ts`가 따로 본다(`strikeFlames.ts`의 `strikeHit`이 둘을 이어 붙인다). 새 판별은 드론·미사일·유도폭탄 낱말이 있으면 손대지 않고, 요격·경보·훈련·미확인·예고·주장, 가스·공장 사고·불발탄 처리·우주 로켓·스포츠·사이버·기념일이면 버린다. 폭발과 로켓은 공격·군·무장 세력 같은 전투 낱말이 같이 있어야 하고, 로켓은 맞았다는 낱말도 있어야 한다. 분류 태그만 있고 본문에 낱말이 없으면 안 받는다. 섬광의 나머지 조건(확인 판정, 15분, 밤)은 그대로다. 전쟁 보고서·큰 타격 판별(`majorStrike`, `buildTheaterSitrep`)은 옛 판별을 계속 쓰므로 거기에는 공습·포격이 안 들어간다. 낱말 목록은 사례 몇 개로 잡은 시작값이다. 피드에서 오탐이나 누락을 보면 `strikeBlast.test.ts`에 한 줄을 더하고 고친다.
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

## 해가 비치는 바다·호수·하천은 번쩍인다 (2026-12-18, 2026-12-19 실시간 WebGL로 교체)

지구 전체가 보이는 줌에서 바다가 어디서나 같은 색이라 해가 어디 있는지 읽히지 않았다. 실제 물은 해 방향 S와 카메라 방향 V의 이등분 벡터 H = normalize(V + S)가 가리키는 자리(정반사점) 주변만 밝다. 표면 법선 n이 H에 가까울수록 (n·H)^k로 세진다. 2,000km 상공에서 본 반사광은 두 갈래다 — 넓고 부드러운 따뜻한 헤일로 (n·H)^24·알파 0.18 + 좁고 밝은 은금빛 코어 (n·H)^140·알파 0.40, 합 상한 0.52. 해가 지평선 아래이거나 그 점이 지구본 림이면 smoothstep으로 서서히 0이 된다(해 sin 0~0.14, 림 0~0.10).
- 코드는 `src/lib/oceanGlint.ts` — MapLibre 커스텀 레이어(`ocean-glint`, `renderingMode: "2d"`) 하나다. 예전처럼 타일을 구워 `setTiles`로 갈아 끼우지 않는다. 프레임마다 `defaultProjectionData.mainMatrix`(vertical-perspective globe: 단위 구 → 클립)를 64비트로 반전해 화면 픽셀의 시선 광선을 만들고, 구와 교차해 그 픽셀의 n·V를 정확히 구한다. 중심·베어링·피치·고도가 행렬에 다 들어 있으므로 **드래그·회전·줌 중에도 반사광이 물 표면에 붙어 실시간으로 미끄러진다**(movestart에 끄지 않고, 줌 6.5에서도 숨기지 않는다). 도시 3D 건물용 mercator 전환 중(`variantName !== "globe"`)에만 비운다.
- 태양 방향은 `solarTerminator.subsolarPoint(Date.now())`(15초 캐시), 2분마다 `triggerRepaint`로 한 프레임 다시 그린다.
- 물 마스크: ① 전역 `public/data/water-mask-4096.png` — Natural Earth 1:10m 육지·호수·하천을 등장방형 4096×2048(0.088도≈10km, 255=수면)로 굽는다(`scripts/build-water-mask.py`, 원본 GeoJSON은 `scripts/data/water-mask-src/`에 캐시·gitignore). 셰이더가 `uv = (lon/360+0.5, 0.5 - lat/180)`로 선형 표본한다. 카스피해·오대호·바이칼·빅토리아호 등 주요 호수와 굵은 하천이 들어간다. ② 지역 마스크 — 줌 5.5 위에서는 스타일의 벡터 `water`(fill)·`waterway`(line) 레이어를 `queryRenderedFeatures`로 받아 현재 시야 메르카토르 사각형(시야×1.35)에 1024×1024 캔버스로 다시 긋는다(호수 구멍 evenodd, 하천 선 굵기는 class별 실제 폭을 줌 배율로 나눈 값). `water` 면 폴리곤은 넓은 강(한강 본류·템스·아마존 등)의 실제 폭 그대로 두고, `waterway` 선은 그보다 훨씬 가는 class별 기준 폭(river 0.12 > canal 0.05 > stream 0.02 > drain 0.012 > ditch 0.008km)을 0.3~10px로 자른다. stream은 줌 10.5, drain 11.5, ditch 12 미만에서 아예 긋지 않고, 계절 하천(`intermittent`)은 0.6배, 지하 구간(`brunnel=tunnel`)은 생략한다(`riverMaskWidthPx`). 바탕지도와 같은 해안선이라 가까이서도 물 위에만 앉는다. 두 마스크 모두 경위도로 표본하므로 드래그 중에도 지리 위치에 붙어 있고, 지역 사각형 밖은 전역 마스크가 덮는다. `moveend`에서 다시 굽고 `move`/`idle`에서는 시야가 사각형을 벗어났을 때만 500ms 간격으로 다시 굽는다.
- 줌과 무관하게 켜져 있고, 가까이서 화면이 반사광으로 가득 차지 않도록 세기 계수 `glintZoomStrength`만 줌 4→16에서 1→0.68로 완만히 낮춘다(`OCEAN_GLINT_ZOOM_STOPS`). 0이 되는 줌은 없다.
- 미세 물결(마이크로 리플): 반사각(n·h)을 계산할 때만 법선을 구면 위 겹친 파면 8겹(낮은 주파수의 warp로 위상을 구겨 유기적 결)의 접선 기울기로 살짝 흔든다(`glintRippleParams(zoom)`: 파수 110 cycles/rad에서 줌 1단계마다 2배, 가까이서는 0.35 낮춤, 상한 140000; 진폭 0.016→0.04rad). 같은 물결 위상(sin)으로 밝기도 `1 + crest·amp·5`만큼 은은하게 흔들어, 포화된 반사 코어에서도 물결 결이 보인다. 물 마스크·페드는 원래 법선으로 계산한다.
- 레이어는 `night-side-shade` 바로 아래에 놓여 밤 쪽 어둠이 반사광을 누른다. 약한 기기(`extrasFit` false)·초경량 모드·밤 경계를 끈 경우에는 올리지 않는다.
- 한계: 구는 매끈한 단위 구(지형 고도 없음)라 잔물결은 절차적 법선 흔들림으로만 표현하고 파도·바람·구름의 실제 분포나 세기 차이는 없다. 하천·해안선은 지역 마스크가 바탕지도 타일을 받은 뒤에야 정밀해지고, 그 전에는 전역 마스크(약 10km) 해상도다. 예전 0.5도 비트 격자(`oceanMaskData.ts`)와 `scripts/build-ocean-mask.py`는 지웠다(호수·하천이 뭉개져서).

## 약한 기기에서는 장식을 끈다 (2026-12-16)

내장 그래픽 PC에서 메모리가 모자라 WebGL 컨텍스트가 죽고 화면이 하얘졌다. `deviceFitsExtras()`(`src/lib/cloudAutoPolicy.ts`, 구름과 같은 기준)가 false면 별·은하수·행성 캔버스를 그리지 않고, 야경 불빛은 도시 점·면적·큰 고속도로만 올리고, 폴리마켓 목록은 대표 마켓 하나만 미리 받는다. 저장된 레이어 설정과 상관없이 적용한다. 밤 음영, 낮 햇빛, 해·달은 계산뿐이라 그대로 둔다.

## 오른쪽 속보 데스크는 탭으로 나뉜다 (2026-12-16)

`LiveFlashDesk`는 한 줄 탭 넷(속보·인물·예측시장·공식 문서)으로 나뉜다. 처음 열리는 탭은 속보다(`initialTab`으로 바꿀 수 있고 테스트가 쓴다).
- 속보 탭에는 분류별 목록만 있다. 예측시장에 연결된 기사는 예측시장 탭의 「예측시장 연동」 묶음으로 가며, 두 탭에 겹쳐 나오지 않는다. 인물 탭은 `KeyVoiceStrip`, 공식 문서 탭은 `ThinkTankBriefStrip`·`NewDocsNavGroup`·`DiplomacyNavGroup`이다.
- 맨 위 판정 요약은 글줄 대신 막대와 칩이다. 기사가 없으면 막대를 그리지 않는다.
- 메일 신청은 맨 아래 한 줄이다(`data-desk-briefing-signup`).
- 색은 아직 양피지(`cv-paper`)다. 어두운 면으로 옮기는 일은 별도 PR이다.

## 속보 소리는 화면에 선 속보에만 난다 (2026-12-16)

`src/lib/arrivalWatch.ts`가 새 속보를 감지하면 배너가 실제로 선 건에만 경보음(`playArrivalVoice`, 갈래는 아래 «Flash 경보음은 종류마다 다르다»)을 낸다. 랜딩 막이 덮고 있어 배너가 안 서면 소리도 없다. 금융 시황만 다룬 기사는 배너가 없고 한 줄 알림만 뜨므로 데이터 알림음(`playArrivalTick`)만 낸다.
- 속보음이 6초 안에 울렸으면 양피지 창(`ParchmentLetter`)이 열려도 모스 타전음을 건너뛴다(`arrivalBreakingRecentlyPlayed`). 한 속보에 소리가 두 번 겹치지 않게 하려는 것이다.
- 앱 음소거·모션 줄이기·브라우저가 소리를 막은 경우는 예전처럼 소리만 건너뛰고 배너는 뜬다. 막힌 소리를 푸는 안내는 아직 없다.

## Flash 경보음은 종류마다 다르다 (2026-12-19)

필성 지시로 Flash 경보음을 다섯 갈래로 나눴다. 모두 Web Audio 합성이고 음원 파일은 없다. 소리는 `src/lib/alertVoice.ts`가 만들고, 어느 갈래인지는 `src/lib/alertSoundFamily.ts`가 고른다.
- 지정학 속보(`geo`): 모스 타전음 2초. 1kHz 신호음으로 «FLASH»를 모스 부호로 친다. BGP 경보도 여기다.
- 거시경제·투자(`macro`): 입금음 «차-칭». 동전 쓸리는 잡음 뒤에 높은 종 두 개가 4도 위로 올라간다. 매크로 결과·연결 시장 급변(`alert.macro`의 `result`·`spike`), 거시 큰 속보(`isMajorMacroTitle`), 국책 투자(`capex`), 1차 공시·FMS(`filing`)가 쓴다.
- 거시 일정(`schedule`): 발표 당일·전날 알림(`alert.macro.trigger === "imminent"`)은 초인종 «딩동». E6에서 C6로 내려가는 두 음, 0.5초.
- 폭락(`crash`): 1.3kHz에서 110Hz로 뚝 떨어지는 하강음과 끝의 낮은 «쿵». 폴리마켓 급락, 실물 시장 급락, 거래 정지·뱅크런 같은 거시 속보.
- 급등(`surge`): 위로 꺾여 올라가는 두 음. 폴리마켓 급등, 실물 시장 급등.
- 세기는 둘이다. 위쪽 경보가 선 것은 `flash`(온전한 소리), 폴리마켓 카드만 뜨는 작은 급변은 `urgent`(같은 음색 한 번, 작게). 경보가 안 선 소식은 예전처럼 데이터 알림음(`playArrivalTick`)만 난다. 모스를 뺀 소리는 0.5초 안에 끝나고, 층 하나의 봉우리는 0.3 아래다.
- 같은 경보는 id로 한 번만 운다. `arrivalWatch`와 `FlashAlertOverlay`가 같은 경보로 둘 다 부르기 때문이다. 폴리마켓 급변은 카드 소리가 방금 났으면 테두리에서 다시 울리지 않는다. 예전 급변음 밑의 사이렌은 뺐다.
- 소리를 끄는 단추는 기존 음소거(`SoundMuteControl`, `cv-sound-enabled`)다. 폴리마켓 급변음은 따로 끌 수 있다(`spikePrefs`).
- 한계: 실제 스피커로 들어 보지 못했다. 음높이·길이·음량은 코드로 정한 시작값이다.

## 속보 양피지는 중대한 속보에만 (2026-12-19)

화면 한가운데를 덮는 속보 양피지(`BreakingFlashParchment`)는 위쪽 가운데 경보와 같은 문턱(`bannerSeverity` 3 이상)을 넘은 속보에만 뜬다(필성 지시). 판별은 `src/lib/news/majorBreakingFlash.ts`, 거르는 곳은 `useBreakingFlashController`다. 외교·훈련·선거(1)와 사이버·소요(2)는 S급이어도 양피지로 열지 않는다. 등급·신선도 검사(`shouldOpenBreakingFlash`)는 그대로다.
- A4 원문 창의 모스 타전음은 2.6초에서 5초로 늘렸다(`OFFICIAL_RECORD_TELEGRAPH_MS`).

## 위쪽 가운데 경보는 큰 것만, 큰 것부터 (2026-12-17)

새 속보가 들어올 때마다 테두리가 타오르고 배너가 서면 큰 사건이 묻힌다. 위쪽 가운데 경보(배너·테두리·속보음)는 심각도 3인 속보만 세운다. 판별은 `src/lib/bannerSeverity.ts`, 고르는 곳은 `arrivalWatch.ts`의 `pickBannerArrival`이다.
- 3(경보): 핵 실험·경보, 제목에 실제로 벌어진 타격·침공·학살이 있는 속보, 봉쇄·통항 중단, 쿠데타·계엄·테러, 북한 탄도미사일 발사, 신무기(시험발사·실전배치·전장 첫 사용·개발 발표, `isWeaponsFlashText`), 군사교리·핵 사용 원칙 변경(교리 낱말과 바꿨다는 동사가 제목에 같이), 거시경제 큰 속보(중앙은행 금리 결정, 긴급 인하·인상, 디폴트·뱅크런·신용등급 강등, 서킷브레이커·거래 정지, 침체 진입, 유가·금·비트코인 5% 넘는 급변이나 기록 경신. `isMajorMacroTitle`), 확인된 큰 타격 분류(`strike`). 2(사이버·소요)와 1(외교·훈련·선거·배치)은 아래 한 줄 알림에만 남고, 0(스포츠·연예·사설·일상 포격)은 한 줄 알림에도 올리되 경보 후보가 아니다.
- 경고·위협·가능성처럼 아직 안 벌어진 이야기는 제목에 있으면 3이 못 된다. 타격은 제목이 말해야 하고, 본문의 «hit»·«killed» 한 낱말로는 경보가 서지 않는다.
- 한꺼번에 여러 건이 오면 심각도가 큰 것이 먼저고, 같은 심각도면 예측 마켓과 걸린 글이 먼저다. 경보가 안 선 도착에는 속보음 대신 데이터 알림음이 난다.
- 거시 속보는 제목이 사건을 말해야 한다. 지수가 몇 포인트 움직였다, 실적이 나왔다, 금리 결정을 «앞두고»·«예상» 같은 시황과 전망은 시황 필터(`financeOnlyNoise`)가 계속 빼고, 금리 결정처럼 사건이 제목에 있는 것만 그 필터를 통과한다.
- 거시경제 일정 경보(FOMC·CPI·고용·PCE·ECB·BOJ·OPEC+ 발표 D-0·D-1)는 `MacroBannerWatcher`가 `announcementCalendar.ts`로 따로 세우고, 이 기준을 거치지 않는다. 폴리마켓 급등·급락 경보(`usePolymarketSpikeAlerts`)도 마찬가지다.
- 낱말 목록과 3이라는 문턱은 사례 몇 개로 잡은 시작값이다. 피드에서 큰 사건이 안 뜨거나 작은 일이 뜨면 `bannerSeverity.test.ts`에 제목을 한 줄 더하고 고친다. 실제 피드로는 확인하지 못했다.

## 속보 배너를 누르면 사건 파일도 열린다 (2026-12-19)

위쪽 속보 배너를 누르면 지구본이 그 자리로 날아가 착지한 뒤 그 속보의 양피지 사건 파일이 열린다. 매크로 배너(`alert.macro`)를 누르면 매크로 리포트가, 실물 시장 급변 배너(`alert.marketSurge`)를 누르면 겹침 차트가 열리는 동작은 그대로다.
- 누른 뒤 할 일은 `FlashAlertOverlay.tsx`의 `activateFlashBanner`에 모여 있다. 속보 배너는 `onFlyTo`(좌표가 있을 때)와 `onOpenBreakingDossier`를 차례로 부르고 배너를 내린다. 좌표가 없어도 사건 파일은 열린다.
- 배너는 `arrivalWatch`가 `pushFlashAlert`로 세우면서 원본 속보 id(`newsId`), 원문 주소(`url`), 발행 시각(`publishedAt`)을 함께 싣는다. `deskItems`의 `url`과 `times.publishedAt`을 그대로 넘긴 값이다.
- `GlobeDashboard`의 `openAlertDossier`가 `src/lib/news/flashAlertDossier.ts`로 뉴스 목록(`deskNewsPool`)에서 같은 속보를 id → 원문 주소 → 제목 순으로 찾고, 없으면 배너가 들고 있는 값으로 `NewsStreamItem`을 하나 만들어 `openNewsDossier`로 연다. 라이부아맵·UKMTO처럼 뉴스 목록에 없는 속보는 사건 스택에 같은 id가 있어 그 사건 파일이 열린다.
- `openNewsDossier`가 `flyThenOpen`으로 좌표를 넘기므로 사건 파일은 착지·펄스 뒤에 열린다. 배너의 `onFlyTo`가 먼저 같은 자리로 날려도 `flyThenOpen`의 비행이 이어받는다. 사건 파일 핀 좌표는 제목에서 다시 읽지 않고 배너가 맞춘 좌표를 넘긴다(`options.point`).
- 속보 배너의 버튼 글자는 «위치로 가기»에서 «사건 파일 열기»로 바꿨다. 좌표가 없던 속보도 이제 누를 수 있다.
- 한계: 실제 배너를 띄워 사건 파일이 열리는 모습은 화면으로 보지 못했고 단위 테스트로만 확인했다.

## 지도 카드도 날아간 뒤 멈추고 창이 열린다 (2026-12-19)

「먼저 날아간 뒤 → 착지 펄스 → 창」 순서(§속보 배너 위의 flyThenOpen)를 속보 수신함·지도 마커 밖의 카드에도 넓혔다. 순서는 `src/lib/flyThenOpenSequence.ts`가 잡고, `hooks/useFlyThenOpen`이 지도·DOM을 이어 준다.
- 착지 신호는 카메라 `change`(목표 자세 도달)와 MapLibre `moveend` 둘 다 받는다. 두 다리 아크의 첫 `moveend`는 목표 자세가 아니라 거른다. 상한 타이머(`FLY_OPEN.capMs`, 900ms)가 남아 있고, 다른 카드를 누르면 앞 시퀀스는 버린다(창은 열지 않는다). 지도 클릭·ESC는 연기를 건너뛴다.
- 상세 창은 `src/components/globe/MapCardDetailParchment.tsx`(ParchmentLetter)이고, 문구는 `src/lib/mapCardDetail.ts`의 builder가 만든다. 새 사실을 만들지 않는다 — 자료에 없는 값은 비우거나 «명시되지 않음»으로 적는다.
- **에너지 시설 지진·열점 이상**(`EnergyAnomalyPanel` 줄과 대형 지진 줄, 지도 위 energy-anomaly 마커) → `buildEnergyAnomalyDetail` / `buildMajorQuakeDetail`.
- **5대양 군사 해양활동**(`NavalActivityPanel` 카드, 지도 위 naval-activity 핀) → `buildNavalActivityDetail`. 카드를 누르면 그 자리에서 펼치지 않고 창이 뜬다(예전 inline 펼침은 `onOpenItem`이 없을 때만).
- **인터넷 차단 경보(IODA)·사전 BGP 라우팅 경보**(`InternetOutagePanel`, `BgpRoutingSection`) → `buildInternetOutageDetail` / `buildBgpRoutingDetail`.
- **UKMTO·NAVAREA·군사훈련 통제구역 브리프**(`useMaritimeAlertBriefs`의 `openUkmtoBrief`·`openNavareaBrief`·`openMilitaryZoneBrief`) → `flyThenOpen`으로 연다. UKMTO 빗금 클릭은 이 길(`openUkmtoBrief`)이고, UKMTO 피격 알림 「예」와 시그널 데스크의 UKMTO 항목(`ukmto:<id>` 카드·UKMTO 탭 행)은 `openUkmtoAlertA4`로 해역에 줌인 비행한 뒤 `UkmtoOfficialA4Modal`을 연다. 좌표가 없거나 `pinHidden`이면 비행 없이 공문만 열고, 매칭되는 UKMTO 원본이 없는 `ukmto:<id>`는 기존 양피지 사건 파일로 내려간다. 선박 사건(UKMTO 포함) 줄을 누르면 펼침(`stackSelectedId`)과 양피지가 착지 뒤에 함께 열린다.
- **군사 훈련 마커**(`military-exercise-html`) → `flyThenOpen`으로 훈련 브리프 양피지를 연다. 예전에는 창이 먼저 열리고 지도가 따라갔다.
- 속보 수신함 「핵심 인물」 카드는 `onSelect`만 부른다. `onFlyToCoords`를 함께 부르면 비행이 두 번 걸려 착지 전에 창이 떴다.
- 창이 열리는 카드는 `onOpen*` 핸들러가 없으면 예전처럼 `onGoToLocation`으로 이동만 한다(SSR 테스트 호환).

## 하단 속보창의 사건 파일은 옆으로 열린다 (2026-12-25, 필성 지시)

하단 속보창에서 좌표가 있는 기사를 누르면 착지를 기다리지 않는다. 왼쪽에서는 지도가 그 자리로 날아가고, 같은 순간 오른쪽에서 사건 파일 창이 밀려 들어온다. 위 「먼저 날아간 뒤 → 착지 펄스 → 창」 순서의 예외다.
- 판단·창 너비·지도 여백·착지 신호는 `src/lib/dossierSideMotion.ts`에 있다. 화면 너비 1100px 이상인 데스크톱에서, 모션 줄이기가 꺼져 있고 좌표가 있을 때만 옆으로 연다. 좌표가 없으면 예전처럼 창만 열리고, 폰·좁은 창은 예전 길 그대로다.
- 창은 화면 오른쪽 일부(화면 너비의 52%, 560~920px)만 덮는다. 지도 캔버스 크기는 바꾸지 않고 MapLibre `padding`으로 중심을 왼쪽으로 비켜 둔다. 그래서 지도를 다시 맞추는(resize) 일이 없다. 여백은 `flyTo`의 `camera.padding` → `pointOfView`의 `padding`으로 내려가고, 창이 사라지면 대시보드가 건 손(`setDossierSideReleaser`)이 0.42초 동안 거둔다.
- 순서는 `flyThenOpenSequence`의 `openWithFlight`가 잡는다. 비행을 먼저 건 다음 창을 열고, 착지 펄스·록온 틱은 그대로 착지 때 난다. 이미 그 자리를 보고 있어도 여백을 걸려고 짧게 한 번 움직인다.
- 렌더를 아끼는 방법: 창(`components/globe/DossierSideFrame.tsx`)은 `transform`만 움직이고 `contain`으로 창 안 레이아웃을 가둔다. 처음에는 제목·출처만 있는 껍데기를 그리고, 창이 다 들어오고 지도가 착지한 뒤 다음 빈틈에 사건 파일 본문을 한 번 그린다. 착지 신호는 컴포넌트 밖 저장소에 두어 대시보드와 속보 수신함은 다시 그리지 않고 이 틀만 다시 그린다. 둘 다 못 받아도 1.1초 안에 본문을 그린다.
- 창 안에서는 화면 너비 기준 2단을 접는다(`ParchmentDossier`의 `stacked`). 왼쪽 지도를 계속 쓸 수 있게 초점을 가두지 않고, Esc로 닫는 것은 같다.
- `src/lib/dossierSideMotion.test.ts`와 `flyThenOpenSequence.test.ts`의 「옆으로 열기」가 지킨다.
- 한계: 실제 화면에서 부드러운지, MapLibre 지구본 투영에서 `padding`이 목표를 왼쪽 가운데에 앉히는지는 이 작업 환경에서 보지 못했다(브라우저 없음). 단위 테스트로 순서와 값만 확인했다.

## 거시 일정 경보는 결과까지 띄운다 (2026-12-17)

일정 경보(`MacroBannerWatcher`, D-0·D-1)는 «오늘 발표»까지만 알리고 숫자를 말하지 않았다. 발표가 나오면 실제 결과를 위쪽 가운데 배너로 한 번 띄운다. 코드는 `src/lib/macroResultAlert.ts`(고르기·띄우기), `src/lib/macro/releaseResult.ts`(원문 해석), `releaseResultFetch.ts`(서버에서 읽기), `/api/macro-release?id=<일정 id>`다.
- 결과를 읽는 일정은 FOMC·미 CPI·미 고용(NFP)·미 PCE·BOJ다. FOMC는 연준 성명 페이지(`monetary<yyyymmdd>a.htm`, 발표 전에는 404), BOJ는 일본은행 성명(`state_<연도>/k<yymmdd>a.htm`)에서 금리 결정 문장을 읽는다. CPI·고용·PCE는 FRED 월간 계열을 읽고, 마지막 관측월이 발표 전달일 때만 «나왔다»고 본다. 변동률은 지수에서 계산한 값이라 공식 발표와 0.1%p 다를 수 있고, 배너 둘째 줄에 «지수로 계산»이라고 적는다. 고용 증감은 수정된 직전 월 대비다.
- ECB와 OPEC+는 읽을 공식 주소를 확인하지 못해 이 경로에 없다. 두 결과는 뉴스 피드에 중앙은행 금리 결정이나 감산 기사가 올라와 `bannerSeverity`를 통과할 때만 뜬다. BOJ도 4·7·10월 회의는 PDF라 같다.
- 성명 문장이 달라 해석하지 못하면 `unavailable`이고 배너는 서지 않는다. 방향이 문장에 없는 BOJ 변경은 «인상»·«인하»를 지어내지 않고 «변경»으로 적는다. 시장 예상치와 비교하는 문구는 없다(예상치 자료가 없다).
- 발표일(UTC)과 다음 날까지 1분마다 묻는다. 서버는 나온 결과를 12시간, 아직 없음을 45초 캐시한다. 띄운 결과는 `localStorage` `cv-macro-result-shown`에 적어 새로고침해도 다시 띄우지 않고, 결과가 나온 일정의 «오늘 발표» 배너는 더 띄우지 않는다.
- 배너를 누르면 일정 배너와 같은 매크로 양피지 리포트가 열린다. 폴리마켓 급변 배너는 그대로다.
- 이 경로는 실제 원문 서버로 확인하지 못했다. 성명 페이지 문장 두 가지(연준 2026-12-09, BOJ 2026-03-19)와 FRED CSV 형식은 웹에서 읽어 맞췄고, 서버에서 받는 모습은 못 봤다. 다음 발표일에 배너가 안 뜨면 `/api/macro-release?id=...` 응답부터 본다.
- 색(2026-12-18, 필성 제안): 매크로가 붙은 알림(일정 D-0·D-1, 결과, 연결 시장 급변)은 배너의 왼쪽 막대·속보 딱지와 화면 테두리·스캔선이 파란색(`cv-info`, `#4589FF`)이다. 지정학 속보는 그대로 붉은색·주황이다. 세기·길이·소리는 종류(`kind`)가 정하고 색만 `flashTone`(`flashAlert.ts`)이 `macro`로 갈린다. 딱지 글자는 그대로 «속보»다. 색 값은 화면을 보고 잡은 게 아니라 시작값이다.

## 같은 사건은 알림 한 번 (2026-12-17)

속보 배너·테두리 번쩍임·소리는 기사 id가 아니라 사건 단위로 한 번만 나간다. 다른 매체가 이어 내거나 제목만 고쳐 다시 올라온 글은 id가 달라서 예전엔 매번 새 알림이었다.
- 기억은 `src/lib/flashAlertEvents.ts`에 있고 `pushFlashAlert`가 알림을 세우기 직전에 `hasRecentEventAlert`로 묻는다. 같은 사건이면 `null`을 돌려주므로 `arrivalWatch`는 소리도 내지 않는다(소리는 알림이 실제로 섰을 때만 난다는 규칙 그대로). 알림이 섰을 때만 `rememberEventAlert`로 기억한다.
- 같은 사건의 기준: 정리한 제목이 같음, 제목 또는 매칭 글(제목·본문·원문)의 의미 있는 낱말이 3개 이상이고 적은 쪽의 절반 이상 겹침, 좌표가 150km 안이면 2개 이상·40% 이상 겹침. 한글은 조사를 뗀 낱말로 센다. 이 숫자는 실측이 아니라 시작값이다. 피드에서 다른 사건이 삼켜지거나 같은 사건이 또 뜨면 `flashAlertEvents.test.ts`에 한 줄을 더하고 기준을 고친다.
- 속보는 6시간, 시장 급등·급락은 1시간 기억한다. 시장 알림은 마켓 질문 문장이 같을 때만 같은 사건이다. 낱말이 비슷한 다른 마켓은 막지 않는다.
- 기억은 탭 안 메모리라 새로고침하면 비워진다. 새로 열었을 때 이미 쌓인 속보는 원래 `arrivalWatch`가 알리지 않는다.

## 인텔 | 지형 토글은 베이스맵 모드다 (2026-12-19)

하단 레이어 바(`ExternalLayerChips`)의 「인텔 | 지형」 토글이 `basemapMode`를 바꾼다(PerfPrefs `basemapMode`, `savePerfPrefs`). 2026-12-19 PR #971은 별도 `globeViewMode`를 두고 지형 모드에서 `hideIntelOverlaysForTerrain`으로 속보 핀·열점·항모를 숨겼는데, 사용자 지시로 바로잡았다: "반대인데.. 내가 말한 인텔은 시커먼 지구본 색에 지형색 싹 안나오고 (맵리브레 기본색에 가까움) 구름이랑 야경만 뜨는건데", "둘다 열점이랑 속보 핀 항모 다 나와야함".
- **인텔(`basemapMode="intel"`, 기본)**: OpenFreeMap Dark 다크 벡터 지구본. 위성 사진·Blue Marble·산맥 hillshade를 올리지 않는다(`applyBasemapSatelliteImagery`가 intel이면 위성·Blue Marble 레이어를 `removeLayer`가 아니라 `visibility: none`으로 숨긴다). 야경·구름·열점·속보 핀·항모·뉴스 마커·체크박스 6개는 그대로.
- **지형(`basemapMode="terrain"`)**: OpenFreeMap Liberty 위에 NASA Blue Marble(저줌) + Esri World Imagery(줌 3.5~). `TERRAIN_SATELLITE_*` 상수와 hillshade가 지형 모드에서 켜진다. 야경·구름·열점·속보 핀·항모는 인텔과 똑같이 올라간다.
- **위성 레이어 숨김 캐시(2026-12-19)**: 인텔로 갈 때 `SATELLITE_IMAGERY_LAYER_ID`·`BLUE_MARBLE_LAYER_ID`를 지우지 않고 visibility만 none으로 둔다. 지형으로 돌아오면 마지막 지형 서명이 남아 있는 동안 paint를 다시 칠하지 않고 visibility만 visible로 되살린다(이미 같은 상태면 `setLayoutProperty`도 부르지 않는다). 지우면 MapLibre 소스의 타일·텍스처 캐시가 버려진다. 단, 실제 인텔↔지형 전환은 `mapStyleUrl`이 Dark↔Liberty로 바뀌어 react-map-gl이 `setStyle`을 불러 스타일을 새로 읽으므로, 그 경우 레이어는 새로 만들어지고 타일은 브라우저 HTTP 캐시에서 다시 쓰인다.
- **3D DEM 저줌 경량화(2026-12-19)**: `TERRAIN_MIN_ZOOM`을 5.0에서 6.5로 올리고 `shouldEnableBasemapTerrain`은 `zoom >= 6.5`이고 `!ultraLite`일 때만 true다(초경량은 지형 모드여도 DEM을 켜지 않는다). 저줌에서는 `setTerrain(null)`이라 DEM 메쉬를 굽지 않고, `zoom` 이벤트에서 `applyTerrainForMap`을 불러도 `applyBasemapTerrain`의 현재 상태 비교(`getTerrain` 또는 `lastTerrainKey`)가 이미 켜져/꺼져 있으면 no-op이라 경계를 넘을 때만 `setTerrain`이 불린다.
- 오버레이 숨김은 없다(`useGlobeMapGlobeProps`는 `basemapMode`와 무관하게 모든 props를 그대로 넘긴다). `globeViewMode.ts`는 없앴다.
- 하단 `인텔 | 지형` 토글은 `basemapMode`/`onBasemapModeChange`를 쓴다. `data-globe-view-mode`·`data-globe-view-toggle` 속성은 예전 선택자 호환용으로 함께 남긴다.
- **인텔도 실시간 낮/밤이 바뀐다**: `nightSideLayer.ts`의 `night-side-shade`가 톤을 받는다(`applyNightSide(map, { on, sun, tone })`, 타일 주소 호스트 `sun`=지형 / `intel-sun`=인텔). 인텔 톤은 낮 쪽을 위성색 없이 짙은 다크 슬레이트·네이비(`INTEL_DAY_LIGHT_*`: [72,96,128]→[96,128,172], 알파 0.10→0.20)로만 살짝 들고, 밤 쪽은 더 깊은 블랙(`INTEL_NIGHT_NAVY_RGB` [3,6,12], 알파 0.95 — 2026-12-19 23:05 "인텔모드도 야경 지형모드 급"으로 [1,3,8]·0.97에서 한 단계 올렸다)으로 눌러 야경 불빛이 선명하게 대비된다. 야경 불빛 레이어(`NIGHT_LIGHTS_GLOBAL_SPECS`·`CITY_GLOW_SPECS`·`nightBuildingColor`)는 두 모드가 같은 값을 써서 밝기가 바탕 모드에 따라 달라지지 않는다. 지형(위성)은 기존 `terrain` 톤(따뜻한 흰빛 0.09~0.13, 남색 [3,6,15] 0.94) 그대로다. `MapGlobeView`의 `nightToneForMode(basemapMode)`가 모드를 톤으로 넘긴다.
- viewerMode(지정학·역사·지경학·항적)를 바꿔도 저장된 `basemapMode`를 되돌리지 않는다(예전 `basemapMode="intel"` 강제 효과 제거).
- 이 숫자·색은 화면을 보고 잡은 값이 아니라 시작값이다. 실제 Vercel 배포 화면 확인 전이다.

## 일반 모드 확대·회전 화면 깨짐은 3D terrain × vertical-perspective였다 (2026-12-20)

강필성 님이 2026-12-20 01:36 KST에 "일반모드 돌릴때 화면 확대나 돌릴때 깨지는 이유 알아내서 수정"이라고 지시해 독립 MapLibre 6.17 하네스(headless Chromium + SwiftShader, `/workspace/normalglitch`)로 재현했다.
- **원인**: 일반 모드(`ultraLite=false`)는 줌 6.5 이상에서 3D DEM terrain(`setTerrain`)을 켜고, 투영은 `vertical-perspective`(항상 구)로 고정돼 있었다. MapLibre GL JS 6.17은 vertical-perspective 위의 3D terrain을 지원하지 않는다(`vertical_perspective_transform.ts` — `warnOnce('terrain is not fully supported on vertical perspective projection.')`). 이 조합에서 RTT 지형 메쉬가 타일을 잘못 감싸 벡터 fill이 거대한 쐐기·검은 면으로 찢어지고(줌 7~12 정지 화면에서도, 회전·피치 중에는 화면 대부분이 검게 사라짐, `before-vp-2.png`), terrain을 끄거나 `globe`/`mercator`로 바꾸면 정상이다. ultraLite는 terrain이 꺼져 있어 이 깨짐이 없었다.
- **수정**: `BASEMAP_GLOBE_PROJECTION`을 MapLibre 적응형 `globe`로 바꿨다. 줌 11 아래는 같은 vertical-perspective 구 렌더링이고 줌 11~12에 mercator로 넘어간다(구의 곡률은 줌 11에서도 1440px 화면 기준 1.5px 이하). 적응형 globe는 같은 구 셰이더를 쓰면서 terrain이 정상 동작한다(줌 8·9.5·10.5·11.5·12·17 실측). 폴백 빌드가 vertical-perspective로 끝나면 `applyBasemapTerrain`이 terrain을 켜지 않는다.
- **함께 제거**: PR #960의 줌 15.5 `globe ↔ mercator` 전환(`setHighZoomMercator`·`handleMove`의 setProjection)은 vertical-perspective의 줌 16.4 절두체 NaN을 피하려던 것이다. 적응형 globe는 줌 11~12부터 이미 mercator라 이 전환이 필요 없고, `setProjection`이 모든 tileManager를 reload해 줌 도중 타일이 비던 문제도 없어졌다.

## 낮 쪽 지도는 사진 질감과 국경·도시가 읽힌다 (2026-12-17)

지형(terrain) 위성 베이스맵(`src/lib/basemapMode.ts`)에서 낮에 해가 비치는 쪽이 밋밋해 땅과 바다 질감, 국경, 도시가 안 읽혔다. 원인은 위성 사진이 42~54%만 깔린 것, 저줌에서 바다 남색 면이 55~82%로 위성 바다를 덮은 것, 햇빛 흰 안개가 최대 30%인 것, 국경선이 스타일 기본 어두운 색인 것, 도시 이름이 기본 꺼짐인 것이었다.
- Esri 위성 사진 불투명도는 줌 3.5에서 0, 5.5에서 0.5, 7에서 0.85, 12 이상 0.95다(줌 3.5 아래는 아래 「저줌 바탕은 NASA Blue Marble」이 맡는다. 2026-12-18 전에는 줌 0에서 0.8, 5에서 0.9였다). 1로 올리지 않는 이유는 마커·전선·라벨이 위에서 읽혀야 해서다. 채도는 +0.08, 밝기 상한은 1, 대비는 0.12.
- 육지 피복·바다 면(`TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR`)은 줌 0에서 0.1, 3에서 0.12, 5에서 0.15, 5.5에서 0.2, 7에서 0.1, 8.5부터 0이다. 그 아래로 저줌은 Blue Marble의 수심 색이, 중줌은 위성의 해구·얕은 바다 색이 비치고 8.5부터는 위성 사진만 남는다(2026-12-19: 예전 인텔의 바다 면 8.5부터 꽉 채우기와 지형의 줌 10~14.5 페이드를 합쳐 지형 모드의 한 곡선으로 바꿨다).
- 국경선은 `applySatelliteBoundaryContrast`가 밝은 선(`INTEL_BOUNDARY_COLOR`)과 줌별 굵기로 바꾼다. 분쟁선은 건드리지 않는다.
- 도시 이름 기본값은 켜짐이다(`DEFAULT_LAYER_PREFS.showCityLabels`). 이미 저장된 값이 있는 방문자는 그대로 따른다. 크기와 어느 줌에서 뜨는지는 스타일의 LOD가 정한다.
- 이 숫자들은 화면을 보고 잡은 값이 아니라 시작값이다. 샌드박스가 타일을 막아 화면은 확인하지 못했다.

## 대기 후광은 해를 따른다 (2026-12-18)

지구본 테두리의 대기 후광(인텔)이 낮밤과 상관없이 늘 같은 어두운 청색이었다. 이제 지도 중심에서 본 지금 태양 고도로 색과 세기가 돈다(`skyForSun`, `src/lib/basemapMode.ts`).
- 낮 쪽을 보면 후광이 엷은 하늘색(`rgb(96, 168, 238)`)에 세기 1이고, 밤 쪽을 보면 예전 값(`rgb(26, 62, 96)`, 세기 0.9) 그대로다. 낮밤 경계 가까이(태양 고도 약 +1.7°~−1.7° 부근에서 가장 진하게)에서는 노을색이 최대 60% 섞인다. 우주색(`sky-color`)은 건드리지 않는다. 밝히면 구 바깥까지 회색으로 뜬다.
- MapLibre 후광은 테두리 전체가 한 색이라 중심 한 점의 고도로 근사한 것이다. 한쪽 테두리만 밝고 반대쪽은 노을인 모습은 못 그린다. 지형 모드는 원래 낮 하늘이라 그대로다.
- 갱신은 지도를 멈췄을 때(moveend)와 5분마다만, 색이 달라졌을 때만 `setSky`를 부른다(`MapGlobeView`의 `sunSinForMap`). 스타일 로드·모드 전환 때는 `applyBasemapAtmosphere`가 같은 값을 한 번 씌운다.
- 낮밤 경계의 지면 쪽 박명(푸른 기운과 노을 한 줄)과 낮 쪽 따뜻한 햇빛은 이미 `nightSideLayer.ts`에 있다. 이 항목은 테두리 후광만 더했다.
- 색 숫자는 화면을 보고 잡은 값이 아니라 시작값이다. 샌드박스가 타일을 막아 실제 모습은 못 봤다.

## 대기는 고도 네 층이고, 줌인하면 하늘이 파래진다 (2026-12-28, 필성 지시)

「사선으로 멀리 볼 때 지평선 대기에 디테일을 더하고, 줌인할수록 시커먼 하늘이 파래지게」. 아래 「지구본 테두리에 대기 산란을 얹는다」의 한 겹 띠를 실제 고도 순서의 네 겹으로 나눴다.
- **네 층(`atmosphereScatter.ts`의 `ATMOSPHERE_LAYERS`)**: 대류권 0~12km, 성층권 12~50km, 중간권 50~85km, 열권 85~600km. 고도는 제곱근으로 눌러 띠 두께(바깥 10%)에 옮긴다(`atmosphereAltitudeFraction`). 안 누르면 대류권이 한 픽셀이 된다. 층마다 보조 캔버스에 색을 깔고 세기 곡선을 곱한 뒤 본 캔버스에 올린다.
- **색**: 해 쪽은 아래층일수록 옅은 하늘색에서 짙은 파랑으로, 노을 쪽은 ISS 사진 순서대로 아래부터 주황·크림·파랑이다. 밤 쪽에는 높이 95km에 녹색 대기광 고리 세 겹을 긋는다.
- **비스듬히 볼수록**: 윤곽 안쪽 안개가 피치 60도에서 2.6배까지 두꺼워진다(`atmosphereInnerThickness`). 이 캔버스가 구름 래스터 위에 놓여서 지평선 가까운 구름이 같이 뿌예 보인다.
- **줌 하늘(`basemapMode.ts`의 `skyForView`)**: 줌 3.2에서 8.5 사이에 우주 검정이 낮 천정 파랑·밤 남색·노을 남보라로 번진다(해 고도로 갈림). 지평선 색은 낮에 옅은 하늘색 쪽으로 섞는다. 인텔 모드에서만 적용하고 지형 모드는 그대로다. `MapGlobeView`가 줌 이벤트를 120ms 간격으로 받아 색이 바뀔 때만 `setSky`를 부른다(1/24 단계).
- **누워서 하늘 보기(2026-12-28 추가)**: 지도 `maxPitch`를 120도로 풀었다(기본 60). 90도를 넘기면 지평선 위를 올려다보고, 하늘색은 위 줌 하늘(`skyForView`)이 그대로 맡는다. Alt+드래그 기울기 상한도 같다. 한계: 화면을 못 봤고, 90도 넘는 시점에서 지구본 투영·대기 띠(`AtmosphereGlow`)·구름이 어떻게 보이는지 확인하지 못했다. 120도는 시작값이다.
- **약한 기기**: 성층권·열권 두 겹만 그리고 대기광은 뺀다. 보조 캔버스가 없는 환경은 예전 한 겹 경로로 그린다.
- **테스트**: `atmosphereScatter.test.ts`(층·곡선·그리기 순서), `basemapSkyZoom.test.ts`.
- **한계**: 샌드박스에 WebGL이 없어 화면을 보지 못했다. 고도 눌림, 층 색·세기, 줌 3.2~8.5 구간은 모두 시작값이다. **구름은 여전히 땅에 붙은 평면 래스터라 고도 시차가 없다.** 사선에서 구름이 떠 있는 것처럼 보이는 것은 지평선 안개 덕분일 뿐이다. 진짜 높이를 주려면 구름 타일을 얹은 별도 WebGL 구 껍데기 레이어(`oceanGlint.ts` 방식)를 만들어야 하고, 화면 확인 없이는 못 해서 이 PR에 넣지 않았다.

## 지구본 테두리에 대기 산란을 얹는다 (2026-12-18)

`setSky`의 후광은 테두리 전체가 한 색이라 해 쪽이 밝고 밤 쪽이 꺼지는 모습을 못 그린다. 지도 캔버스 위에 2D 캔버스 하나를 `screen` 혼합으로 얹어 윤곽을 따라 번지는 띠를 그린다. 코드는 `src/lib/atmosphereScatter.ts`(계산)와 `src/components/globe/AtmosphereGlow.tsx`(캔버스)다. 클릭은 받지 않는다. 「새 기능·레이어 추가 기준」의 장식 예외(해·달·별·밤 음영)와 같은 배경이고 케이스 파일과 무관하다.
- 윤곽은 별 하늘과 같은 카메라 계산(`celestialView.ts`)에서 뽑는다. `globeDisc`가 지구본 중심의 화면 좌표와 윤곽 반지름을 돌려주고, `projectWorld`도 이 함수를 쓴다.
- 윤곽 위 방향마다 해와의 내적을 구해 색을 정한다(`limbDot`, `limbLightFromDot`). 해 쪽은 푸른 빛, 낮밤 경계는 옅은 앰버·피치, 밤 쪽은 거의 꺼진다. 윤곽점의 법선은 화면 평면 성분과 카메라 쪽 성분(R/D)을 함께 가진다. 해 방향은 `celestial.ts`의 `sunPoint`에서 온다.
- 그리기는 두 번이다. 둘레 색을 콘 그라데이션(`createConicGradient`)으로 깔고, `destination-in`으로 반지름 방향 세기 곡선(`radialProfile`)을 곱한다. 띠가 닿는 사각형만 채운다. 콘 그라데이션이 없는 브라우저에서는 그리지 않는다.
- 다시 그리는 때는 지도가 움직일 때(같은 키면 건너뜀)와 1분마다다. 줌 5.5를 넘으면 숨긴다. 화면 네 모서리까지의 가장 먼 거리가 띠 안쪽 반지름(`r0`)보다 짧으면(줌 4~5.5 구간) 띠가 화면 밖이므로 캔버스를 채우지 않고 `false`를 돌려 캔버스를 숨긴다. 지형 모드와 초경량 모드에서는 올리지 않는다. 약한 기기(`extrasFit` false)에서는 올리되 `lite`로 해상도를 1배에 묶고 움직이는 동안 0.2초에 한 번만 다시 그린다(2026-12-18, 필성 PC가 Intel UHD 620이라 약한 기기로 잡혀 처음엔 아예 안 보였다). 이 간격과 비용은 재지 못한 시작값이다.
- 숫자(바깥 두께 10%, 안쪽 2.2%, 색 셋, 세기 곡선, 줌 5.5)는 화면을 보고 잡은 값이 아니라 시작값이다. 이 샌드박스는 WebGL이 없어 지구본 위 모습은 못 봤다. 대신 모의 원판 위에 같은 그리기 함수를 2D 캔버스로 얹어 모양과 색은 확인했다(해 정면·측면·밤 쪽 셋, 이음새·띠 없음). 첫 값은 너무 옅어 바깥 두께를 7.5%에서 10%로, 윤곽 세기를 0.62에서 0.82로 올렸다. 실제 지도 윤곽과 겹치는지, `setSky` 후광과 겹쳐 어떻게 보이는지는 아직 못 봤다. 위의 「대기 후광은 해를 따른다」(`setSky`)와 겹쳐 두 겹으로 보이면 이 항목의 세기부터 내린다(`radialProfile`의 알파).
- 노을 톤 다운(2026-12-18, 필성 지시): 스페인·모로코 쪽 테두리 구름이 용암·폭격 구름처럼 보인다는 지적을 받아 노을만 낮췄다. `TWILIGHT_RGB`를 255,146,72(선명한 주황)에서 226,172,134(소프트 앰버·피치)로, 경계 세기(`TWILIGHT_WEIGHT`)를 0.7에서 0.4로 내렸다. 낮밤 경계 최대 알파는 약 0.72에서 0.42로 내려가고 낮 쪽 푸른 띠(0.95)와 밤 쪽(0.1)은 그대로다. `screen` 혼합이라 구름처럼 밝은 바탕에서 주황이 특히 세게 번지던 부분을 줄인 것이다. `nightSideLayer.ts`의 경계 호박색 안개(`NIGHT_WARM_ALPHA` 0.055, `DAY_LIGHT_LOW_ALPHA` 0.09)는 원래 옅어 손대지 않았다. 실제 배포 화면에서 확인한 값이 아니라 시작값이다.
- 한계: 윤곽점의 법선을 카메라 시선 축 기준으로 근사해, 피치가 큰 화면에서는 밝은 쪽이 조금 어긋난다. 대기가 지표면 위에서 번지는 산란(지평선 쪽 색 변화)은 그리지 않는다.

## 저줌 바탕은 NASA Blue Marble (2026-12-18)

지구 전체를 보는 줌(0~3.5)의 땅·바다를 Esri 위성 모자이크 대신 NASA Blue Marble(음영 기복과 해저 지형, GIBS WMTS)로 깐다. Esri 사진은 지역마다 촬영 시기와 색이 달라 멀리서 보면 이음새와 얼룩이 생겼다. 위 「낮 쪽 지도는 사진 질감과 국경·도시가 읽힌다」의 줌 0~5 Esri 불투명도와 바다 면 값은 이 항목이 대신해 거기도 고쳤다.
- 코드는 `basemapMode.ts`의 `applyBlueMarbleBase`, 상수는 `BLUE_MARBLE_*`. 레이어 `basemap-blue-marble-layer`가 Esri 레이어 바로 아래에 선다. 주소는 `.../BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`이고, GIBS 설명서에서 시간 차원이 없는 JPEG임을 확인했다.
- 줌별 불투명도: Blue Marble은 0~7.5에서 1, 8.5에서 0. Esri는 줌 3.5 아래에서는 레이어가 꺼져 타일을 받지 않고, 3.5에서 0, 5.5에서 0.5, 7에서 0.85, 8.5에서 0.94로 올라온다. 두 사진이 겹치는 구간에서 바탕이 Esri 단독(0.94)보다 더 비치지 않는지 테스트가 본다.
- 육지 피복·바다 면(`TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR`)은 저줌에서 비워 Blue Marble 바다의 수심 색이 비치게 하고 8.5부터 0으로 걷는다.
- 2026-12-19부터 Blue Marble은 **지형(terrain) 모드**가 받는다. 인텔(intel) 다크 모드는 위성·Blue Marble 레이어를 올리지 않는다(시커먼 다크 벡터 지구본에 야경·구름만). 초경량·저사양 모드에서도 지형이면 Blue Marble과 저줌 위성 페이드(줌 3.5부터 Esri, 바다·육지 피복 비움)를 그대로 켠다.
- GIBS가 막히면 저줌은 벡터 바탕만 남는다(Esri는 줌 3.5 아래에서 안 받는다). 출처는 `sourceCatalog.ts`의 `basemap-blue-marble`.
- 줌 값과 불투명도는 화면을 보고 잡은 값이 아니라 시작값이다. 샌드박스가 타일을 막아 실제 모습은 못 봤다. 전환 구간(줌 3.5~8.5)에서 색이 튀면 `BLUE_MARBLE_RASTER_OPACITY_EXPR`와 `TERRAIN_SATELLITE_RASTER_OPACITY_EXPR`의 꺾는 점부터 만진다.

## 진영 면 색은 선명하게 (2026-12-17)

지구본의 진영 면(축 허브·위성국, 동맹 블록, 당시엔 지경학 캠프도 있었다)이 너무 흐려 어느 편인지 안 읽혔다. 면 알파 상한(`BLOC_FILL_MAX_OPACITY`, `globeOverlayFade.ts`)을 0.09에서 0.26으로 올리고 면마다 0.15~0.26으로 올렸다(허브 0.2·활성 0.26·위성국 0.15, 동맹 0.17~0.22, 지경학 0.17~0.2). 약한 소속 등급은 그 값의 0.3배다. 줌 4~6에서 걷히는 규칙과 경계선은 그대로다.
- 이 숫자들은 화면을 보고 잡은 값이 아니라 시작값이다. 샌드박스가 타일을 막아 지형 위에 얹은 모습은 못 봤다. 지형이 가려져 보이면 `BLOC_FILL_MAX_OPACITY`부터 낮춘다. 한때 0.45까지 올렸다가 너무 빨개서 같은 날 0.26으로 되돌렸다.
- 첫 화면 기본값도 같은 날 되돌렸다. 신규 방문자 화면에서는 이 면이 꺼져 있어(#502, `FIRST_SCREEN_BREAKING_OFF`) 알파와 상관없이 빈 지도로 보였다. 지금은 `showAxisNetwork`·`showAlliedBlocs`가 `FIRST_SCREEN_BREAKING_ON`에 있고(지경학 캠프 `showGeoEconBlocs`는 `layerLab`이 항상 꺼 두는 층이라 그대로 꺼져 있다. 첫 화면 레이어 수 상한 테스트는 24에서 26으로 올렸다), 이미 설정을 저장한 방문자는 저장값을 따른다. 기지·전략자세·항모 같은 나머지 참조 층은 그대로 꺼져 있다.

## 기사 사진은 한 곳의 검사를 거친다 (2026-12-17)

RSS·기사 페이지 og:image·메일 링크 카드·연관 사진·등불 카드가 모두 `src/lib/news/imageUrl.ts`의 `articleImageRejection` 하나를 거친다. 자리마다 따로 검사하지 않는다. 사진이 비는 쪽이 이상한 사진이 붙는 쪽보다 낫다.
- 막는 것: 로고·아이콘·배지·플레이스홀더, 워터마크 스톡 호스트, 추적 픽셀, 피드 추적(feedburner 등)·광고망·추천 위젯 호스트, 작성자 얼굴(`authors`·`headshot`·`byline`)·광고·이모지 경로, 주소에 작은 크기가 박힌 썸네일(`-150x150`, `?w=100`, `/100x100/`는 너비 240·높이 140 미만), 광고 규격(728x90, 300x250 등), 가로세로 4배 넘는 띠. 크기를 모르는 주소는 통과시킨다. 숫자는 시작값이다.
- 피드 파서(`rssParser.ts`)는 주소의 `&amp;`를 풀어서 싣는다. 첨부는 `type`·`medium`이 이미지가 아니거나 크기를 작다고 밝힌 것을 빼고, 여럿이면 가장 넓은 것을 고른다. 본문 `<img>`는 아이콘·이모지·아바타 표시(class·alt)나 작은 width·height가 붙은 것을 건너뛰고, `data-src` 같은 지연 로딩 주소도 읽는다. description에 그림이 없으면 `content:encoded`도 본다.
- 같은 매체의 서로 다른 기사 셋 이상이 같은 그림을 쓰면 그 그림은 기본 배너로 보고 모두 뗀다(`src/lib/news/imageRepeat.ts`). 뉴스 파이프라인에서 og 보강 전후 두 번, D1에서 읽을 때 한 번 돈다. 여러 매체가 같은 통신사 사진을 쓰는 것은 정상이라 매체별로만 센다.
- 메일 링크 카드의 대표 사진(`ogImage.ts`)도 같은 검사를 거친다. `ogImage.ts`는 워커와 같이 쓰는 파일이라 상대 경로로만 import한다.
- 새로 이상한 사진이 보이면 `imageUrl.test.ts`에 그 주소를 한 줄 더하고 규칙을 고친다. 주소만으로 못 거르는 경우(파일 이름이 평범한 기본 그림)는 반복 검사가 잡는다.
- 한계: 라이브 피드로는 확인하지 못했다. 샌드박스가 뉴스 호스트를 막는다. 사진 내용이 기사와 맞는지(엉뚱한 사건의 사진)는 주소로 알 수 없어 거르지 못한다.

## 실험실에서 다시 올린 트레이더 화면 (2026-12-19)

필성이 꺼져 있던 기능 중 여섯 개를 골라 일반 화면으로 올렸다(타깃은 트레이더).
- 시장 반응 판정 카드(`EventMarketReactionCard`): `SHOW_INVESTMENT_UI` 게이트를 뺐다. 이름표는 「사건 ↔ 시장」이다. 판정이 «영향»·«약한 반응»일 때만 종목 표를 펼치고, 반응이 없으면 한 줄로 접는다(아래 인텔 띠가 커지지 않게). 반사실 투자 카드는 그대로 숨긴다.
- 주요국 금리와 운임 · 공급망: 시장 큰 창 「매크로 데스크」에 구분 둘을 더했다(`src/components/globe/macro/RatesFreightDesk.tsx`). 왼쪽 시장 보드 맨 아래 두 단추가 그 구분을 바로 연다. 금리는 8개국 기준금리·단기·10년·장단기차(bp) 표이고, `/api/sovereign-rates`는 이제 `FRED_API_KEY`가 없어도 fredgraph.csv로 받는다(`macroDeskSignals.fetchFredObservations` 공용 경로, 동시 요청 4개). 운임 · 공급망은 Yahoo 해운 종목(BDRY·ZIM·SBLK, 운임 지수 자체가 아님), IMF PortWatch 해협 아홉 곳의 7일 평균 대 30일 기준, 뉴욕 연은 GSCPI다.
- GSCPI는 저장소 파일(`public/data/gscpi.json`, `npm run gscpi:build`)을 읽는다. 마지막 값이 3개월 넘게 묵으면 화면이 그렇다고 밝힌다. 2026-12-19 기준 마지막 값은 2026년 6월이다.
- 해운 운임 띠(`FinintTicker`)도 게이트를 빼서 폰 시장 데스크 「지경학 지표」 칸에 뜬다.
- 확전 신호 배너: `LAB_LAYER_KEYS`·실험실 패널 목록에서 뺐다. 그동안 저장본에 남은 OFF는 `settleEscalationDefaultOn`이 한 번 ON으로 되돌린다. 속보 배너와 같은 위쪽 가운데 자리라, 속보 배너가 떠 있는 동안은 `body:has([data-flash-banner]) .cv-escalation-slot` CSS가 감춘다. 면 색은 `cv-*` 토큰으로 옮겼다.
- 쟁점별 검증표는 이미 사건 파일(`ParchmentDossier`)이 조각(`ClaimMatrixTable` 등)으로 그리고 있어 손대지 않았다. 단신(`depth=flash`)에는 열리지 않는다.
- 상시 면책 한 줄(`LegalDisclaimerFooter`): 데스크톱은 지구본 아래 가운데 기둥(`cv-bottom-chrome-above-stack`) 맨 아래, 폰은 시장 데스크 맨 아래에 붙는다. 따로 fixed로 띄우지 않는다. e2e ③이 칩 줄 아래에 서는지와 오른쪽 도크와 겹치지 않는지를 잰다.
- 한계: 샌드박스에서 FRED·Yahoo·IMF에 닿지 못해 실제 값으로 표를 보지 못했다. 단위 테스트는 가짜 응답으로 돌렸다.

## 오늘 시장이 움직인 사안 카드 (2026-12-16)

첫 화면 왼쪽 사이드 중앙 아래에 예측시장이 24시간 안에 크게 움직인 사안 1~3건을 카드로 세운다(`MarketMoversCard`, 고르는 규칙은 `src/lib/marketMovers.ts`). 한 줄은 질문, Yes 확률과 24시간 변동(%p), 같은 시간대 속보, 걸리는 자산 칩이다.
- 후보 조건: `change24h`가 있고 5%p 이상, 24시간 거래대금 2만 달러 이상, 유동성 값이 있으면 5천 달러 이상, 마감이 지나지 않은 마켓. 순위는 변동(%p) × log10(1+거래대금)이고, 같은 사건(`eventId`)은 한 줄만 올린다. 숫자는 실측이 아니라 시작값이다.
- 속보는 원인이 아니라 «같은 시간대에 그 질문에 걸린 속보»로만 적는다. `issueMatchOf`(수신함 딱지와 같은 문턱)를 통과한 속보가 24시간 안에 없으면 「자료 없음」이다. 카드 아래 한 줄이 이 뜻을 밝힌다. 「이 속보 때문에 올랐다」는 문장을 만들지 않는다.
- 자산 칩은 `pickBreakingMarketChips`를 그대로 쓴다. 칩을 누르면 속보가 있으면 그 시각, 없으면 지금 시각에 핀을 꽂은 시세 창이 열린다.
- 마켓 목록은 배너가 받는 `/api/polymarket?limit=20`(10분 캐시)을 같이 쓴다. 거래대금 상위 20건 밖에서 움직인 사안은 못 잡는다. 폰 화면, 랜딩 막, 사건 창이 열려 있을 때는 그리지 않는다. 접힘 상태만 localStorage에 둔다.
- 카드 맨 위에 「속보는 떴고 마켓은 아직 잠잠」 줄을 최대 2건 올린다(`src/lib/marketLeadSignals.ts`). 3시간 안에 질문에 걸린 속보(`issueMatchOf`)가 있고, 24시간 변동이 2%p 미만이며, 24시간 거래대금 5만 달러 이상, 확률 5~95%, 마감 전인 마켓이다. 이미 «움직인 사안»으로 올라간 마켓은 뺀다. 잠잠한 이유는 단정하지 않고, 자료에서 읽은 사실을 최대 두 줄 붙인다(`leadReasons`): 지난 1주 변동 8%p 이상(이미 반영됐을 수 있음), 속보에 주체 없이 지역만 겹침, 겹친 핵심어 2개 이하, 마감 90일 이상 남음. 읽을 사실이 없으면 그렇다고 적는다. 사라는 말은 쓰지 않는다. 군용기·유조선 추적은 따로 읽지 않고 속보 목록에 올라온 것만 본다.
  - 시점 읽기(`src/lib/marketLeadTiming.ts`, `useLeadPrices`): 줄마다 `/api/polymarket/history?interval=1d&pins=0`에서 분 단위 가격을 받아 속보 앞(속보 3시간 전 → 속보 시각)과 뒤(속보 시각 → 가장 최근 점)의 변동을 따로 적는다. 앞 구간이 3%p 이상이면 «속보 전에 이미 움직였다»를 붙인다. 구간에 점이 3개 미만이거나 기준 시각에서 30분 넘게 벌어졌거나 마지막 점이 45분 넘게 묵었거나 속보 뒤 10분이 안 지났으면 그 구간은 비우고 그렇다고 적는다. 가격 자료를 못 받으면 «받지 못했습니다»이고 0으로 채우지 않는다. 속보 시각은 수집기가 받은 시각이라 실제 보도보다 늦을 수 있어 카드 아래 문구에 밝힌다. 임계값(3%p·3시간·30분)은 시작값이다. `pins=0`은 뉴스·문서 핀을 붙이지 않고 가격 점만 돌려주는 옵션이다.
- 카드 맨 위에 폴리마켓과 칼시의 값이 5%p 이상 벌어진 짝을 최대 2건 올린다(`pickSpreadBadges`). 짝은 `/api/kalshi`가 `lib/kalshi/match`로 맞춘 것을 그대로 쓰고(질문 낱말 유사도와 마감 차이), 마감이 지난 짝은 뺀다. 어느 쪽이 맞는지는 적지 않는다. 칼시를 못 받으면 이 줄만 빠진다.
- 카드는 무엇이 움직였고 근거가 무엇인지까지만 보이고, 사라는 말을 쓰지 않는다. 투자 화면 전체가 꺼진 것은 아니다(「제품 컨셉」).
- 자리(2026-12-19): 왼쪽 독 맨 아래 「예측시장」 칸(MarketIcon, 누르는 단추 `#dock-polymarket`)이 이 카드를 여닫는다. 닫혀 있으면 왼쪽 화면에 아무것도 띄우지 않는다. 열리면 독 바로 오른쪽(`fixed left-[4.5rem] top-1/2 -translate-y-1/2` — 왼쪽 아이콘 도크를 가리지 않는 자리)에 화면 높이 가운데로 서고, 높이는 `min(62dvh, 36rem)` 상한이며 내용은 안에서 스크롤한다. 머리 오른쪽 「Polymarket 전체」(`data-market-board-full`)가 예측시장 전체 창(`PolymarketPanel`)을 연다. `PolymarketNavChip`은 데스크톱에서 `variant="headless"`로 숨은 자리에 늘 마운트해 두고(포털 창·급변 카드·급변 감시는 그대로), 독이 숨는 컴팩트 화면에서는 예전처럼 상단 칩(`variant="chip"`)이 전체 창을 연다. Escape는 예측시장 전체 창이 떠 있지 않을 때만 이 보드를 닫는다. 왼쪽 아래 `data-left-markets-dock`(left-[4.5rem])에는 「내 나라 영향」 국가 칩(`CountryImpactPanel`)과 `GpsJamDeltaCard`가 남는다. 카드 높이는 안에서 스크롤한다.
- 카드 아래쪽에 「선물 · 옵션 · 환율 · 방산주식」 보드가 붙는다(`src/lib/marketAssetBoard.ts`, `MarketAssetBoardView`). 탭은 전체·선물·옵션·환율·방산·주식 다섯이고, 자산마다 이름·현재가·일봉 스파크라인·전일 대비 등락률을 한 줄에 그린다. 한국 주식 관례대로 상승은 빨강(`#f87171`), 하락은 파랑(`#38bdf8`), 보합은 회색이다(`BreakingMarketPinWindow`도 같은 색). 가격이 null인 자산은 행을 만들지 않고 「미확인」으로 센다. 줄을 누르면 그 자리에서 호가창 스타일 차트(`TickerOrderbookChartPanel`)가 펼쳐진다.
- 방산·주식 탭(2026-12-19): 하단 뉴스 시트 「방산」 탭에 있던 방산 종목을 이 보드로 옮겼다. 목록은 `themeCompanyAssets`의 defense(ITA·LMT·RTX·NOC·GD·012450.KS)에 한국항공우주(047810.KS)를 더한 7개이고, 방산 종목도 다른 자산과 같은 호가창 스타일 차트를 쓴다. 하단 뉴스 시트의 「방산」 탭(탭·검색창·`ThemeCompanyBoard themeId="defense"` 본문)과 하단 바의 `StockTickerStrip`은 없앴다 — 하단은 뉴스·인텔만 남는다.
- 큰 창 세 칸(2026-12-19): 보드 머리의 「전체 창」은 가운데 큰 창을 연다. 창 머리에 「호가창」·「폴리마켓·칼시」·「매크로 데스크」 세 칸이 있다. 호가창 칸(`src/components/globe/markets/MarketGridDesk.tsx`)은 트레이더용이라 탭이 없고, 선물·옵션·환율·방산·주식을 소제목으로만 묶어 자산마다 이름·등락률·현재가·일봉 차트를 한 칸에 놓은 격자를 한 화면에 깐다. 칸을 누르면 그 묶음 아래에 호가창 스타일 차트가 펼쳐진다. 폴리마켓·칼시 칸은 예전 예측시장 전체 창(`PolymarketPanel`) 그대로다. 매크로 데스크 칸(`src/components/globe/macro/MacroDeskTerminal.tsx`)은 왼쪽 보드에 눌려 있던 M2 유동성 · 달러 유동성·COT · 기관 매크로 데스크를 전체 폭으로 본다 — 안에 「M2 데스크 | 달러 유동성 · COT | 기관 매크로 데스크」 구분 탭이 있고, M2는 24개월 영역 차트(760×230)와 지표표, 달러 유동성·COT는 TGA·ON RRP·SOFR 카드와 주간 순유동성, 국채 입찰, CFTC COT 표(관리형 머니 포함), 기관 매크로는 네 지표의 넓은 차트·래더·구성 계열·발표 주기를 모두 펼쳐 보여 준다. 출처는 생짜 FRED·계열 코드가 아니라 기관 이름(미 연준(세인트루이스 연은) · 미 재무부 Fiscal Data · 뉴욕 연은 · CFTC · Yahoo Finance)으로 적는다. 보드에서 열면 호가창부터, 상단 칩(컴팩트 화면)으로 열면 폴리마켓·칼시부터 보이고, 급변 카드·검색이 마켓을 고르면 폴리마켓·칼시 칸으로 넘어간다. 왼쪽 보드의 M2 · 유동성 · 매크로 데스크 줄 머리에도 「전체 창」이 생겨 그 칸·구분을 바로 연다(GlobeDashboard의 `marketWindowRequest` → `PolymarketNavChip`의 `categoryRequest`; 구분 `m2` · `liquidity` · `institutional`). Escape로 창을 닫는 동작은 그대로다. 왼쪽 보드 안의 탭 목록은 그대로 둔다.
- 왼쪽 겹침(2026-12-19): 보드와 「내 나라 영향」·GPS 재밍 급증 카드 기둥(`data-left-markets-dock`)은 둘 다 왼쪽 독 오른쪽 4.5rem 자리를 쓴다. 보드를 열어 둔 동안에는 그 기둥을 그리지 않고, 보드를 닫으면 다시 뜬다.
- 보드가 쓰는 선물 19개(에너지·금속·곡물·지수·국채), 옵션 변동성·스큐 5개, 환율 11개, 방산·주식 7개 심볼은 모두 `STOCK_TICKER_SYMBOLS`·`TICKER_DISPLAY_NAMES`에 있다. 2026-12-18 기준 Yahoo Finance 시세와 일봉 응답으로 값을 확인했다. 목록을 바꾸면 `/api/stock-tickers` 캐시 키 버전을 올린다.
- 매크로 3종(M2 통화량 `M2LiquidityChart`, 유동성·COT `LiquidityCotStrip`, 매크로 데스크 `MacroDeskStrip`)은 2026-12-19 첫 화면 경량화(#944)대로 접힌 채로 시작하고 펼칠 때만 자료를 받는다. 각 줄 머리의 「전체 창」으로 여는 큰 창의 매크로 데스크 칸도 그 구분을 볼 때만 자료를 받는다(`MacroDeskTerminal`의 `active`). 값은 왼쪽 줄과 같은 훅·캐시를 쓰고, 못 받은 값은 어느 쪽에서도 지어내지 않는다.

## 검색창 단축키와 바로가기 (2026-12-18)

상단 통합 검색창(`HoverNav`)에 키보드로 들어가는 길과 다섯 번째 갈래 「바로가기」를 더했다. 새 명령창은 만들지 않았다. 지명·속보·공식 자료·예측 시장을 찾는 통합 검색이 이미 있어서 거기에 얹었다.
- 키: Ctrl/⌘+K는 어디서나, `/`는 입력칸·글상자에 글을 쓰는 중이 아닐 때 검색창으로 커서를 옮기고 글자를 선택한다. 한글 조합 중(`isComposing`)에는 가로채지 않는다.
- 바로가기(`src/lib/searchCommands.ts`)는 사이트 안 페이지 7곳(정정 기록, 시장·뉴스 시차 기록, 북한 미사일 발표 추적, 한국 시사점, 기사 확인하기, 해상 초크포인트, 조직도)을 이름과 별칭으로 찾고, `case_…` 번호를 치면(앞에 «사건»·«case»를 붙여도 된다) 그 사건 파일로 간다. 두 글자부터 받는다. 고르면 지구본 상태를 잃지 않게 새 탭으로 연다. 번호는 `case_` + 영숫자 6~40자만 받아 경로에 다른 글자가 못 들어간다.
- 전체 탭에서 순서는 지명, 바로가기, 속보, 공식 자료, 예측 시장이다. `UnifiedResult.command`는 선택 필드라 없으면 0건으로 센다.
- 키보드 조작 안내 창(`KeyboardGuide`, 규칙은 `src/lib/keyboardGuide.ts`): 랜딩에서 「지구본 열기」를 누르면(`LandingCurtain`의 `requestLift`가 시각을 적는다) 2초 뒤에 같이 연다. 그 시점에 막이 아직 덮고 있으면(지구본이 덜 떠서 예약한 경우) 막이 걷힌 뒤에 연다. 브라우저당 한 번만 자동으로 열고(`cv-keyboard-guide-seen`), `?` 키로 언제든 다시 연다. 포인터가 손가락이거나 화면 너비가 640px 미만이면 자동으로 열지 않는다. 안내에는 실제로 동작하는 키만, 일반 유저가 쓰는 것만 적는다(사건 번호 입력은 편집자용이라 뺐다. 유저는 번호를 모르고 사건 카드 링크나 공유 주소로 들어온다). 새 단축키를 달면 `KEYBOARD_GUIDE_ROWS`에 한 줄을 더한다. 브라우저에서 모습과 2초 타이밍은 못 봤다.
- 편집자 목록 API(2026-12-18): `GET /api/cases?limit=&offset=`가 공개·비공개 사건을 모두 번호·제목·판정·유형·공개 여부·수정 시각으로 돌려준다(`total` 포함, 기본 100건·최대 200건). `Authorization: Bearer CASE_EDITOR_SECRET`이 필요하고 시크릿이 비면 개발·테스트 환경에서도 401이다. 근거·본문(`snapshotJson`)은 싣지 않는다.
- 사건 파일 검색(2026-12-18): 제목으로 사건을 찾는 줄이 「바로가기」에 같이 나온다(`src/lib/caseFile/publicCaseSearch.ts`). 사건 읽기 API는 추측하기 어려운 번호를 아는 사람만 본다는 전제이고, 일반 유저도 「기사 확인하기」로 사건을 만들 수 있어서, 전부 검색에 올리면 남의 조사 내용이 드러난다. 그래서 `cases.is_public`(기본 0)이 1인 사건만 나온다. 켜고 끄는 길은 `POST /api/cases/<id>/public`(본문 `{"public": true}`, `CASE_EDITOR_SECRET`)뿐이고, 화면에는 이 스위치가 없다. 목록 API(`GET /api/cases/public`)는 번호·제목·판정·유형만 돌려주고 근거와 본문은 싣지 않는다. 공개 표시는 노출 설정이라 `case_revisions`에는 남지 않는다. 마이그레이션은 `drizzle/0057_case_public_flag.sql`이고 원격 D1에 `npm run db:migrate:remote`로 적용해야 한다(적용 전에는 목록 API가 500을 돌려주고 검색창은 사건 줄만 빠진다). 한계: 사건이 편집자가 만든 몇 건뿐이라 결과가 거의 안 나오고, 실제 D1로는 돌려 보지 못했다. 제목만 찾고 본문·지명은 안 찾는다.
- 새 페이지를 만들면 `COMMAND_DEFS`에 한 줄을 더한다. 시세·호가 같은 금융 명령은 아직 넣지 않았다(시세판은 왼쪽 시장 보드가 맡는다).
- 한계: 화면과 키 동작은 브라우저로 확인하지 못했다. 테스트는 검색 규칙과 합산·정렬만 지킨다. 별칭 낱말은 사례 몇 개로 잡은 시작값이다.

## 나가기 버튼은 메뉴 밖에 둔다 (2026-12-16)

지구본 상단 줄의 「나가기」(랜딩으로 가는 문)는 메뉴 안에 숨기지 않고 메뉴 버튼 바로 옆에 둔다. `ExitLinks`의 `onlyExit`로 이 문만 그리고, 메뉴 안 링크 묶음은 `omitExit`로 같은 문을 뺀다. 한국 시사점 같은 나머지 링크는 메뉴에 그대로 있다.

## 전역뷰 야경은 점이 아니라 뭉친 빛이다 (2026-12-17)

지구 전체가 보이는 줌(0~4.5)에서 야경이 점 수천 개로 보여 NASA 위성 야경과 달랐다. 그 줌 구간은 이제 도시 점을 히트맵(`night-places-heat`, `src/lib/nightLightsGlobal.ts`)으로 뭉쳐 칠한다. 도시가 모인 곳(미 동부·유럽·인도·중국 동부)은 하얗게 뭉치고 드문 곳(사하라·시베리아·아마존)은 어둡다.
- 가중치는 불빛 기준 인구 `p`의 제곱근(700만에서 1)에 밝기 비율 `e`를 곱한 값이다. 전력난·전쟁으로 `e`를 낮춘 도시는 그만큼 흐리다. 줌 4.5를 넘어도 곧장 끄지 않는다(2026-12-17, 필성 지시). 세기는 줌 8에서 0.75, 줌 11에서 0이고 반경은 줌 6의 46px에서 줌 10의 190px까지 키워 지도 위 크기를 비슷하게 맞춘다. 도시 면적·길은 줌 3.5~5.5부터 올라와 그 위에 쌓인다(도시 점은 줌 3~4.5부터, 아래). 반경·세기 숫자는 화면을 보고 잡은 게 아니라 시작값이다. 약한 기기도 히트맵은 올린다.
- 점은 멀리서 보이다가 줌이 오르면 면이 된다(2026-12-17, 필성 지시). 지구 전체(줌 3 아래)에서는 히트맵만 있고, 줌 3~4.5에서 도시 점이 서서히 켜진다. 면적 없는 작은 도시·마을 점(`night-places-halo`·`night-places-core`, `NIGHT_DOT_FILTER`)은 줌 11에서 꺼지기 시작해 12에서 없어지고, 그 뒤는 바탕지도의 길 불빛과 가로등·건물 점이 맡는다. 면적 있는 도시(`places.json`의 `u: 1`, 도시 점 6,391곳 중 4,075곳)는 `night-city-dots-halo`·`night-city-dots-core`(`NIGHT_CITY_DOT_FILTER`)로 같은 줌에 점이 켜졌다가, 도시 면이 완전히 올라오는 줌 5.5부터 점이 꺼져 줌 8에서 없어진다. 점이 면으로 번져 가듯 이어지게 하려는 것이다. 밝기 비율 `e`가 0.2 미만인 곳(북한·전쟁 피해 지역)은 두 점 모두 뺀다. 전에는 줌 6.5 아래에서 점을 하나도 안 찍었다(점 네온이 NASA 야경 같지 않다고 뺐다). 다시 점을 앞당겼으므로 지구 전체 줌에서 점이 네온처럼 보이는지 화면으로 봐야 한다. 점 크기·불투명도(작은 도시 halo 0.6, core 0.9, 면 있는 도시 0.45·0.7)와 줌 구간은 시작값이고 못 봤다.
  - `u`는 `scripts/mark-night-places-urban.py`가 붙인다. `build-night-lights-vector.py`와 `apply-nasa-brightness.py`를 돌린 뒤에 돌린다. 면 가장자리에서 0.03도(약 3km) 안은 «안»으로 본다. 이 값과 점 크기·세기는 화면을 보고 잡은 게 아니라 시작값이고, 실제 지구본 위에서의 모습은 못 봤다.
- 도시 면의 색은 NASA Black Marble 색감을 따른다(2026-12-17, 필성 지시). 도시 면(`night-urban-fill`)과 둘레 번짐(`night-urban-halo`)은 밝기 값에 따라 갈색빛 주황, 호박색, 따뜻한 흰색으로 올라간다(`nightRamp`). 밝기 값은 `e`에 도시 크기 `a`(km², 400에서 최대)를 곱한 것이라 큰 도시일수록 하얗다. 전역 줌에서 길 선이 거미줄처럼 보여 큰 길 세기를 0.6, 작은 길을 0.5로 낮췄다. 같은 곡선을 파이썬으로 세계 지도에 그려 NASA 야경과 눈으로 맞춘 시작값이다. 실제 지구본 위 모습과 NASA 사진과의 일치 정도는 못 쟀다. NASA 화면이 아니라 벡터 도형이라 «거의 똑같이»는 안 된다.
- 반지름·세기·색 곡선·700만 기준은 화면을 보고 잡은 값이 아니라 시작값이다. 지도 없이 같은 식을 파이썬으로 근사해 세계 지도에서 밝기 분포만 확인했다. 실제 지구본 위에서의 모습은 못 봤다.

## 전역 야경은 NASA 밝기 등고선 면이다 (2026-12-26, 필성 지시)

일반 기기의 지구 전체~줌 12 야경은 히트맵 번짐 대신 NASA 2026 VIIRS 격자(GIBS 일일 복사휘도 12장 중앙값, 0.05도)의 밝기 등고선 면(`public/data/night-lights/glow.json`)으로 그린다. 점 하나를 번지게 하던 것을 도시 모양 그대로의 벡터 면으로 바꿨다.
- **굽는 법**: `scripts/fetch-gibs-night-radiance.py`로 격자를 받고 `scripts/build-night-lights-contours.py <격자.npy>`를 돈다. 도시 불빛으로 인정할 칸은 `build-night-lights-heat.py`의 `keep_mask`(극지 유정·플레어, 고립 반점 거름망)를 그대로 쓴다. 밝기 장은 log1p(기준 뺀 복사휘도)에 가우시안 1칸, 단계는 0.3·0.8·1.8·4·9·20nW의 여섯 띠다. 띠끼리 겹치지 않아 밤낮 불투명도를 피처마다 곱해도 쌓이지 않는다. 3도 칸으로 한 칸씩 겹쳐 등고선을 그려 이웃 칸과 가장자리가 같은 점에서 만나고, `la`·`lo`는 칸 중심이다.
- **레이어**: `night-glow-fill`(`nightLightsGlobal.ts`). 줌 6까지 전부 보이고 8에서 0.8, 11에서 0.18, 12에서 0이 되어 바탕지도 길·가로등 불빛에 넘긴다. 색은 갈색에서 따뜻한 흰색까지 여섯 단계(`NIGHT_GLOW_BAND_COLORS`)이고 `fill-antialias`는 꺼서 칸 이음새가 보이지 않게 한다.
- **약한 기기**: 예전 히트맵(`heat.json`)을 그대로 쓴다(`liteOnly`). 일반 기기는 heat 소스를 빈 FeatureCollection으로 두고, 약한 기기는 glow를 비운다.
- **크기**: glow.json 10.7MB(압축 전송 약 2MB). 앱 쪽 도시 면·도로 선·작은 도시 점은 그대로다.
- **도시 경계선은 확대해야 나온다 (2026-12-26, 필성 지시)**: 전역에서 도시 윤곽선(`night-urban-edge`)과 둘레 번짐(`night-urban-halo`)이 지저분해 보였다. 둘 다 줌 5 아래는 0이고 6.5부터 올라와 7.2~9에서 제 밝기가 된다. 전역은 NASA 등고선 면만 빛을 맡고, 확대하면 윤곽·큰 길·바탕지도 길 불빛이 차례로 켜진다. 약한 기기는 히트맵과 작은 도시 점이 전역을 맡는다.
- **한계**: 화면을 보지 못했다(샌드박스에 WebGL이 없다). 같은 등고선을 평면 지도에 그려 NASA 야경과 닮았는지만 봤다. 색·불투명도·줌 페이드 숫자는 시작값이다. 5.5km 칸이라 확대하면 윤곽이 뭉툭해지고 줌 8 이후는 바탕지도 길 불빛이 맡는다. 헤이즈와 구름 잔광이 남은 칸이 있을 수 있다.

## 야경 히트맵은 줌아웃 최대에서도 보인다 (2026-12-18)

지구를 가장 멀리 뺀 줌(약 2.2~2.5)에서 야경이 안 보이던 원인을 코드에서 찾았다. 이 줌에서 올라가 있는 야경 층은 히트맵(`night-places-heat`) 하나뿐인데, 그 `heatmap-opacity`에 피처별 밤낮 식(`["get","la"]`·`["get","lo"]`)을 넣고 있었다. MapLibre의 히트맵 불투명도는 줌만 받는 속성이라 `setPaintProperty`가 식을 받지 않고, 처음 칠한 0이 그대로 남았을 가능성이 크다.
- 불투명도는 줌 구간 × 상한만 쓴다(`nightLightsGlobalOpacity`). 밤낮은 `heatmap-weight`에 곱한다(`nightLightsHeatWeight`, 원래 가중치 × `nightWeightExpression`). `MapGlobeView`의 갱신이 히트맵에는 두 속성을 모두 맞춘다.
- 줌 0~3의 히트맵 세기를 0.9~1.3에서 1.4~1.7로 올렸다(시작값). 같은 날 더 밝게 다시 올렸다: 세기 2.6(줌 0~3), 반경 줌 0에서 8px·줌 2에서 17px·줌 4에서 28px, 불투명도 상한 1, 가중치에 바닥 0.22를 깔아 작은 도시도 멀리서 보이게 했다(모두 시작값, 화면은 못 봤다). 너무 하얗게 뭉치면 세기부터 내린다.
- 너무 밝았다(2026-12-18 밤, 필성 실화면 사진): 위 값(세기 2.6, 반경 17px)에서는 인도·중국 동부·일본이 크림색 덩어리 하나로 뭉쳐 도시 간격이 안 보였다. 세기 2.6(줌 0~3)·2.4(줌 6)·3(줌 10), 가중치 바닥 0.22를 0.06으로, 반경 줌 0에서 4px·2에서 10px·4에서 17px·6에서 32px·8에서 75px·10에서 170px로 내렸다. 도시 점 6,391곳을 같은 식(가우시안 합, 같은 색 곡선)으로 세계 지도에 그려 비교한 근사에서 큰 덩어리가 도시 단위로 풀리고 대도시 중심만 하얗게 타며 인구 1만 안팎의 작은 도시는 희미한 점으로 남는 것을 확인했다(바닥 0.22·세기 1.7, 바닥 0.06·세기 2.0, 바닥 0.06·세기 2.6 셋을 비교해 마지막을 골랐다). 실제 지구본 위 모습은 아직 못 봤고 숫자는 시작값이다. 사진의 시베리아·중국 서부를 덮은 갈색 주황 바탕은 이 히트맵이 아니다. 근사에서 그 자리는 까맣게 나오고, 러시아·중국에 깔리는 진영 면 색(「진영색」 체크박스)으로 보인다. 우크라이나 등의 밝기 `e`는 손으로 깎지 않는다. NASA 2025 합성에서 읽은 값이고(우크라이나 도시 121곳 평균 0.69, 폴란드 0.95), 더 어둡게 보려면 NASA 값 근거가 먼저 있어야 한다.
- 아직 화염 같았다(2026-12-18 밤, 필성 실화면 사진, 줌 3 유라시아): 세기 2.6·반경 13px(줌 3)에서는 도시가 서로 겹쳐 주황 덩어리로 번졌다. 도시 점(`places.json`)만 같은 크기로 찍은 탓이라, 필성 지시대로 저장소에 이미 있는 자료로 점을 다시 뽑았다(`scripts/build-night-lights-heat.py`, 결과 `public/data/night-lights/heat.json` 약 1.9MB, 9만 5천 점).
  - 점의 출처: 도시 면(`urban.json`) 안쪽을 0.04도 격자로 훑은 점(면적이 큰 도시권일수록 가중치가 조금 높다), 큰 길(`roads.json`)을 0.05도 간격으로 따라간 점(계수 0.22), 작은 길(0.05, 대부분 컷), 면에 안 들어간 작은 도시·마을(`places.json`, `u` 없음). 밝기 비율 `e`는 세 파일 모두 NASA 2025 값이다. 같은 0.05도 칸에는 가장 센 값 하나만 남기고 0.1 미만은 버린다. 도시 중심이 몰린 곳은 점이 많아 밝고, 고속도로가 이어진 곳은 띠로 보인다.
  - 파일 모양: 같은 3도 칸·같은 가중치 단계(0.1)끼리 MultiPoint 하나로 묶었다. 속성은 가중치 `w`와 칸 중심 `la`·`lo`이고, 밤낮 식이 `la`·`lo`로 그 자리의 태양 고도를 구한다(3도 칸이라 밤낮 경계가 칸 단위로 계단질 수 있다). Feature를 점마다 만들면 22MB가 넘어 묶었다. 자료를 다시 구울 때(`build-night-lights-vector.py`, `apply-nasa-brightness.py`, `mark-night-places-urban.py` 순) 이 스크립트도 마지막에 돌린다.
  - 반경은 지상 거리에서 뽑는다(`nightHeatRadiusPx`). 줌 z의 한 픽셀은 적도에서 40,075,017m / (512 × 2^z)이고 위도 35도에서는 cos 35°배다. 점이 5km 격자라 번짐 반경을 12km로 두고(시작값) px로 옮기면 줌이 1 오를 때마다 2배가 되어 줌 4에서 2.8px, 줌 6에서 12px, 줌 8에서 48px이다. 아래는 2px, 위는 100px에서 자른다. 세기는 줌 0~4에서 1.3, 줌 6에서 0.6, 줌 8 이상에서 0.4다. 가까워질수록 점이 더 촘촘히 겹치기 때문에 세기를 내린다.
  - 줌과 카메라 높이(수직 시야각 36.9°, 화면 높이 900px 가정, 아래로 내려다볼 때, 피치 0): 줌 3 약 13,000km, 줌 4 약 6,600km, 줌 5 약 3,300km, 줌 5.6 약 2,200km, 줌 6 약 1,650km, 줌 6.4 약 1,250km, 줌 7 약 830km, 줌 8 약 410km(국제우주정거장 높이), 줌 10 약 100km. 1000~2000km 시점은 줌 5.6~6.4다. 화면이 다르면 높이도 비례해 달라진다.
  - 같은 점을 줌 3·4.5·6에 그려 본 근사에서 인도 북부 평원·중국 동부·유럽 서부는 뭉쳐 밝고 시베리아·사하라는 비며, 인도 간선도로가 띠로 보였다. 줌 6은 유럽 중심부가 너무 하얗게 차서 세기를 0.6으로 내렸다. 숫자(12km, 세기, 도로 계수)는 시작값이고 실제 지구본에서는 못 봤다.
  - 한계: 전력망·발전소·가스 불꽃·광산 같은 시설은 자료가 없어 없다. NASA 격자(`rad`)를 직접 점으로 옮기면 이런 시설과 시골 불빛까지 실측으로 나오지만, 격자 파일이 저장소에 없어 아직 못 했다. 도시 크기별로 반경을 달리하지는 못한다(MapLibre 히트맵 반경은 피처 값을 못 받는다). 사진에서 러시아·중국을 덮은 붉은 갈색은 이 층이 아니라 진영 면이다.
- 한계: 샌드박스에 WebGL이 없어 실제 지구본에서 보이는지는 못 봤다. 오류 로그도 못 봤으므로 원인은 문서와 코드에서 읽은 추정이다. 안 보이면 `setPaintProperty` 경고부터 콘솔에서 본다.

## 확대 야경은 점보다 길 선 그물이 먼저 읽힌다 (2026-12-17)

서울 밤을 `alt=0.35`(줌 12.27)·`alt=0.08`(줌 16)로 확대한 화면이 «점만 흩어져 있고 길 선은 안 보인다»는 지적을 받았다(필성: "이런 점이 아니라 선도 섞어라,,, 확대할 시"). 원인은 둘이었다.

1. 길 선이 너무 늦고 가늘었다. 줌 10에서 큰 길 `line-width` 1.1px·간선 0.4px·골목 0.3px라 가로등 점 사이에 묻혔고, 큰 길은 줌 9.5, 간선은 10.5, 골목은 10.5에야 다 차올라 그 전 구간은 점이 먼저 자리를 잡았다.
2. 전 세계 야경의 도시 면적(`night-urban-fill`·`night-urban-halo`)이 바탕지도 길 불빛보다 위에 있어, 줌 8~10에서 갈색 덩어리가 길 선을 덮었다.

고친 값(`CITY_GLOW_SPECS`):
- `night-road-bloom` 줌 7.2부터(전 8.5), 최대 0.28(전 0.2), 폭 줌 9 3.2 / 12 8 / 18 24px(전 2 / 5 / 18), 번짐 줌 9 4 / 15 9px.
- `night-road-glow-major` 줌 7.2부터 8.8에 다 차고(전 7.5~9.5) 최대 0.9(전 0.75), 폭 줌 12 2.8 / 16 6.5px(전 2 / 5), 색을 한 단계 밝게(`#ffc061`·`#ffe3a6`).
- `night-road-glow-mid` 줌 8.2부터 9.6에(전 8.8~10.5) 최대 0.85(전 0.65), 폭 줌 10 0.9 / 16 3.6px(전 0.4 / 3).
- `night-road-glow-minor` 줌 8.6부터 10에(전 9~10.5) 최대 0.8(전 0.65), 폭 줌 10 0.7 / 16 3.1px(전 0.3 / 3).
- 가로등·창 점은 선을 덮지 않게 낮췄다: `night-lamps-a` 0.95→0.8, `night-lamps-major` 0.95→0.8, `night-lamps-b` 0.7→0.55, `night-building-dots` 0.95→0.85, 점 크기(icon-size)는 10~20% 줄였다. 점은 길 위에 그대로 남겨 선 위에서 섞여 보이게 한다.
- 레이어 순서: `placeCityGlowAboveNightLights`(`nightLightsGlobal.ts`)가 시가지 길 불빛 레이어를 전 세계 야경 레이어 위로 올린다(`MapGlobeView`의 밤 세기 갱신 effect에서 `placeNightLightsAboveBlocs` 다음에 부른다). 도시 면적·길은 줌 10~12에 꺼지므로 위로 올려도 그 구간에서 같이 보이고, 그 위에서 길 그물이 또렷하다.
- 전 세계 야경의 길도 같이 올렸다: `night-roads-major` 최대 0.6→0.7, 폭 줌 9 2.6→3.2px, `night-roads-minor` 최대 0.5→0.6, 폭 줌 10 1.9→2.4px. 줌 8~11.5에서 이 선이 바탕지도 길로 넘어가는 구간을 잇는다.

확인: 앱 코드의 명세를 그대로 뽑아(`/workspace/nightprobe/gen-specs.ts`) 같은 바탕지도(OpenFreeMap dark)·같은 순서로 올린 독립 하네스(`/workspace/nightprobe/harness/city.js`)에서 서울을 줌 9·10·12.27·15.9로 그려 봤다. 바뀐 화면은 밤 음영을 같은 색 면으로 대신한 것이라 앱과 완전히 같지는 않다. 실제 배포본에서는 이 원격 브라우저의 WebGL이 무거워 지도가 줌 12.27인데도 낮은 줌의 프레임(점·도시 면)이 남은 화면이 찍혔다 — 그래서 앱 화면으로는 확인하지 못했고, Vercel 프리뷰에서 사용자가 직접 본다.

## 벡터 야경의 밝기는 NASA 위성 값이다 (2026-12-17)

도시 점·면적·길의 밝기 비율 `e`를 전력 접근률 표 대신 NASA Black Marble 연간 합성(VNP46A4, 2025, 달빛 보정, 눈 없는 합성)에서 읽는다. 야경은 계속 벡터다. 위성 이미지·래스터 타일을 지도에 까는 방식은 시도했다가 뺐다(필성 지시: 벡터로 간다). 이미지는 줌을 키우면 칸이 번지고 호스팅 부담이 생긴다.
- 받기: `scripts/fetch-black-marble.py`. LAADS 아카이브(`ladsweb.modaps.eosdis.nasa.gov/archive/allData/5200/VNP46A4/2025/001/`)에서 540타일을 하나씩 받아 0.05도로 줄이고 h5는 지운다. 로그인은 Earthdata 토큰(`EARTHDATA_TOKEN` 환경 변수나 `EARTHDATA_TOKEN_FILE`)이고, 계정에서 «LAADS DAAC Cumulus (PROD)» 앱을 승인해 둬야 한다(LAADS Web은 기관 승인이 필요해 안 됐다). 토큰은 저장소에 두지 않는다. 약 53GB를 흘려보내는 데 10분 안팎 걸리고, 10분 제한이 있는 환경에서는 `--max-seconds`로 끊어 이어 받는다. 결과 합성본(`blackmarble_2025_0.05deg.npz`)은 저장소에 두지 않는다.
- 덮어쓰기: `build-night-lights-vector.py`로 모양과 인구(`p`)를 굽고 나서 `scripts/apply-nasa-brightness.py <npz>`를 돌린다. 한 지물의 꼭짓점이 놓인 0.05도 칸과 둘레 8칸 중 최댓값 L에서 `e = log1p(L − 기준) / log1p(25nW)`, 0.05~1이고 1이면 싣지 않는다. 기준은 0.5nW이고 북위 52도부터 눈 반사 때문에 올라가 72도에서 +1.6nW다.
- 이제 `e`는 위성이 본 밝기라 북한·분쟁지의 어둠이 따로 보정하지 않아도 들어 있다. 앞 절의 전력 접근률 표(`lightAdjustments`의 나라별 `e`)와 `COUNTRY_OVERRIDE`·`REGION_OVERRIDES`의 `e`는 기록으로만 남고 화면에 쓰이지 않는다. 인구 `p` 보정(평양 30만, 하르툼)은 점 크기와 히트맵 가중치에 그대로 쓰인다.
- 월간 합성 받기(2026-12-18): `fetch-black-marble.py --product A3 --year 2026 --months 9,10,11`이 VNP46A3 월간 합성을 받아 칸마다 달들의 중앙값을 낸다. 연간에 없는 2026년 변화(크림반도·점령지 정전, 전선 도시)를 담으려는 것이다. LAADS의 디렉터리 목록(`<연도>/<연중 일수>.json`)은 로그인 없이 열리고 2026-12-18에 월간 11개(1~11월 초)와 일별 306일째까지 있는 것을 확인했다. 파일 받기에는 Earthdata 토큰이 필요하다. 월간 타일은 평균 약 55MB이고 전 세계는 9월 30GB, 10월 31GB, 11월 7GB다. `--bbox 22,44,41,53`이면 우크라이나를 덮는 타일 6장만 받아 세 달에 약 1GB다. 이때 합성본에 `covered` 마스크가 들어가고, `apply-nasa-brightness.py <월간 npz> --base <연간 npz>`가 받은 타일 안은 월간 값, 밖은 연간 값으로 잇는다. `--base` 없이는 거절한다. 연간 경로(`tiles/`, 파일 이름)는 바뀌지 않는다.
  - 연간 합성본이 없으면 `--base` 대신 `--keep-outside`를 쓴다. 받은 타일의 칸에 꼭짓점이 하나라도 놓인 지물만 다시 계산하고 나머지는 지금 파일의 `e`를 그대로 둔다. 지금 파일의 `e`가 2025 연간에서 나온 값이라 `--base`로 연간을 다시 받은 것과 타일 밖 결과가 같다(2026-12-19 합성 타일로 키이우는 바뀌고 파리는 그대로인 것을 확인했다. 실제 월간 타일로는 아직 돌리지 않았다). 연간 540장을 집 회선으로 받으면 두 시간 넘게 걸려 이 길을 만들었다. `meta.json`의 `dimmed`는 파일 전체에서 `e`가 붙은 수로 센다.
  - 9~11월을 고른 이유: 우크라이나·러시아 북부는 여름 백야로 관측이 비고(논문 Hande 외 2025가 1월만 쓴 이유), 12월 이후 눈이 덮인다. 달 하나는 구름·달빛으로 칸이 비거나 흔들리므로 세 달 중앙값을 쓴다. 이 선택은 구워서 우크라이나 도시 값을 2025 연간과 견줘 본 뒤 확정한다.
  - 값은 연간 평균과 통계가 달라(월간 중앙값) 받은 타일 경계에서 같은 도시의 `e`가 한 단계 어긋날 수 있다.
  - 월간 타일은 2026-12-19에 처음 받았다(우크라이나 bbox 6장 × 9·10·11월 18장, 필성 집 PC). 층은 `AllAngle_Composite_Snow_Free`(float32, 결측 −999.9)였다. `--keep-outside`로 적용해 도시 점 432곳·도시 면 1,275곳·큰 길 159줄·작은 길 2,228줄의 `e`를 다시 계산했다. 타일이 10도 칸이라 우크라이나만이 아니라 동유럽 전체(경도 20~50, 위도 40~60)가 포함된다.
  - 결과(도시 점 `e`, 2025 연간 → 2026 9~11월): 마리우폴 0.99→0.34, 자포리자 0.64→0.43, 세바스토폴 0.89→0.68, 오데사 0.68→0.62, 키이우 0.97→0.95, 하르키우 0.24→0.22, 드니프로 0.49→0.47, 도네츠크 0.89→0.85, 리비우 0.80→0.87. 우크라이나 상자(경도 22~40, 위도 44~52.5)의 도시 점 121곳 중 58곳이 0.02 넘게 바뀌었고 바뀐 곳의 평균은 −0.14다. 키이우는 정전이 있어도 석 달 중앙값에서는 밝게 읽힌다. 월간 값이 연간보다 흔들려 리비우처럼 오르는 곳도 있다.
- 한계: 2025년 한 해 평균이라 2026년 정전·피격은 없다(전쟁 피해를 따로 눌러 주는 층도 없다). 5km 칸의 최댓값이라 작은 도시가 이웃 큰 도시의 빛을 받아 실제보다 밝게 나올 수 있고, 평양은 e 0.85로 읽혀 생각보다 어둡지 않다. 곡선 숫자(25nW)는 시작값이다. 눈 덮인 곳과 남극은 잡음이라 값을 믿지 않는다. 출처는 `layerAttribution.ts`의 `showNightSide`에 적었다. 실제 지구본 위에서의 모습은 못 봤다.

## 야경은 번짐을 살리고 조금만 줄인다 (2027-01-02, 필성 지시)

필성 「그 지난번 번짐이 나은 것 같아. 진짜 야경처럼. 번짐만 조금 줄여달란 거야. 다 줄이지 말고」. 같은 날 먼저 한 수정(#1422: 바깥 띠 걷기, 길 번짐 절반, 선·점 blur 축소)은 되돌렸다.
- 바꾼 것은 둘뿐이다. 길 번짐(`night-road-bloom`)의 세기 0.5→0.42와 blur 약 20% 축소, 줌 6~8부터 밝기 면의 어두운 바깥 띠를 살짝 옅게(`glowBandColors`). 밝기·폭·선·점은 원래 값이다.
- 색면을 걷고 점으로만 찍는 안은 쓰지 않기로 했다.
- 한계: 화면은 못 봤고 숫자는 시작값이다.

## 구름 껍데기 — 구름이 땅이 아니라 높이에 뜬다 (2026-12-28, 필성 지시)

「사선으로 멀리 볼 때 구름도 제 위치에 있는 것처럼」. 평면 래스터 구름(`cloudCoverLayer.ts`)은 땅에 붙어 있어 지평선 가까이에서는 땅무늬처럼 납작했다. `src/lib/cloudShell.ts`가 바다 반사광(`oceanGlint.ts`)과 같은 방식의 WebGL 커스텀 레이어(`cloud-shell`)로 구름을 반지름 `CLOUD_SHELL_RADIUS`(1.0045, 약 29km)인 구면에 띄운다.
- **방식**: 화면 픽셀마다 시선 광선을 지구 중심 좌표로 되돌려 껍데기 구와 땅 구에 모두 교차시킨다. 껍데기 교점의 위·경도로 구름 텍스처를 읽으므로 비스듬히 볼수록 구름이 땅에서 떠 보이고 윤곽 위로 얇은 구름 층이 솟는다. 같은 구름을 해 방향으로 땅에 비춰 옅은 그림자(최대 0.26)도 깐다. 밤 쪽 구름은 0.3배로 어둡게 한다(평면 구름은 밤에도 낮과 같은 밝기였다).
- **텍스처**: 새 요청 주소가 없다. 평면 구름이 쓰는 NOAA 타일(`noaacloud://`, 같은 프레임)을 줌 2의 16장으로 받아 2048×2048 웹 메르카토르 캔버스 한 장으로 이어 붙인다(적도에서 1픽셀 약 20km). 위도 변환은 셰이더가 한다. 13장 미만만 받으면 올리지 않는다.
- **줌과 평면 구름**: 껍데기는 줌 2.4까지 0.49~0.55, 3.6에서 0이다. 껍데기 텍스처가 실제로 올라간 뒤에야 평면 구름이 멀리서 물러나(줌 2.4 아래 0, 3.6에서 0.45로 이어받음, `CLOUD_RASTER_OPACITY_WITH_SHELL`) 합이 크게 꺼지지 않는다. 텍스처를 못 받거나 약한 기기·초경량(`!extrasFit`·`ultraLite`)이면 평면 구름이 예전처럼 전부 맡는다.
- **자리**: 평면 구름과 같은 자리(속보 핀·지명 바로 아래)다. 적응형 globe가 mercator로 넘어가면(줌 11 이상) 비운다.
- **테스트**: `cloudShell.test.ts`(줌 곡선·타일 주소·셰이더 계약·레이어 올림/내림·평면 구름 불투명도 전환).
- **한계**: WebGL이 없어 화면도 셰이더 컴파일도 보지 못했다(문법은 `oceanGlint.ts`와 같은 GLSL ES 3.00으로 맞췄다). 높이 29km는 시차가 보이게 실제(10~12km)의 2.6배로 키운 시작값이고 밤 밝기·그림자 세기·줌 구간도 시작값이다. 텍스처가 20km 해상도라 줌 3 부근부터 뭉툭해 보일 수 있다(그래서 3.6에서 평면 구름으로 넘긴다). 날짜변경선 mip 이음매 처리와 극지(85°) 가장자리는 화면으로 못 봤다. 구름 타일 16장은 평면 구름과 따로 한 번 더 받는다.

## 구름은 높이로 색이 갈린다 (2026-12-18)

구름 타일을 굽는 자리(`src/lib/cloudCoverLayer.ts`의 `applyCloudAlpha`)에서 적외 밝기, 곧 구름 꼭대기 높이로 색과 투명도를 나눴다. 요청·타일·레이어 순서는 그대로라 다시 그리는 횟수와 렉은 변하지 않는다. 픽셀마다 조회표 한 번만 더 읽는다.
- 낮은 구름(휘도 150 이하)은 청회색 `[196,210,228]`, 높이 솟은 구름(214 이상)은 순백이고 그 사이는 부드럽게 이어진다(`cloudTintForLuma`). 볼록 음영과 그림자는 이 색 위에 그대로 얹힌다.
- 알파 곡선의 지수를 1.35에서 1.7로 올렸다. 얇은 구름은 더 비치고, 두꺼운 핵은 상한(0.92)까지 같게 올라간다.
- 숫자 모두 화면을 보고 잡은 값이 아니라 시작값이다. 샌드박스가 NOAA 타일을 받지 못해 실제 모습은 못 봤다. 구름이 너무 탁하거나 하얗게 날면 `CLOUD_LOW_TINT_RGB`, `CLOUD_TINT_LOW_LUMA`, `CLOUD_ALPHA_GAMMA`부터 만진다.
- 한계: 밤 쪽 구름은 여전히 밤 음영 위에 그려져서 낮 쪽과 같은 밝기다. 구름이 야경 불빛을 가리지도 않는다. 레이어 순서를 바꿔야 하는 일이라 이 변경에 넣지 않았다.

## HUD 숨김은 지구본만 남긴다 (2026-12-18)

단축키 `H`나 지구본 아래 체크박스 줄 맨 오른쪽 「UI 숨김」 단추로 화면 UI를 한 번에 감춘다. 다시 누르면 그대로 돌아온다. 숨긴 동안 돌아오는 단추(`HudHideToggle`)는 지구본 아래 가운데의 「UI 보이기 H」 알약이다(2026-12-19, 예전 왼쪽 아래 작은 눈 아이콘은 반투명이라 숨긴 뒤 찾기 어려웠다). 숨기지 않은 동안 이 컴포넌트는 아무것도 그리지 않는다.
- 상태는 `src/lib/hudHide.ts`(`toggleHudHidden`·`isHudHideKey`·`shouldIgnoreHudHideKey`)가 정한다. `GlobeDashboard`가 `hudHidden`을 들고 `document.body`의 `data-hud-hidden`을 맞춘다.
- 숨김은 `globals.css`가 맡는다. `body[data-hud-hidden="true"] *`에 `visibility: hidden !important`를 걸고 `data-hud-keep`가 붙은 지구본 캔버스(`GlobeMapCanvas`의 `.globe-shell`)와 복귀 알약만 다시 보인다. 패널을 언마운트하지 않아 열어 둔 창·레이어 상태는 그대로 남는다. 숨김 중에는 `.globe-shell`의 아래 이동을 풀어 화면을 꽉 채운다.
- `H`는 `<input>`·`<textarea>`·`<select>`·`contentEditable`·`role=textbox` 안에서는 듣지 않고, Ctrl/⌘/Alt 조합·키 반복·IME 조합 중에도 듣지 않는다. 폰 UI(`isPhoneUi`)에는 지구본이 없어 단추와 단축키를 켜지 않는다.
- 한계: 실제 브라우저 화면은 못 봤다. `visibility` 방식이라 숨김 중에도 숨은 패널의 타이머·폴링은 그대로 돈다.

## GPS 재밍 실시간 표본과 급증 권역 (2026-12-18)

GPS 재밍 레이어(`/api/gps-jam`)에 어제 GPSJam 일별 CSV와 별도로 adsb.lol 실시간 NIC·NACp 표본을 붙였다. 응답에 `realtimeCells`, `surgeZones`, `mode`(`realtime+csv` | `csv-only`)가 늘었다.
- 원천은 adsb.lol(ODbL)이다. 2026-12-18 응답의 `/v2/mil`·`/v2/point/{lat}/{lng}/{dist}` 항공기 객체에 `nic`, `nac_p`가 들어 있는 것을 확인했다. `mlat`·`tisb_*`·`mode_s`는 수신기가 계산했거나 트랜스폰더가 아니라 뺀다(발트해 표본: mlat 11대 모두 nic 0). 고도 500ft 아래·고도 없음·위치가 180초 넘게 묵은 기체도 뺀다.
- 저하 판정은 NIC ≤ 4 또는 NACp ≤ 5다(시작값). 비율은 GPSJam 공개 공식처럼 `max(0, bad - 1) / total`이고, 셀은 H3 res 2에서 표본 5대 이상만 인정한다. 250NM 원 하나에서 res 4는 표본 5대를 거의 못 넘겨서다.
- 기준선은 어제 CSV의 res 4 행을 H3 부모로 합친 res 2 비율이다. 실시간 비율이 기준선보다 +20%p 이상 높은 셀을 급증으로 보고, H3 이웃(1칸)인 셀을 한 권역으로 묶는다. 기준선이 없는 권역은 델타를 만들지 않는다.
- 실시간 표본은 30분 캐시로, 어제 핫스팟 상위 4곳(450km 간격)의 250NM 원과 전 세계 `/v2/mil` 한 번만 받는다. adsb.lol 무료 한도가 하루 500회라 전 세계 실시간 비율이 아니다. 429가 오면 남은 요청을 멈추고 받은 것만 쓴다.
- 표본을 못 받으면 `mode: "csv-only"`, `realtimeCells: []`, `surgeZones: []`다. CSV도 없으면 502다. 빈 목록을 추정값으로 채우지 않는다.
- 화면은 `GpsJamDeltaCard`(데스크톱 왼쪽 도크, 예측시장 창 아래)다. GPS 재밍 레이어가 켜졌을 때만 뜨고, 권역을 누르면 `unifiedFlyTo`로 이동한다. 출처는 ADS-B NIC/NACp · GPSJam.org다.
- 한계: 기준선은 24시간 합산, 실시간은 순간 표본이라 시간 폭이 다르다. 2026-12-18 라이브 확인에서 어제 상위 권역 2곳(걸프·튀르키예) 표본은 279대·저하 9대, res 2 셀 2개, 급증 0곳이었다. 실제 화면 모습은 못 봤다(샌드박스에 WebGL이 없다).

## 가로등·창 점이 별처럼 깜빡이던 원인 (2026-12-19)

확대 야경의 가로등·건물 창 점(`night-lamps-*`, `night-building-dots`)이 지도를 움직일 때 반짝였다. 코드에서 찾은 원인은 점 이미지다. 32px로 구운 이미지를 크기 0.16~0.3으로 줄여 화면에서 2~5px로 그렸는데, 이렇게 크게 줄이면 이미지의 밝은 심지가 화면 픽셀 사이를 오가며 켜졌다 꺼진다. 줌마다 크기가 연속으로 바뀌는 것도 같은 방향으로 거든다. 충돌 검사는 `icon-allow-overlap`·`icon-ignore-placement`가 이미 꺼 두고 있어 원인이 아니다.
- 점 이미지를 12px(`NIGHT_LAMP_SPRITE_SIZE`)로 줄이고, `icon-size`는 두 배로 올려 화면 크기를 이전의 75%로 맞췄다. 줄이는 비율이 1/6에서 1/2 안팎으로 줄어든다.
- 길 번짐·큰 길·중간 길·골목 불빛 선(`night-road-*`)의 폭도 75%로 줄였다.
- 한계: 깜빡임이 실제로 사라졌는지, 점이 너무 작아졌는지는 화면으로 못 봤다(샌드박스에 WebGL이 없다). 그래도 반짝이면 `fadeDuration`(심볼이 나타나고 사라지는 300ms 페이드)을 지도 옵션에서 0으로 낮춰 본다. 라벨도 페이드 없이 바로 뜨게 되므로 먼저 쓰지 않았다.
## 줌아웃 야경의 알갱이는 더 작게 (2026-12-19)

지구 전체~줌 5 화면에서 야경 불빛 하나하나가 위성 사진보다 훨씬 크고 뭉쳐 보였다(필성이 화면 사진으로 지적). 도시 점 번짐·알맹이(`night-places-*`, `night-city-dots-*`) 반경을 0.55배로, 히트맵 지상 반경(`NIGHT_HEAT_GROUND_RADIUS_KM`)을 12km에서 7km로, 히트맵 세기를 1.3에서 1.0으로, 도시 둘레 빛(`night-urban-halo`) 선 폭·번짐을 0.6배로 줄였다.
- 숫자는 화면을 보고 잡은 값이 아니라 시작값이다. 실제 지구본 위에서 위성 야경처럼 알갱이로 읽히는지 못 봤다. 아직 크면 `NIGHT_HEAT_GROUND_RADIUS_KM`부터, 너무 어두워지면 세기부터 되돌린다.
- 줌 4 아래에서는 히트맵 반경이 바닥(2px)에 걸려 지상 반경을 줄여도 달라지지 않는다. 그 구간은 세기와 점 반경이 좌우한다.

## 지구본 위에 뜨는 도크 면은 불투명하다 (2026-12-19)

오른쪽 도크(속보 수신함·칸 이름표·칸 안 화면 탭·「속보 알림」 체크 상자)가 바탕 94%와 70% 이하 투명 글자라, 밝은 낮 쪽 지구본과 겹치면 창 경계도 글자도 안 읽혔다(필성이 화면 사진으로 지적). 바탕을 `bg-cv-bg`(불투명 #161616)로, 이름표·탭·글자를 `cv-layer`·`cv-layer2`·`cv-text`·`cv-text2`로 바꿨다. 호박색 `amber-*`와 `#0d0a06`은 이 면들에서 뺐다.
- 같이 불투명으로 맞춘 면: `DESK_PANEL`과 `DeskPanelHeader`(`DeskPanel.tsx`), `ConflictTrendPanel`, `CountryImpactPanel`, `SitrepLog`. 크게 보기 창의 뒤 막은 65%에서 80%로 올렸다.
- `InternetOutagePanel`의 보조 글자를 `text-cv-text3`에서 `text-cv-text2`로 올렸다. 도크 안 다른 칸(`LiveFlashDesk` 양피지 등)의 글자색은 이번에 손대지 않았다.
- `deskOpaque.test.ts`가 이 파일들에 반투명 바탕(`bg-[#0d0a06]/..`, `bg-cv-bg/..`)과 도크 이름표의 `text-amber-*/..`가 돌아오는 것을 잡는다.
- 한계: 실제 화면에서 대비를 보지 못했다(샌드박스에 WebGL이 없다). 도크 밖 반투명 면(레이어 패널·상단 띠 등)은 그대로다. 같은 문제가 보이면 면 하나씩 같은 방식으로 옮긴다.

## 지구본 아래 체크박스 줄 (2026-12-19)

지구본 아래 가운데 줄(`ExternalLayerChips`, 정의는 `src/lib/externalLayerChips.ts`)을 선박 · 민항기 · 군용기 · 진영색 · 전선 · 구름 순으로 바꾸고, 칸마다 네모 체크 표시를 달았다(필성 지시: 선박, 민항기, 군용기, 진영색 순서). 단추 본체는 그대로 토글 단추라 `aria-pressed`와 `data-layer-chip`을 e2e가 계속 읽는다.
- 진영색은 `showFactionColors`를 켜고 끈다. 저장값에 키가 없으면 켜진 것으로 본다(`defaultOn`). 경제·라이브 모드에는 진영 면이 없어 이 칸을 뺀다(`chipsForMode`, 레이어 패널의 `modes: ["conflict"]`와 같은 기준). 전선과 구름은 지시에 없었지만 원래 있던 칸이라 뒤에 그대로 뒀다. 빼려면 `EXTERNAL_LAYER_CHIPS`에서 지운다.
- 맨 오른쪽 「UI 숨김 H」는 HUD 숨김 단추다. 폰 화면과 뉴스 시트가 열린 동안은 이 줄이 그려지지 않아 그때는 `H` 키만 된다.
- 줄 폭은 25rem(`DashboardOverlayHost`)이라 데스크톱에서 두 줄로 접힌다(높이 약 76px, e2e는 112px 미만을 본다). 한 줄(약 590px)로 펴면 1280px 화면에서 오른쪽 도크(왼쪽 끝 852px)와 겹친다. 36rem일 때 두 줄 높이가 56px 상한을 넘겨 e2e가 빨개졌다.
- 생김새는 각진 IBM Carbon 터미널 말투다(2026-12-19, 필성 지시): 바깥 면은 `rounded-[2px] border border-cv-line bg-cv-bg`(불투명, 그림자 없음)에 칸 사이는 `divide-x divide-cv-line/50` 헤어라인, 칸과 「UI 숨김」 단추도 `rounded-[2px]`·`font-mono text-micro tracking-wider`, 체크 네모는 `rounded-[1px]`에 켜짐 `border-cv-focus bg-cv-focus text-cv-void`·꺼짐 `border-cv-lineStrong bg-transparent`, 켜진 칸은 `border-cv-focus bg-cv-focus/15 text-cv-text`. 칸 높이는 28px(`h-7`). `deskOpaque.test.ts`가 이 줄의 불투명 바탕을 지킨다.
- 한계: 실제 화면에서 눌러 보지 못했다(샌드박스에 WebGL이 없다). 높이 28px과 11px 라벨은 IBM Carbon 창 기준으로 잡은 값이고, 좁은 화면에서는 줄이 두 줄로 접힌다(`flex-wrap`).

## 전역 야경은 도시 면 모양 그대로 (2026-12-19)

히트맵 광원이 번져 «그래픽 같다»는 지적(필성)을 받아, 지구 전체 줌(0~3)의 주인공을 히트맵에서 도시 면(폴리곤)과 도로 선으로 바꿨다. 확대하면 나오던 모양을 멀리서도 같은 색(`nightRamp`)으로 그린다. 코드는 `src/lib/nightLightsGlobal.ts`다.
- 도시 면 칠(`night-urban-fill`)은 줌 0부터 켜고, 새 `night-urban-edge`(번짐 없는 가는 선, 폭 1.2~1.5px)가 면이 1px보다 작은 줌에서 최소 크기를 받친다. 큰 도로는 줌 1.5~3에서 켜고 작은 도로는 줌 3~4.5에서 켠다.
- 히트맵은 옅은 바닥칠로 남겼다(최대 0.3, 줌 3에서 줄기 시작해 줌 7에 끔, 최소 반경 4px). 도시 둘레 번짐(`night-urban-halo`)은 줌 4.5 이후에만 깔고 폭·세기를 줄였다. 면적 있는 도시의 점(`night-city-dots-*`)은 면이 대신해 지웠다. 작은 도시·마을 점은 세기를 낮추고 최소 반경을 줌 3~6.5에서 0.7로 올렸다(0.28~0.44에서. 그 크기는 움직일 때 반짝여 보였다. 먼저 병합된 알갱이 축소와 서로 당기는 값이라 둘 사이는 화면으로 골라야 한다).
- 우크라이나 일대 `e`를 2026년 9~11월 월간 값으로 다시 계산했다(위 「월간 합성 받기」).
- 반짝임: 돌릴 때 반짝이는 것은 1px 안팎 점의 위치가 서브픽셀로 움직이는 탓으로 읽어, 점 크기의 하한을 올리고 세기를 낮췄다. 바다 반사광은 돌리는 동안 끈다(위 「해가 비치는 바다는 번쩍인다」). 원인은 코드에서 읽은 추정이고 화면으로 확인하지 못했다.
- 한계: 샌드박스에 WebGL이 없어 지구본 위 모습은 못 봤다. 등장방형 2D로 같은 면·선을 그려 모양만 봤다. 줌 0~3에서 1px 선이 움직일 때 기어 다녀 보이는지는 실제 화면으로 봐야 한다. 숫자는 모두 시작값이다. 면이 없는 시골 불빛은 옅은 히트맵과 작은 점으로만 남는다.

## 유럽 전력 도매가 · RIPEstat BGP 라우팅 감시 (2026-12-19)

트레이더용 실물 신호 두 가지를 기존 칸에 얹었다. 오른쪽 도크 탭은 늘리지 않았다.
- 전력: 영국 Elexon BMRS `balancing/pricing/market-index`(반시간 정산기간, £/MWh)와 독일 SMARD Day-ahead(차트 4169, 시간별, €/MWh). 2026-12-18 17:10 UTC 라이브 확인: 영국 £160.79(정산기간 34, 24시간 -1.7%, 24시간 고 £166.58·저 £129.86), 독일 €183.32(18:00 베를린, 24시간 -16.3%, 24시간 고 €218.94·저 €132.61). 두 끝점 모두 200.
- BGP: RIPEstat `country-resource-stats`를 `resolution=1h`·최근 48시간으로 국가별(UA·IR·TW·IL·RU·PS) 여섯 번만 부른다. `country-routing-stats`는 자원을 쉼표로 묶으면 400으로 거절했고 기본 해상도가 주 단위라 쓰지 않았다. 2026-12-18 17:10 UTC 라이브 확인: 여섯 국가 200, 국가당 3~12KB, 4~10초에 응답. 경보 0건(UA IPv6 -3.8%는 평시 출렁임으로 통과).
- 라우트: `GET /api/power-grid`(2분 캐시, CDN 2분, 경보 기준 쿼리 `?ukSpike=&deSpike=&changePct=`, 기본 £150·€150·±20%), `GET /api/bgp-routing`(5분 캐시, CDN 5분). 한 시장·한 국가가 죽으면 나머지로 답하고 `failures`에 남기며, 전부 죽으면 `ok:false`에 빈 목록이다. 코드는 `src/lib/powerGrid.ts`, `src/lib/bgpRouting.ts`, `src/lib/gridBgpFlash.ts`, `src/components/globe/PowerGridStrip.tsx`, `src/components/globe/BgpRoutingSection.tsx`, `src/components/globe/GridBgpFlashWatcher.tsx`다.
- Elexon 파서: 같은 시각에 APXMIDP·N2EXMIDP 두 행이 오는데, 아직 발표 전인 정산기간은 N2EXMIDP만 `price 0·volume 0`으로 먼저 들어온다(라이브에서 이 행이 «-100% 급락»으로 잡혀 걸렀다). `price 0·volume 0` 행은 버리고, 시각마다 거래량이 큰 행 하나만 남긴다.
- SMARD 파서: `index_hour.json`의 마지막 묶음 시각으로 `4169_DE_hour_<시각>.json`을 읽는다. 묶음에는 다음 날 시간까지 미리 실려 있어, 지금 시각 이전의 마지막 시간대를 고른다.
- BGP 경보 기준(`bgpRouting.ts`의 `BGP_THRESHOLDS`): IPv4 24시간 -2%·-25개 이하 또는 최근 1시간 -1%·-20개 이하, IPv4 +5%·+25개 이상 급증, IPv6는 출렁임이 커서 -6%·-40개(급증 +10%·+50개), ASN 수 ±2%·±5개 이상. 라이브 48시간 관측에서 IPv4 시간별 최대 변동은 0.23%(UA), IPv6는 3.8%(UA), ASN은 2.4%·1개(PS)였다.
- 화면: 전력 요약(`PowerGridStrip`)은 「에너지·지진」 칸(`EnergyAnomalyPanel`) 맨 위에 얇게, BGP 경보(`BgpRoutingSection`)는 「차단」 칸(`InternetOutagePanel`) 안에 붙였다. 국가 줄을 누르면 지구본이 그 나라로 간다. 원문 링크는 Elexon BMRS·SMARD·RIPEstat data API다.
- flash: `GridBgpFlashWatcher`(GlobeDashboard, MarketSurgeWatcher 옆)가 두 라우트를 2분·5분마다 읽는다. 첫 스냅샷은 시장·국가별 기준선으로만 두고, 다음 스냅샷에 전에는 없던 경보가 새로 생기면 `pushFlashAlert`를 부른다. 전력은 기존 보라 톤(`kind: "market_surge"`), BGP는 기존 주황 속보 톤(`kind: "breaking"`, category `flash`, source `RIPEstat`)이다. `flashAlert.ts`와 `FlashAlertOverlay.tsx`는 손대지 않았다(다른 PR과 충돌을 피하려고). `marketSurge` 페이로드를 붙이면 기존 겹침 차트로 넘어가는데 그 차트가 전력 심볼을 모르기 때문에 붙이지 않았다. 그래서 전력 배너는 제목·좌표만 단 일반 배너로 서고, 화면 테두리만 보라색이다.
- 라이선스: Elexon BMRS 공개 데이터는 상업 이용 가능(출처 표기 "Contains BMRS data © Elexon Limited copyright and database right <연도>"). SMARD는 CC BY 4.0("Bundesnetzagentur | SMARD.de"). RIPEstat은 약관 3.3에서 비상업 이용만 허용하고, 재포장과 유료 서비스 탑재는 RIPE NCC 서면 허가가 필요하다. 지금은 무료 티어만 켜져 있어 출처 표기와 함께 비상업으로 쓴다. 유료화를 켜기 전에 RIPE NCC(stat@ripe.net)에 문의하거나 BGP 칸을 유료 티어에서 빼야 한다.
- 한계: 실제 브라우저 화면과 flash 배너·테두리는 못 봤다(샌드박스에 WebGL이 없다). 값은 로더(`loadPowerGrid`·`loadBgpRouting`) 라이브 실행과 단위 테스트로만 확인했다. RIPEstat은 시간별 집계 사이에 빈 시간이 있어 나라마다 최신 시각이 다르다(PS는 9시간 공백). Elexon·SMARD 경보 기준 150이 지금 시세(영국 130~167, 독일 132~219)보다 낮아 현재는 경고 딱지가 계속 켜져 있다. 기준은 쿼리로 조정하거나 상수를 올린다.

## 오른쪽 도크 「에너지·지진」 칸 (2026-12-19)

오른쪽 도크의 `quake` 칸은 지진(`USGS`)만이 아니라 에너지 시설 주변 열점(`FIRMS`)도 함께 보여 주는데 이름표가 「지진」이라 지진만 담은 칸처럼 읽혔다(필성 지시). 이름표를 「에너지·지진」(`Energy·Quakes`)으로 바꿨다. 칸 `id`(`quake`)와 제목 줄(`에너지 시설 지진·열점 이상 · USGS · FIRMS`)은 그대로다.
- 이름표는 26rem 한 줄에 들어가도록 두 글자로 짧게 쓰는 규칙(`RightDockEntry.label` 주석)을 이 칸만 넘는다. 좁아지면 줄이 접히고(`flex-wrap`) 넘치면 이름표가 잘린다(`truncate`).
- 한계: 실제 화면에서 이름표 줄이 한 줄에 들어가는지 보지 못했다(샌드박스에 WebGL이 없다).

## 긴급공시·무기수출 피드와 시안(cyan) Flash (2026-12-19)

우측 도크에 「긴급공시·무기수출」 칸(`filings`) 하나를 더했다. 한 패널 안에서 필터 칩 `전체 | 미 상장사 긴급공시 | 미 해외 무기수출 공고`로 두 줄기를 골라 본다.
- 화면 이름표(2026-12-19, 필성 지시): 생짜 약어 `SEC 8-K` → **미 상장사 긴급공시**(`US Corporate Filings`), `DSCA FMS` → **미 해외 무기수출 공고**(`US Arms Sales Notices`), 패널·도크 제목 `SEC 8-K · DSCA FMS 실시간 공시` → **긴급 공시 · 무기수출 공고**(`Corporate Filings · Arms Sales`), 도크 칸 이름표 `공시·FMS` → `긴급공시·무기수출`(`Filings·Arms`). 같은 이름을 Flash 분류 라벨(`flashAlert.ts`), 시안 배너 배지·버튼(`FlashAlertOverlay.tsx`), Flash 배너 제목(`filingWatch.ts` — `LMT corporate filing · …`, `Australia arms sales notice · …`), 폰 「핵심 신호」 줄·시트 제목(`MobileSignalStrip.tsx`), A4 레코드(`filingA4.ts` — agency `U.S. Securities and Exchange Commission (SEC) · LMT`, `U.S. Defense Security Cooperation Agency (DSCA)`, source `US Corporate Filings (8-K)`, `US Arms Sales Notices`)에도 적용했다. A4 머리말 직통 배지에 SEC·DSCA 규칙을 더했다(`OfficialRecordA4Modal.tsx`). 무기수출 유형 배지는 `수출 제안`/`Sale proposal`, `기술 민감도`/`Sensitivity`다. 행 안의 `8-K`·`6-K` 서식 배지는 사실 표기라 남기고 툴팁에 「긴급공시 양식」이라고 설명한다. 줄을 누르면 외부 링크로 바로 튕기지 않고 양피지 A4 원문 창(`OfficialRecordA4Modal`, 전보음)을 먼저 띄우고, 그 안의 「원문 열기 ↗」가 원문으로 간다(`FilingA4Host` + `filingA4Store`).
- **SEC 8-K/6-K** (`GET /api/sec-filings`, `src/lib/secFilings.ts`): SEC EDGAR `data.sec.gov/submissions/CIK{cik}.json`에서 방산·반도체·에너지 8곳(LMT·RTX·NOC·NVDA·INTC·TSM·XOM·CVX)의 최근 8-K(TSM은 6-K) 회사당 3건을 읽는다. 모든 요청에 `User-Agent: CrossCheckGlobe/1.0 (contact@crosscheckglobe.com)`을 붙이고 2곳씩 묶어 150ms 쉬어 SEC 초당 10건 상한 아래로 둔다. 라우트가 10분 메모리 캐시 + CDN 5분. 2026-12-19 라이브에서 8/8 소스, 24건(최신 TSM 6-K 2026-12-17 ~ LMT 8-K 2026-07-23), 0.86초였다. EDGAR 원문 문서 주소(`sec.gov/Archives/edgar/data/...`)는 200을 확인했다. CIK는 SEC `company_tickers.json`에서 확인한 값(XOM은 0002115436 ExxonMobil Holdings).
- **DSCA FMS** (`GET /api/dsca-fms`, `src/lib/dscaFms.ts`): `dsca.mil`은 이 환경에서 `/press-media/major-arms-sales`·`/rss.xml` 모두 Akamai **HTTP 403**이다. 그래서 통보 본문은 같은 DSCA 36(b) 통보를 미 국방부가 연방관보에 공식 게재한 「Arms Sales Notification」(Federal Register API + raw text)에서 읽는다 — 최신 8건, 나라·구매자·무기 체계(Policy Justification 제목)·총액·의회 통보일·전달번호. dsca.mil 직접 상태는 `sources`에 그대로 남기고 403이면 화면에도 적는다. 연방관보가 죽으면 `ok:false`·빈 배열이다. 2026-12-19 라이브에서 8건(최신 2026-11-20 게재: Australia Tomahawk $300M·Saudi F-35 $24.3B·Ukraine $2.68B·Sweden 기술 민감도 $900M 등)을 1.0~1.3초에 읽었다. 제목 줄은 본문 앞 문장의 "Policy Justification, and Sensitivity of Technology"가 아니라 한 줄 전체가 `POLICY JUSTIFICATION`인 제목 다음 줄만 읽는다.
- A4 매핑(`src/lib/filingA4.ts`): SEC는 `agency: "U.S. Securities and Exchange Commission (SEC) · LMT"`, `source: "US Corporate Filings (8-K)"`(6-K는 `US Corporate Filings (6-K)`), `docNumber: accessionNumber`; DSCA는 `agency: "U.S. Defense Security Cooperation Agency (DSCA)"`, `source: "US Arms Sales Notices"`, `docNumber: documentNumber`. `OfficialSourceId`에 `sec`·`dsca`를 넓혔다.
- 시안 Flash: `flashAlert.ts`에 `FlashNewsCategory "filing"`(라벨 `긴급공시·무기수출` / `Corporate Filings · Arms Sales`)과 `FlashTone "cyan"`(`#22D3EE`·`#67E8F9`·`rgba(34, 211, 238, 0.34)`)을 넣고 `flashTone()`이 `category: "filing"`을 `cyan`으로 보낸다(실물시장 급변 보라가 먼저). `FlashAlertOverlay`의 시안 배너는 `rounded-[3px] border border-cyan-400/55 border-l-4 border-l-[#22d3ee] bg-cv-bg/95`, 배지는 `text-cyan-300`. 누르면 A4 레코드 → 없으면 `url` 새 탭 → 둘 다 없으면 「긴급공시·무기수출」 도크 열기 순이다.
- 기준선(`src/lib/filingWatch.ts`): GlobeDashboard가 `useSecDscaLive`(5분 폴링)를 늘 돌려 첫 성공 응답을 기준선으로만 잡고(빈 목록이면 기준선으로 잡지 않는다), 그 뒤 새 accessionNumber/documentNumber가 들어올 때만 `pushFlashAlert({ kind: "breaking", category: "filing", ... })`을 부른다. 한 번에 여러 건이 새로 오면 드문 DSCA FMS 한 건만 세운다. 랜딩 막이 떠 있으면 `pushFlashAlert`가 삼킨다.
- 한계: 샌드박스 메모리(RLIMIT_DATA 2GB) 때문에 전체 `tsc --noEmit`이 OOM으로 죽는다(다른 작업도 같음). 바꾼 파일만 모은 임시 tsconfig로 타입 검사를 통과했고, 전체 타입 검사는 GitHub CI가 한다. 실제 화면·배너·A4 창은 못 봤다(WebGL 없음). 패널 줄 클릭·배너 클릭·필터 전환은 단위 테스트로만 확인했다. dsca.mil이 열리는 환경에서도 이 코드는 연방관보만 읽는다(dsca.mil HTML 해석기는 만들지 않았다). 이름표를 길게 바꿔 좁은 도크에서 필터 칩이 두 줄로 접힐 수 있다(화면으로 못 봤다). 매크로 데스크 큰 창도 같은 이유로 화면 렌더는 못 봤고, 정적 표시(SSR)와 연결 테스트(`MacroDeskTerminal.test.ts`)로만 확인했다.

## 국방부 조달·UN 안보리·IAEA 공식 원문 A4와 A4 한국어 번역 (2026-12-19)

「1등급 공식 원문 · A4」 줄(`OfficialRecordsStrip`)에 국방부 일일 계약 공고, UN 안보리 보도자료, IAEA 핵 관련 발표를 더했다. 오른쪽 도크 탭은 늘리지 않았다. 새 항목도 양피지 A4 원문 창(`OfficialRecordA4Modal`)에서 열리고, 머리말 직통 배지가 `미 국방부 조달 직통` / `UN 안보리 직통` / `IAEA 직통`으로 붙는다.

- **국방부 일일 계약** (`GET /api/dod-contracts`, `src/lib/dodContracts.ts`): `defense.gov` RSS 주소는 301로 `war.gov`에 넘어가고 `war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=25`가 HTTP 200을 준다(2026-12-19 라이브, 25일치 「Contracts for Dec. 18, 2026」…). 본문 기사(`/News/Contracts/Contract/Article/...`)와 목록 HTML은 이 서버에서 Akamai **HTTP 403**이다. 그래서 최신 1~2일 본문이 열리면 `<div class="body">`의 소단위(`<strong>ARMY</strong>` 등) 아래 계약 문단에서 업체·금액·무기 체계 낱말(`missile`·`air defense`·`munitions`·`F-35`·`helicopter`·`submarine`·`nuclear propulsion` 등)을 뽑고, 막히면 `articleStatus: "blocked"`로 두고 일자 공고 제목만 레코드로 싣는다. 없는 업체·금액을 지어내지 않는다. `usaspending.gov` API는 키 없이 200이지만 2026-12-18 하루 국방부 계약 수여는 0건, 최근 30일도 19건(대부분 DISA 소액)뿐이라 쓰지 않았다.
- **UN 안보리·IAEA** (`GET /api/unsc-iaea`, `src/lib/unscIaea.ts`): `press.un.org/en/rss.xml`(10건 중 `/scNNNNN.doc.htm` 안보리 보도자료와 제목에 Security Council이 있는 사무총장 발언만), `iaea.org/feeds/news`·`/feeds/topnews`(핵시설 피격·사찰·이란·북한·우크라이나 `Update NNN`만, 일상 안전 점검 보도는 뺀다. `Update` 시리즈는 최신 2건만). 세 피드 모두 2026-12-19 라이브 200. UN 기사와 IAEA 기사 HTML은 서버 요청을 막아(UN JavaScript 챌린지, IAEA Cloudflare 403) 피드가 준 제목·설명만 쓴다. 피드 하나가 죽으면 나머지로 답하고 `sources`에 상태를 남긴다. 10분 메모리 캐시 + CDN 5분.
- **공식 원문 피드 연결**: `OfficialSourceId`에 `dod-contracts`·`unsc`·`iaea`를 더하고 `loadOfficialRecords()`가 `/api/official-records?tier=1`에 함께 싣는다. 매핑은 `src/lib/dodUnscIa4.ts`. `OfficialRecord`에 `urgent?: boolean`이 생겼고, 줄 정렬(`selectOfficialRecordsForStrip`, 최대 8건)은 BIS 수출통제 → 급한 항목 → 국방부 계약·UN·IAEA → 나머지다. 원문 피드 출처 표기는 `src/data/sourceCatalog.ts`의 `official-records-dod-contracts`·`official-records-unsc-iaea`에 넣었다(UN·IAEA는 출처 표기·비보증 조건으로 상업 이용 가능, 2026-12-19 약관 확인).
- **A4 한국어 번역**: 한국어 모드(`en=false`)에서는 `OfficialRecordA4Modal`의 제목·요약·원문 발췌를 자동 번역해 먼저 보여 준다. 번역은 기존 `useLocalizedTextMap` → `/api/translate-text`(D1 캐시·하루 글자 상한)를 탄다. 「번역 보기 / 원문 보기」 토글이 있고 기본은 번역 보기다. 서버 첫 렌더는 번역이 오기 전이라 원문을 보여 주고, 번역이 실패하면 「번역을 가져오지 못해 원문을 보여 줍니다」가 붙는다.
- **번역체 후처리**: `translationKoPostEdit.ts`에 `할 것을 촉구→하도록 촉구`, `에 관한→에 대한`, `에 있어서→에서`, `되어졌다→되었다`, `되어집니다→됩니다`, `되어진→된` 규칙을 더했고, `translateProviders.ts`의 Anthropic 번역 지시문에 외교부·국방부 보도자료 문체와 직역투 금지를 적었다.
- **한계**: 샌드박스에서 국방부 계약 본문 기사가 403이라 계약 항목(업체·금액)은 브라우저로 받은 실제 본문 구조로 만든 픽스처·단위 테스트로만 확인했다. Vercel 서버에서 본문이 열리는지는 배포 프리뷰에서 `/api/dod-contracts`의 `articleStatus`로 확인해야 한다. 실제 화면(모바일 포함)과 번역 결과 문장은 보지 못했다.

## A4 원문 3줄 팩트와 원문 전문 보강 (2026-12-21)

A4 공식 원문 창(`OfficialRecordA4Modal`)에 원문 위에 고정해 두는 `[⚡ 3줄 팩트]` 블록과 원문 HTML 페이지 전문(최대 24,000자)을 더했다.

- **3줄 팩트** (`src/lib/officialRecordA4Fact.ts`, 테스트 `officialRecordA4Fact.test.ts`): 1줄은 날짜·출처·제목과 원문 문장에서 정규식으로 그대로 뽑은 금액·비율·개수 수치다. 수치가 없으면 「원문에 적힌 수치 없음」이라고 적는다. 2줄은 `record.tickers`나 호출측이 넘긴 `relatedMarkets`가 실제로 있을 때만 「연관 자산·예측시장」을 적고, 없으면 「연관 시장: 미연결 (매칭된 심볼·예측시장 없음)」이다. 3줄은 「미확인/주의」로 단일 공식 출처(독립 교차확인 없음)·자동 수집(검수 전)·수치는 발행처 발표 그대로·매수·매도 의견 아님을 적고, 당사자 발표(`hardFlash.partyStatement`)면 「당사자 발표 · 독립 교차확인 대기」로 바꾼다. 제목은 기존 `useLocalizedTextMap` 번역과 「원문 보기」 토글을 그대로 따른다. 번개 기호는 컴포넌트 이모지 금지 검사(`LineIcon.test.ts`)와 부딪히지 않게 `officialRecordA4Fact.ts`에서 코드포인트로 둔다.
- **원문 전문** (`GET /api/official-docs/fulltext?url=<공식 원문 주소>`, `src/lib/officialDocs/fulltext.ts`, `src/hooks/useOfficialFulltext.ts`): A4 모달이 열리면 발췌가 2,000자 미만인 레코드에 한해 원문 HTML을 한 번 청한다. 정부·군·국제기구 도메인(`officialSiteFromHost`)과 `officialFeeds`·`officialListPages` 호스트만 열고, IP 리터럴·localhost·사설 도메인·자격 증명·비기본 포트·PDF는 거부한다. 리다이렉트는 3회까지 매 홉 같은 검사를 하고, 타임아웃 8초, HTML 1.5MB 상한, 403·429는 `upstreamCooldown`에 기억한다. federalregister.gov `#fulltext_content_area` → `<article>` → `<main>` → `<body>` 순으로 본문 영역을 고르고, 속성까지 걷어낸 글을 24,000자 상한에서 줄·문장 경계로 자른다(`truncated`). 실패하면 기존 발췌와 「원문 열기 ↗」를 그대로 보여 준다.
- **본문만 가져온다** (2026-12-23 필성 님 「홈페이지 원문 전체복사가 아니라 내용만 전체 가져오라니깐」): 고른 영역 글은 `stripPageChrome`을 거친다. 로그인 폼·메뉴 줄·임베드 안내·VIRIN·내려받기·저작권 안내·고객센터 연락처·버전 해시 같은 틀 줄을 버리고(`CHROME_PHRASE_RE`, 100자 이하 줄은 `SHORT_CHROME_RE`), 160자 이하 줄의 이메일·전화는 줄째, 긴 본문 문장 속 이메일·전화·주소는 그 부분만 지운다. 첫 문장 앞은 날짜·발표 기관·항목 머리(최대 8줄)와 제목 한 줄만 남기고, 첫 문장 뒤 「첨부파일·이전글·다음글·목록·Keywords·Tags·Related…·Download area」 같은 끝 표시에서 자른다. 숫자만 있는 짧은 줄(구독자·조회수)도 틀로 본다(국회 보도자료 뒤에 붙던 개인정보 처리방침·이용약관 제거). 틀을 걷어 낸 뒤 200자 미만이면 `too-short`로 실패시켜 화면은 요약만 보인다. 정답지: `fulltext.test.ts`의 DVIDS 「Lethal Kinetic Strike, December 22, 2026」·대만 국방부 일일 발표·국회 보도자료·국무부 통화 요지.
- **A4는 내용 전문만** (2026-12-23 필성 님 「A4로 나오는거 모두 내용전문만 나오도록」): A4 모달은 발췌 길이와 상관없이 늘 원문 전문을 청하고(`excerptChars: 0`), 전문을 받아 오면 요약 칸을 감춘다(`shouldShowA4Summary`). 전문이 없을 때만 요약을 쓰고, 발췌가 요약을 그대로 담으면 한 번만 보인다. 한·중·일 문장은 끝이 문장 꼴(다·요·마침표)이어야 본문으로 친다 — 국회 보도자료 앞 표 머리(「정보명, 주요속성…」)를 문장으로 짚어 「목록」에서 잘리던 #1209 회귀를 막는다.
- **번역 한도**: 원문 전문이 길어도 `splitTranslationChunks`(1,100자)로 나눈 덩어리를 `groupTranslationBatches`(`src/lib/translationChunks.ts`)가 항목 20개·4,000자 안으로 묶어 `/api/translate-text`에 보낸다. `useLocalizedTextMap`이 이 묶음을 쓴다.
- **한계**: 샌드박스에서 federalregister.gov 실페이지 1건(15,297자)만 추출을 확인했고 ofac.treasury.gov는 8초 안에 응답이 없어 타임아웃 폴백을 확인했다. 화면은 단위 테스트·정적 렌더로만 확인했고 실제 브라우저에서 보지 못했다.

## 싱크탱크 분석 양피지 리더와 한국어 번역 (2026-12-19)

우측 도크의 싱크탱크 분석 목록·속보 데스크의 싱크탱크 줄·사건 파일의 「싱크탱크·연구」 근거가 모두 같은 양피지 리더(`ThinkTankReaderModal`)를 연다. 리더는 `/api/deep-report-sources/body?url=<글 주소>`로 발행처 본문 문단을 그대로 받아 싣는다. 못 읽으면 지어내지 않고 피드 요약과 원문 링크만 보여 준다.

- **한국어 번역**: 한국어 모드(`en=false`)에서 글을 열면 제목과 본문 문단을 번역해 먼저 보여 준다. 번역은 리더가 연 그 글 하나만, 본문 응답이 온 뒤에 `GET /api/deep-report-sources/body?url=<글 주소>&translate=1&lang=ko&title=<제목>`으로 청한다. 목록·`?probe=1`은 번역하지 않는다.
- **비용 방어**: 서버 `translateThinkTankBody`(`src/lib/deepReport/thinkTankTranslation.ts`)가 `translateText`를 타므로 기존 D1 번역 캐시(30일)·D1 원자적 하루 글자 상한(`translateGuard.ts`)을 그대로 쓴다. 같은 글을 다시 열면 캐시에서 꺼내 요금이 들지 않는다. 번역기는 글 하나 1,200자까지만 받아 문단을 문장 덩어리로 나눠 보내고(A4 발췌와 같은 `splitTranslationChunks`, `src/lib/translationChunks.ts`), 한 편에 번역하는 글자는 36,000자까지로 묶는다. 번역문은 `fixKoreanTranslation` 후처리를 탄다.
- **화면**: 머리말에 「번역 보기 / 원문 보기」 토글이 있고 기본은 번역 보기다(A4 원문 창과 같은 방식). 번역이 오기 전에는 원문과 「번역 중…」, 끝나면 「자동 번역 · 원문은 원문 보기」, 일부만 되면 그 문단만 한국어로 두고 「일부 문단만 번역했습니다 · 나머지는 원문」, 실패·하루 상한 초과면 원문과 「번역을 가져오지 못해 원문을 보여 줍니다」가 붙는다. 답이 없으면 50초에 끊어 원문으로 남는다.
- **한계**: 본문을 못 읽은 글은 제목만 번역하고 피드 요약은 번역하지 않는다. 번역 요청이 본문 요청 뒤에 한 번 더 발행처 페이지를 읽는다. 실제 화면과 번역 문장은 보지 못했고 단위 테스트·라우트 테스트로만 확인했다.

## 교차 조건 경보 (IF-THEN-PING, 2026-12-19)

트레이더가 «호르무즈 통항 −20% 이하 그리고 이란·호르무즈 마켓 55% 이상»처럼 실물·거시 신호와 예측시장 확률을 한 줄로 묶어 두면, 그 조합이 실제로 맞선 순간 Flash 배너·소리로 한 번 알린다. 지도는 하루에 몇 번 보지만, 조건은 폴링마다 본다. 시장 보드(`MarketMoversCard`) 맨 위에 「교차 조건 경보」 칸으로 붙는다.

- **규칙 엔진** `src/lib/conditionalAlertRules.ts`(순수 함수): 조건 갈래는 예측시장 확률(마켓 id 또는 키워드, ≥/≤ %), 해협 통항 변화율, 유럽 전력 도매가(가격·24시간 변동), EU 가스 충전율(충전율·전일 변화), 매크로(^MOVE·연준 순유동성), 자산 등락률, 1차 공식 공고(BIS·OFAC·DSCA, 창 안 게재)다. 규칙은 갈래 하나 또는 둘(AND)이고, 발동 뒤 쉬는 시간(기본 4시간)이나 한 번 발동(자동 멈춤)을 고른다.
- **판단 규칙**: 한 갈래라도 자료가 없으면 발동하지 않는다(`met === null`). «받았는데 값이 없다»와 «아직 못 받았다»를 화면에서 다르게 적고(자료 없음 / 미확인), 없는 숫자를 채우지 않는다. 공고는 공식 원문(BIS·OFAC)과 DSCA를 따로 받는다 — 한쪽만 받았으면 다른 쪽 조건은 판정하지 않는다.
- **저장**: localStorage `vg_conditional_rules_v1`(`{version:1, rules:[…]}`). 깨진 규칙은 버리고 버린 수를 센다. 화면과 감시자는 `src/lib/conditionalRulesStore.ts` 한 사본을 본다.
- **감시** `src/components/globe/ConditionalAlertsWatcher.tsx`(GlobeDashboard, `deferredHeavyReady` 뒤): 마켓 확률은 지구본이 이미 받는 `/api/polymarket?limit=20` 목록(`bannerMarkets`)을 그대로 넘겨받는다. 나머지는 규칙이 쓰는 피드만 부른다 — 해협 `layers/strait-transit`(1시간), 전력 `power-grid`(2분), 가스 `eu-gas-storage`(30분), 매크로 `macro-desk`(30분), 자산 `stock-tickers`(60초 캐시), 공식 `official-records?tier=1`(12분), 무기수출 `dsca-fms`(10분). 30초마다 판정한다.
- **발동**: `pushFlashAlert({kind:"breaking", category:"rule"})` — 하늘색(sky, `#38bdf8`) 톤, 분류 이름 「교차 조건 경보」, 소리는 거시 «차-칭». 배너를 누르면 시장 보드를 열어 이 칸을 보여 준다(`conditionalRulesFocus`). 브라우저 알림은 이미 허용된 경우에만 함께 띄우고 스스로 권한을 묻지 않는다. 랜딩 막·부팅 로딩 중에는 발동을 미룬다(기록도 하지 않는다).
- **무료 범위**: 무료는 규칙 2개(`FREE_RULE_LIMIT`)까지이고, 넘으면 프로 안내만 붙인다(이미 만든 규칙은 잠그지 않는다). 베타 테스터(Pro 미리보기)는 제한이 없다.
- **한계**: 실제 화면에서 만들어 보고 발동시켜 보지 못했다(샌드박스에 WebGL이 없다). 마켓 조건은 목록 상위 20건 안에서만 찾으므로 그 밖으로 밀려난 마켓 id 규칙은 「마켓 없음」으로 남는다(프리셋은 키워드로 찾아 목록이 바뀌어도 이어진다). Flash 중복 제거(6시간)가 같은 제목의 발동을 삼킬 수 있고, 그때도 쉬는 시간은 기록된다. 폰 UI에는 시장 보드가 없어 배너를 눌러도 칸이 열리지 않는다(배너의 값은 그대로 보인다). 숫자 임계값은 모두 사람이 정한 시작값이다.

### 창 닫아도 알림 받기 — 서버 푸시·메일 (2026-12-19)

탭을 닫아도 울리게, 켜 둔 규칙을 ingest Worker D1에 올려 두고 5분 크론이 대신 판정해 Web Push 또는 이메일로 보낸다. 브라우저 localStorage 규칙은 그대로 원본이고, 「창 닫아도 알림 받기」 칸(`ConditionalAlertsDeliveryPanel`, 판넬 프리셋 아래)으로 연결한 규칙만 서버에 올라간다.

- **D1** `drizzle/0061_conditional_alert_subscriptions.sql` · `conditionalAlertSubscriptions`(schema.ts): `client_key`, `rule_id`, `rule_json`, `channel`(push|email), `push_endpoint`, `email`, `lang`, `unsubscribe_token`, `enabled`, `last_triggered_at`, `cooldown_until`(UTC ISO). 인덱스 `(enabled, cooldown_until)`·`(unsubscribe_token)`·`(push_endpoint)`·`(email)`·유일 `(client_key, rule_id, channel)`.
- **API**: `POST/GET/DELETE /api/conditional-alerts`(Next 라우트 → Worker `/conditional-alerts/subscribe`), `GET/POST /api/conditional-alerts/unsubscribe?token=`(Worker가 만든 해지 쪽지·JSON, RFC 8058 `List-Unsubscribe-Post`). IP 분당 30회(`RATE_PRESETS.conditionalAlerts`). 푸시 endpoint는 `push_subscriptions`에 이미 저장된 허용 호스트만, 키는 `push_subscriptions`에서 읽는다.
- **화면** `src/lib/conditionalAlertDelivery.ts` + `ConditionalAlertsDeliveryPanel.tsx`: 웹 푸시는 `ensurePushSubscription({requestIfNeeded:true})`로 권한·구독을 받은 뒤 켜 둔 규칙을 올린다. 이메일은 주소 + 동의 체크. 규칙을 새로 켜거나 끄면 `reconcileConditionalDelivery`가 올리고 내린다. 메일 해지 링크로 서버에서 꺼지면 다음 확인 때 `notice:"unsubscribed"`로 알리고 스스로 다시 올리지 않는다.
- **크론** `workers/cron-ingest/src/conditionalAlerts.ts` → `runFastAlerts`(5분): 쿨다운이 끝난 활성 구독만 읽고, 규칙이 쓰는 갈래만 사이트의 기존 읽기 API(`/api/polymarket`·`layers/strait-transit`·`power-grid`·`eu-gas-storage`·`macro-desk`·`stock-tickers`·`official-records?tier=1`·`dsca-fms`)에서 받아 화면과 같은 `evaluateConditionalRule`로 판정한다. 추가 유료 API 호출 없음. 수동 트리거 `POST /conditional-alerts/evaluate`(Bearer `INGEST_CRON_SECRET`, `dryRun`).
- **발송**: push는 `sendPushToSubscription`(구독 하나만, 404·410이면 `push_subscriptions` 삭제 + 구독 끔), email은 `sendMail`(Resend, 다크 터미널 헤더+라이트 카드, `List-Unsubscribe` 헤더와 본문 링크). 보내면 `cooldown_until`을 6시간 뒤로, 한 번 발동 규칙(`cooldownMs=0`)은 끈다. 실패는 30분 뒤 재시도. 남용 방어로 구독자당 5규칙·이메일당 5규칙·표 전체 5,000행·1회 평가 500행.
- **한계**: 실제 브라우저 권한·푸시 서비스 수신과 Resend 실발송은 샌드박스에서 확인하지 못했고, 단위·라우트 테스트로만 검증했다.

## 「PRIMARY RECORD · VERIFIED OSINT」 공식 1차 원문 스탬프 (2026-12-20)

실제 공식 1차 원문을 보여 주는 자리에만 「PRIMARY RECORD · VERIFIED OSINT」 / 「1차 공식 원문 · 검증 출처」 스탬프와 기관명·공개 원문(PUBLIC RECORD) 한 줄을 단다. 가짜 기밀 표시(대외비·CONFIDENTIAL·TOP SECRET)와 정부 기관 인장·문양은 쓰지 않는다. 글자와 각진 이중 테두리(`rounded-none border-2 border-double`), 터미널 호박색·양피지 도장 붉은색만 쓴다.

- **스탬프 문구** `src/lib/primaryRecordSource.ts`: `PRIMARY_RECORD_STAMP_EN`·`PRIMARY_RECORD_STAMP_KO`·`PRIMARY_RECORD_PUBLIC_LABEL`. 영어 화면은 `PUBLIC RECORD`, 한국어 화면은 「공개 원문」을 적고 한국어 화면에만 한국어 줄을 더한다.
- **호스트 판별** `classifyPrimaryRecordUrl(url)`: 나라별 정부·군 도메인은 `officialSites.ts`의 `officialSiteFromHost`를 그대로 쓰고, 그 규칙 밖의 국제기구(CTBTO·OPCW·IMF·IMF PortWatch·UKMTO 등)·검찰·경찰(police.uk·generalbundesanwalt.de 등)·싱크탱크(CSIS·38 North·Chatham House·RUSI·Crisis Group·Carnegie·AGSI 등)만 따로 목록에 둔다. 일반 언론·통신·커뮤니티(Wikipedia·Wikimedia·Wikidata)·기업·행사 사이트는 null이다. 확실하지 않으면 null — 정부가 아닌 곳에는 달지 않는다. 판별은 호스트만 본다(주소 안 문구나 org 이름은 보지 않는다).
- **공용 배지** `src/components/ui/PrimaryRecordBadge.tsx`: `href`가 http(s)면 배지 전체가 새 탭 원문 링크고, 없으면 링크 없는 span이다. 버튼·링크 안에 넣을 때는 `href`를 빼서 링크 안에 링크를 두지 않는다. `tone`은 dark(터미널 패널)·parchment(양피지 사건 파일·A4 전보).
- **붙인 곳**: A4 공식 원문 창(`OfficialRecordA4Modal`) 머리말 도장(기존 `PRIMARY OFFICIAL RECORD // …` 도장을 바꿈)·「1등급 공식 원문 · A4」 줄 카드(`OfficialRecordsStrip`)·공식 문서 카드(`OfficialDocCard`)·사건 파일 「연관 근거」 1차 발표 묶음과 출처 각주·교차검증 축(`DossierCrossVerify`)·상황실 「1차 원문 근거」(`CrinkWatchWindow`)·첩보전 「공개 1차 근거」와 기관 수장 근거(`EspionageModal`). 사건 파일 보도·싱크탱크 묶음과 일반 매체 출처에는 달지 않는다.
- **검증**: `src/lib/primaryRecordSource.test.ts`가 공식·비공식 호스트와 상황실·첩보전 실제 데이터를, `src/components/ui/PrimaryRecordBadge.test.ts`가 SSR 문구·링크·금지 표시·각 화면 적용을 지킨다.
- **한계**: 실제 브라우저 화면(특히 A4 머리말 3줄 도장과 좁은 줄 카드 높이)은 보지 못했다(샌드박스에 WebGL 없음). 판별은 호스트 기준이라 정부가 아닌 새 도메인이나 정부 산하 기관의 별도 도메인은 목록에 넣기 전까지 배지가 빠진다(단정하지 않는 쪽을 택했다). `thebulletin.org`와 국영 통신(AA·WAM·QNA·신화)은 공식 원문으로 넣지 않았다.

## 핵심 해역 지상 AIS 음영은 교차 관측으로 덮는다 (2026-12-21)

호르무즈·바브엘만데브(홍해)·대만해협·수에즈·믈라카는 무료 지상 AIS 수신국이 드물어 0~1척으로 비는 시간대가 있다. 그 자리에 가짜 선박을 채우지 않고 「지상 AIS 음영(N척) — 교차 관측 가동 중」이라고 적은 뒤, 이미 받는 무료 신호를 한데 묶어 보여 준다.
- 계산은 `src/lib/aisShadowCrossObservation.ts`가 한다. 핵심 해역 다섯 곳의 상자는 `aisSampling.CHOKEPOINT_BOXES`와 같고, AIS가 0~1척이거나 스테일이면 음영이다. UKMTO(최근 72시간)·NAVAREA·IMF PortWatch(`/api/portwatch` 통과량)·GPS 재밍(`/api/gps-jam`)·선사 우회·중단 트리거(#1042 `classifyTraderTrigger`, 이 해역 제목이 붙은 것만)를 모은다. 자료를 못 받은 갈래는 0이 아니라 「미수신」으로 적는다.
- 화면은 `src/components/globe/AisShadowCrossObservationCard.tsx`(초크포인트 카드 `AnalysisPanel`과 `/chokepoints/<slug>`의 `ChokepointLive`)와 `src/components/globe/StraitTransitPanel.tsx`(해협 카드 줄의 한 줄 요약)다. 자료는 `src/hooks/useAisShadowCrossObservations.ts`가 무료 공개 라우트만 골라 한 번씩 읽는다. 데모 표본은 실측이 아니므로 버린다.
- `/api/ais` 응답에는 실제 선박 목록에서 센 `chokepointShadow`(해역별 척수·음영 여부)가 붙는다. 데모 응답은 빈 배열이다.
- `militaryPrepositioning.ts`의 `maritime-chokepoint` 조건은 해안 화약고의 AIS 표본이 0~1척이거나 스테일이면 `aisShadow: true`를 달고 「지상 AIS 음영(N척) — 교차 관측」이라고 적는다. 선사 우회·중단 보도도 이 조건의 관측 근거로 센다. `PreConflictRadar`는 `data-prepost-ais-shadow` 줄로 이를 보여 준다.
- 한계: 교차 관측은 선박 위치가 아니다. 검사한 해역만 다룬다. 선사 우회 트리거 판별은 #1042의 신뢰 매체·공식 발표 필터를 그대로 쓴다.

## 선행 감시 루프 가시화와 교차확인 Flash 검증 게이트 (2026-12-21)

선행 적중 기록(`#1009`)이 0건인 초기에도 추적 루프가 실제로 돌고 있음을 보여 주고, 교차확인 Flash는 검증된 후속 속보에만 띄운다.
- `/api/lead-time-record` 응답에 `loop`(감시 중인 고유 선행신호 수 `activeWatches`, 최근 스캔 시각 `lastScanAt`, 5분 주기)와 `baseline`(`signal_baseline_daily`의 행·지표 수, 최신일, 적재 상태)이 붙는다. `LeadTimeTrackRecordBoard`가 요약 아래 띠로 그린다. 최근 스캔이 15분을 넘거나 기록이 없으면 「가동 중」이라고 적지 않는다.
- 스캔 시각은 `lead_time_scan_state`(drizzle/0065)에 5분 크론(`recordLeadTimeScan`)이 한 줄로 남긴다. 표가 없으면(마이그레이션 전) null로 두고 「스캔 시각은 아직 기록되지 않았습니다」라고 적는다. 원격 D1에는 `npm run db:migrate:remote`로 0065를 적용한다.
- 교차확인 Flash 게이트는 `retroactiveFollowup.ts`의 `isRetroNewsVerified`·`isRetroMatchVerified` 하나다. 제목·출처·시각·http(s) 원문 주소가 있어야 하고, 단독 보도(`solo`)·자료 없음(`nodata`)·Tier 3 단독·데스크 미확인 출처·검증 정보가 없는 LiveUA·전언·옛 기록은 막는다. 통과는 `confirmed`, `tier1Confirmed`, 독립 매체 둘 이상 `likely`, `verified: true`(trustTier 1~2), Tier 1 직접 보도다.
- `retroMatchToFlashInput`은 미검증 매칭에 null을 돌려주고, `pushFlashAlert`도 미검증 `retroactive` 입력을 일반 속보 배너로 내려보내지 않고 버린다. `scanRetroFollowups`와 크론 `runRetroactiveFollowups`는 검증된 후속 속보에만 발동한다. 미검증 속보는 워치를 소모하지 않고 pending으로 남으며, 감시 루프 모달·`activeWatches`에서만 보인다.
- 속보 데스크 `StackItem`(`incidentStack/build.ts`)은 기사 원본의 `verdict`·trustTier·outletVetted를 `flashVerdict`·`flashTier1Confirmed`·`flashIndependentCount`·`trustTier`·`outletVetted`로 옮긴다. `GlobeDashboard`의 `bannerArrivals`가 이를 감시자에 넘기고, 크론 쪽은 `buildRetroNewsFromStream`이 `/api/news-stream`의 `hero`·`flashHeroes`·`verified`·`stateMedia`에서 같은 근거를 읽는다.

## 사건 파일 뒤 가운데 이메일 창 (2026-12-23)

베타 퍼널 2단을 바꿨다. 예전에는 A4 1차 원문을 세 번 열어야 지구본 아래 한 줄 배너가 떴다. 지금은 사건 파일을 한 번 열었다 닫으면 화면 가운데에 이메일 창이 한 번 뜬다. A4를 세 번 연 사람과 「알림·브리핑 받기」 손잡이도 같은 창을 연다(`BETA_FUNNEL.caseLeadThreshold` 1, `a4LeadThreshold` 3, 둘 중 하나면 된다).
- **언제**: `GlobeDashboard`가 양피지 사건 파일(`stackParchmentId`)이 열리고 닫히는 것을 `noteCaseFile`(`src/lib/betaFunnel.ts`)로 알린다. 열릴 때 횟수(`vg_case_open_count`)를 세고 제목과 판정을 기억한다. 파일이 떠 있는 동안에는 창을 띄우지 않고 닫은 뒤에 띄운다. 손잡이로 띄운 경우는 이 조건을 따지지 않는다.
- **화면**: `src/components/beta/EmailLeadModal.tsx`. 방금 본 사건의 제목과 판정(`flashVerdictLabel`)을 한 줄로 적고, 그 자리에서 이메일 칸·동의 체크·신청 단추를 둔다. 닫기 단추는 40px이고 Escape로도 닫힌다. 색은 `cv-*` 토큰만 쓴다. 옛 `EmailLeadBanner`는 지웠다.
- **신청**: 랜딩과 같은 `/api/email/subscribe`, 같은 동의 문구(`EMAIL_CONSENT`), 같은 숨은 칸, 같은 확인 메일(이중 동의)이다. 신청하면 `markEmailLeadHandled`로 다시 묻지 않는다. 닫으면 7일 쉰다.
- **계측**: `trackEmailLeadModal`(`view`·`close`·`sent`·`invalid`·`consent`·`down`, 주소는 담지 않는다).
- **테스트**: `betaFunnel.test.ts`(열림 횟수·중복·쿨다운), `betaFunnelUi.test.ts`(창 문구·역할·배선·토큰).
- **한계**: 실제 화면에서 뜨는 모습과 타이밍은 보지 못했다(샌드박스에 WebGL이 없고 PR 브랜치에는 Vercel 미리보기가 없다). 사건 파일을 한 번만 열어도 묻는 것이 너무 이르다는 반응이 나오면 `caseLeadThreshold`를 올린다. 이 임계값은 지표로 정한 것이 아니라 필성의 지시다.

## 랜딩 증거 카드와 이메일 칸 (2026-12-23)

히어로의 「오늘 확인된 사건」 줄(`LandingLiveCaseCard`) 바로 아래에 증거 카드(`LandingProofCard`)를 붙였다. 첫 화면이 지구본이라 방문자가 이 서비스가 무엇을 하는지 한 장면으로 보지 못하고, 이메일 신청은 맨 아래 폼뿐이었다. 카드는 사건 한 건의 근거와 같은 시간대 시세를 보이고, 그 밑에 일간 브리핑 이메일 칸을 둔다.
- **언제 서나**: 실제 사건이고 판정이 `확인`·`유력`일 때만(`proofEligible`). 예시 줄, `단독 보도`, `자료 없음`에는 서지 않는다. 사건을 새로 고르지 않고 줄이 이미 고른 사건(`pickLandingCase`)을 그대로 쓴다.
- **시세 차트**: `landingProofFor`(`src/lib/landingProof.ts`)가 사건 제목·요약에서 `pickBreakingMarketChips`로 자산 칩 최대 2개를 고르고, 기사 시각이 차트 시간축 안에 들어오는 종목만 남긴다(`eventPinPoint`). 핀을 못 찍는 종목은 뺀다. 남는 칩이 없거나 시세를 못 받으면 차트 칸만 빠지고 이메일 칸은 그대로 선다. 새 API는 없다. `/api/stock-tickers`(`loadStockTickers`의 1분 메모리)를 그대로 쓴다.
- **말하는 범위**: 일봉 종가 차트와 기사 시각 점선, 전일 대비 등락률까지다. 같은 시간대에 걸린 시세일 뿐 원인은 따지지 않는다고 카드에 적는다. 사라·팔라는 말은 쓰지 않는다. 핀 시각은 사건이 일어난 시각이 아니라 기사 시각(`pubDate`)이다.
- **이메일 칸**: 기존 `/api/email/subscribe`(확인 링크 이중 동의)를 그대로 쓴다. 동의 문구는 `emailConsent.ts`, 숨은 칸은 `EMAIL_HONEYPOT_FIELD`다. 약속하는 내용은 지금 나가는 일간 브리핑(매일 아침 7시)과 같다. 주간 요약은 발송 기능이 없어 쓰지 않는다.
- **계측**: `landing_proof_view`(판정, 차트 유무), `landing_proof_open`(카드 안 링크·버튼 클릭), `landing_proof_email`(sent·invalid·consent·down)을 Vercel Analytics로 보낸다(`analyticsEvents.ts`). 단계별 전환율을 한 화면에서 보는 곳은 아직 없다.
- **테스트**: `landingProof.test.ts`(조건·핀·빈 경우), `LandingProofCard.test.ts`(정적 렌더·연결·금지 문구·색).
- **한계**: 화면은 브라우저로 보지 못했다(샌드박스에 WebGL이 없고 랜딩 화면 확인도 못 했다). 카드가 얼마나 자주 서는지는 배포 뒤에 봐야 한다. 대표 사건이 시세 사전(원유·가스·곡물·구리·금·VIX)에 안 걸리면 차트 없이 이메일 칸만 선다. 일봉 차트라 장중 반응은 보이지 않는다. 위성 열점·UKMTO 같은 물리 근거 줄은 이 카드에 없다(뉴스 스트림 응답에 그 값이 없고, 사건 종류를 카드가 모른다). Yahoo 시세는 개인·비상업 약관이라 유료화 전에 정리해야 한다.

## 걸프 경보 원천 조사: NOTAM과 대사관 경보는 아직 못 받는다 (2027-01-02, 필성 지시)

필성 「이 채널(gulfsituation)만큼 잘 나와야 한다」 → 「정리해 올려라」. 채널이 올리는 UKMTO·NOTAM·군용기·미 대사관 경보 중 NOTAM과 대사관 경보가 우리에게 없다. 조사 결과는 `docs/gulf-alert-sources.md`에 있고 코드는 바꾸지 않았다.
- **NOTAM**: `/api/notam`은 미국 FAA TFR·NAS 상태만 읽는다. 걸프·이란·이스라엘 NOTAM은 FAA NOTAM API(client_id·secret 필요, 인증 없이는 401)나 ICAO iSTARS(등록 필요)로만 닿는 것으로 확인했고, 익명 무료 피드는 찾지 못했다. 계정 발급과 약관 확인이 먼저다.
- **대사관 경보**: 국무부 RSS 안내 페이지에는 여행경보 피드(`TAsTWs.xml`)만 있다. 대사관 경보 피드 주소는 확정하지 못했다.
- **한계**: 채널 미리보기는 2026-10-11 저장본이라 지금 모습을 모른다. 포털·약관 페이지 일부를 읽지 못했다.

## 하단 서랍 「권역」 탭 — 좌표 상자 하나의 경보를 줄별로 (2027-01-02, 필성 지시)

필성 「이 채널(gulfsituation) 만큼 잘 나와야 한다」 → 「한 지역을 붙이진 말고 구상을 정해봐」 → 서랍 새 탭으로 확정 「ㄱㄱ」. 걸프만 따로 붙이지 않고, 권역을 좌표 상자로 고르는 보드를 만들었다.
- **자리**: 서랍 상위 탭 「권역」(`region`, 시그널 뒤). 우측은 그대로 「지금 들어온 속보」이고, 여기는 「이 권역에 무슨 신호가 켜졌나」에 답한다. 새 요청·번역·LLM 호출은 없다.
- **권역**: `src/lib/regionBoard/regionBoard.ts`의 `REGION_PRESETS`(중동·우크라이나·대만·한반도 전구)가 좌표 상자다. 권역은 나라·바다 이름이 아니라 군 전구 단위다(필성 지시). 대만 전구는 남중국해·대만해협·동중국해·서태평양을 위도 3~34, 경도 105~150 상자 하나로 묶었고, 중동 전구는 걸프·이스라엘·홍해를 묶었다. 한반도 상자와 일부 겹친다. 나라 이름을 코드에 박지 않았고 권역을 더할 때는 한 줄이다. 상자 값은 사람이 정한 시작값이다. 지도에서 상자를 직접 그려 저장하는 길은 아직 없다(준비 중).
- **줄 여섯**: 해상(UKMTO) · 공역 · 군용기(ADS-B) · 지상 경보(이스라엘 공습경보) · 외교 · 속보(수신함 카드). 상태는 넷이다. 경보 중(창 안 카드가 있음), 이상 없음(자료를 받았는데 상자 안이 비었음), 자료 미수신, 묵음(마지막 수신이 30분 넘음). 「이상 없음」은 받았을 때만 쓰고 못 받은 줄을 비었다고 적지 않는다. 사건 줄의 창은 24시간, 군용기는 위치 스냅샷이라 창이 없다.
- **카드 한 줄기**: 줄을 가리지 않고 최신순 최대 100건. UKMTO 카드는 1차 원문 표시(`PrimaryRecordBadge`)를 달고 누르면 기존 UKMTO A4 창이, 속보 카드는 노트 보고서가, 나머지는 「지도 ▸」로 그 좌표로 간다. 공습경보는 좌표를 못 찾은 경보를 싣지 않는다.
- **공역·외교 줄은 아직 원천이 없다**: NOTAM(FAA·ICAO 계정 필요)과 대사관 경보(피드 주소 미확정)는 `docs/gulf-alert-sources.md`에 정리했고, 줄에는 「자료 미수신 · 준비 중」으로 서 있다. GPS 재밍도 이번에 잇지 않았다(H3 셀 좌표 변환이 필요). 원천이 정해지면 그 줄의 입력만 채우면 되고 화면은 안 바뀐다.
- **자료 받는 곳**: 공습경보(`/api/tzeva-adom`, 10초 캐시)와 군용기(`/api/adsb-mil?scope=all&max=3000`, 60초 캐시)는 탭이 열려 있는 동안만 60초마다 `fetchClientJson`으로 읽는다(숨은 탭은 건너뜀). UKMTO와 속보 카드는 서랍이 이미 들고 있는 자료를 쓴다. 이 두 줄은 받은 시각을 몰라서 「수신 시각 미확인」으로 적고 묵음 판정을 하지 않는다.
- **테스트**: `src/lib/regionBoard/regionBoard.test.ts`(상자·줄 상태·창·변환), `src/components/globe/desk/RegionBoardPanel.test.ts`(첫 화면 여섯 줄 모두 자료 미수신, 준비 중 문구, 서랍 연결).
- **한계**: 화면을 보지 못했다(샌드박스에 브라우저가 없다). 권역 알림(종 모양 푸시)은 넣지 않았다(준비 중). 군용기 줄은 정찰·급유·전투 역할만 카드로 싣고 나머지는 수만 센다. 수신함 카드는 좌표가 있는 것만 상자에 걸린다. 24시간·30분·100건·상자 값은 시작값이다. 군용기 3,000대 응답을 60초마다 받는 비용은 재지 못했다.

## 출처와 한계 페이지 (2026-12-23, 필성 지시)

`/sources`(`src/app/sources/page.tsx`)는 원천마다 받는 곳·갱신 주기·한계를 적는다. 통신사 직접 피드, 거래소 실시간 선물 시세, 위성 AIS가 없다는 것을 맨 위에 밝힌다. 문구 정본은 `src/data/sourceLimits.ts`다.
- 원천·주기·켜짐 여부를 바꾸는 PR은 `sourceLimits.ts`도 같이 고치고 `SOURCE_LIMITS_CHECKED_ON`을 그날로 바꾼다. 코드·운영에서 확인한 것만 쓴다.
- `src/data/sourceLimits.test.ts`가 뉴스 10분·FIRMS 2일·UKMTO 5분·시세 12분과 선물 실시간 꺼짐을 코드 값과 맞춰 본다. 예측시장·항공 주기는 검사 밖이다.
- 링크: 지구본 상단 메뉴(`DashboardTopChrome`), 랜딩 푸터, 데이터 출처 패널 머리(`MethodologySourcesPanel`), 검색 바로가기, sitemap.
- 한계: 적중률 칸은 규칙만 적고 실시간 건수는 싣지 않는다(건수는 투명성 블록과 `/api/verdict-accuracy`). 선박 보강 원천(Datalastic)의 운영 키·예산이 지금 켜져 있는지는 확인하지 못해 «예산이 남을 때만»으로 적었다.

## 판정이 올라가면 도장이 찍힌다 (2026-12-26, 필성 지시)

속보 배지가 단독 보도·자료 없음에서 유력으로, 유력에서 확인으로 올라간 순간을 화면이 연출로 알린다. 속보 데스크(`LiveFlashDesk`)가 `verdictFlip`으로 판정 변경을 이미 감지하고 있어서, 그중 순위가 오른 것만 골라 세 군데에 보낸다.
- **도장 카드**: 화면 위쪽 가운데에 「확인」·「유력」 도장이 큰 크기에서 내려앉으며 찍히고(`VerdictUpgradeStamp`), 카드가 흔들리고 파문과 불꽃이 퍼진다. 확인은 가장자리도 한 번 번쩍인다. 카드에 사건 제목, 이전 판정에서 새 판정으로의 변화, 「올라온 지 3분 12초 만에」(속보가 올라온 시각과 승급을 감지한 시각의 간격), 「독립 매체 수로 센 판정이며 보도가 사실이라는 뜻은 아닙니다」를 적는다.
- **지구본 링**: 좌표가 있는 속보는 그 자리에서 링이 번져 나간다(확인 네 겹, 유력 두 겹, `VerdictUpgradeRings`). 초경량 모드에서는 링을 만들지 않는다.
- **소리**: 낮은 충격과 잡음 뒤에 맑은 종이 올라간다(`upgradeVoiceLayers`). 확인은 충격이 두 번이고 종이 네 음이다. 1초 안에 끝나고 음량 상한은 0.3이다. 음소거·모바일·랜딩 중 규칙은 다른 경보음과 같다.
- **한 번만, 올라간 것만**: 같은 사건과 같은 새 판정은 탭 세션 동안 한 번만 띄운다. 내려간 판정, 감지한 지 20초가 지난 승급, 숨은 탭에서 감지한 승급은 띄우지 않는다. 한꺼번에 오르면 높은 판정부터 3건까지 줄 세워 한 건씩 띄운다. 계산은 `src/lib/verdictUpgradeBurst.ts`, 저장소는 `verdictUpgradeStore.ts`, 데스크 연결은 `useVerdictUpgradeBursts`다.
- **모션 줄이기**: 파문·불꽃·흔들림·가장자리 번쩍임이 빠지고 카드만 뜬다. 약한 기기(`deviceFitsExtras`가 false)는 불꽃을 14개에서 6개로 줄인다. 소리는 모션 설정과 무관하게 음소거만 따른다.
- **말하는 범위**: 화면이 열려 있는 동안 판정이 바뀐 것을 이 브라우저가 감지한 시각이다. 승급이 실제로 일어난 시각이 아니고, 화면을 닫은 사이의 승급은 연출하지 않는다. 판정은 독립 매체 수로 센 값이라 사실 여부를 판정하지 않는다는 문구를 카드에 항상 단다.
- **한계**: 화면은 보지 못했다(샌드박스에 WebGL이 없고 PR 브랜치에는 Vercel 미리보기가 없다). 모션 길이·크기·세기·소리 높이와 음량은 모두 시작값이다. 도장이 닿는 순간(200ms)에 소리와 링을 맞췄지만 실제 화면에서 어긋나는지는 못 봤다. 좌표가 화면 밖이거나 지구본 뒤편이면 링은 안 보이고 카드만 뜬다. 테스트는 판별·계산·마크업·연결만 지킨다(`verdictUpgradeBurst.test.ts`, `verdictUpgradeVoice.test.ts`, `VerdictUpgradeStamp.test.ts`).

## 사건 배지 판정 적중률 공개 (2026-12-21)

속보에 붙은 확인 배지(확인·유력·단독 보도·자료 없음)를 처음 받은 순간 그대로 저장해 두고, 나중에 같은 사건의 배지가 어떻게 됐는지로 사후 채점해 공개한다. 배지는 «사실인가»가 아니라 «독립 매체 몇 곳이 받쳐 주나»를 센 값이므로, 적중은 «배지가 버텼거나 올라갔다»에서만 센다.
- **순수 계산** `src/lib/verdictAccuracy.ts`: `buildAccuracyClusters`가 뉴스 페이로드의 `hero`·`flashHeroes` 배지와 `newsClusterKey`(`src/lib/news/clusterKey.ts`, `pipeline.ts`와 같은 함수)로 사건 묶음을 뽑는다. 묶인 글의 제목·요약에 철회·정정 문구(`RETRACTION_PATTERN`: retract·refute·debunk·correction·오보·정정·철회 등, 부인은 «denies the report»처럼 보도·주장을 직접 부인할 때만)가 있고, 흔한 낱말(러시아·우크라이나·strikes 등, `GENERIC_CLUSTER_WORDS`)을 뺀 사건 열쇠 낱말이 둘 이상이면서 60% 이상 겹칠 때만 철회로 본다. 2026-12-23 점검에서 «denies» 한 낱말과 흔한 낱말 두 개 겹침 때문에 42건 중 35건이 거짓 철회로 채점된 것을 고쳤고, 규칙 판을 v2로 올려 예전 기록은 적중률에 섞지 않는다. 속보 묶음 열쇠(`clusterId`)는 묶음의 가장 새 기사 제목으로 정해져 같은 사건에 새 기사가 붙으면 바뀐다. 그러면 처음 기록이 다시 관측되지 않아 유지·상향으로는 채점되지 않고 철회 문구로만 채점될 수 있었다(철회 쪽 쏠림, 같은 사건 중복 저장). 그래서 열쇠가 같은 기록이 없으면, 하루(`VERDICT_ACCURACY_SAME_EVENT_MATCH_SEC`, 시작값) 안의 대기 기록 중 제목 낱말이 같은 사건(`isSameEventTitles`, 낱말 2개 이상·60% 이상)인 것으로 채점하고 새로 저장하지 않는다. 규칙 판은 v3이다. `planVerdictAccuracy`는 처음 보는 사건만 초기 판정·시각(유닉스 초)·`algoVersion`·출처·제목으로 저장하고, 이미 있는 대기 기록은 6시간(`VERDICT_ACCURACY_MIN_VERIFY_HOURS`)이 지난 뒤 같은 배지면 `held`(유지 적중), 더 높으면 `upgraded`(상향 확정), 더 낮으면 `retracted`(오보·철회·하향)로 한 번만 채점한다. 철회 문구는 창을 기다리지 않는다.
- **저장소** `src/lib/verdictAccuracyStore.ts`과 D1 `drizzle/0066_verdict_accuracy.sql`(`verdict_accuracy_records`, `schema.ts`의 `verdictAccuracyRecords`, 유일 `(cluster_id, algo_version)`). 뉴스 스트림 빌드(`newsStreamService.ts`의 `buildAndCacheOnce`)가 번역 전 원문 페이로드로 `recordNewsVerdicts`를 best-effort로 부른다(응답을 막지 않고, D1이 없으면 `ok:false · db_unavailable`로 조용히 돌아간다). 표가 없으면 첫 쓰기 때 `CREATE TABLE IF NOT EXISTS`로 만든다.
- **공개 API** `GET /api/verdict-accuracy?limit=10`: 누적 기록 수·채점 완료 수·대기 수·판정별/전체 적중률·최근 채점 사례를 돌려준다. 채점 5건(`VERDICT_ACCURACY_MIN_SCORED_FOR_RATE`, 판정별도 같음) 미만이면 `hitRate`는 null이고 화면은 「실측 누적 중 (N건 기록 · 채점 대기)」로만 적는다. 0건은 200 `collecting`, 저장소를 못 읽으면 503 `unavailable`(no-store). 60초 기억 + CDN `s-maxage=60, swr=120`, IP 분당 30회.
- **화면**: `PipelineHealthStrip.tsx`의 투명성 블록에서 폴리마켓 적중률 바로 아래에 「사건 배지 판정 적중률」을 붙였다(10분마다가 아니라 패널을 열 때 `/api/verdict-accuracy?limit=10`을 읽는다). 폰은 `MobileMoreTab.tsx`의 「더보기」에 접힌 구역(`MobileVerdictAccuracyBlock`)으로 `/api/verdict-accuracy?limit=5`를 읽어 같은 문구를 보여 준다. 두 화면 모두 안내 문구와 판정별 줄·최근 사례 3건(데스크톱)을 싣는다.
- **테스트**: `verdictAccuracy.test.ts`(뽑기·규칙·저장 계획·집계·문구), `verdictAccuracyStore.test.ts`(가짜 D1로 저장·중복 방지·채점·실패 폴백), `route.test.ts`, `PipelineHealthStrip.test.ts`, `MobileVerdictAccuracy.test.ts`, `newsStreamService.verdictAccuracyHook.test.ts`.
- **사후분석 틀 (2026-12-25)**: `.agents/skills/signal-postmortem`의 실패 분류와 `backtest-expert`의 표본 기준을 채점 집계(`summarizeVerdictAccuracy`)에 맞춰 붙였다. 적중률 옆에 95% 신뢰구간(Wilson, `wilsonInterval`)을 적어서 표본 5건짜리 80%가 38~96%까지 흔들린다는 것이 같이 보인다. 오보·철회는 정정·철회·반박 문구로 센 건수와 배지가 내려가서 센 건수로 나누고(`retractedByText`·`retractedByDowngrade`), 채점 건수가 많은 전장 5곳을 따로 센다(`byTheater`, 전장 칸이 비면 「전장 미분류」). 전장별 줄은 데스크톱만 싣고 폰은 사유 줄까지만 싣는다. 채점 기준과 저장값은 바뀌지 않았다.
- **한계**: 철회·반박 판별은 제목·요약의 문구와 낱말 겹침만 보는 시작값 규칙이라 맥락을 읽지 못한다. 사건 열쇠는 번역 전 영어 제목 낱말에서 나오므로 번역문·다른 언어 제목은 묶지 못하고, 제목 낱말이 크게 바뀐 후속 보도는 다른 사건으로 기록된다. 배지가 안 뜬 사건(hero·flashHeroes 밖)은 기록되지 않는다. 실제 D1 적재·화면 모습은 아직 확인하지 못했다(단위·라우트·SSR 테스트만 통과). 원격 D1에는 `npm run db:migrate:remote`로 0066을 적용한다.

## 하루 결과 카드 (2026-12-26, 필성 지시)

`/api/og/daily-result?day=YYYY-MM-DD&lang=ko`가 한국 날짜(KST) 하루의 결과를 1200×630 이미지로 낸다. 그날 새로 기록한 사건 수(확인·유력 나눔), 그날 채점이 끝난 건수(유지 적중·상향 확정·오보·철회), 맨 아래 누적 한 줄이 들어간다. 사건 배지 판정 적중률 블록(`PipelineHealthStrip`) 맨 아래 「오늘 결과 카드 (이미지)」 링크가 새 탭으로 연다.
- **숫자는 서버가 읽는다**: 사건 카드(`/api/og/event`)와 달리 숫자를 쿼리로 받지 않는다. 받으면 «오보 0건»을 지어낸 이미지가 우리 이름으로 돌 수 있다. 쿼리는 날짜와 언어뿐이고, D1을 못 읽으면 기본 브랜드 카드로 보낸다. 계산은 `src/lib/dailyResult.ts`, 읽기는 `loadDailyResult`(`verdictAccuracyStore.ts`)다.
- **하루 적중률은 내지 않는다**: 하루 표본은 작아 흔들린다. 하루 숫자는 건수만 싣는다. 누적 비율은 채점 완료가 5건 이상일 때만 95% 구간과 같이 적고, 못 미치면 「표본이 적습니다」라고 적는다. 카드에는 「배지는 독립 매체 수로 센 값이며 보도가 사실이라는 뜻이 아닙니다」가 늘 붙는다.
- **한계**: 화면과 이미지 모양을 보지 못했다(글꼴·배치·숫자 크기는 시작값). 채점은 기록 뒤 6시간이 지나야 해서 새벽에는 채점 0건이 흔하다. 날짜는 채점 시각(`evaluatedAt`) 기준이라 기록한 날과 채점한 날이 다른 사건이 있다. 캐시는 엣지 5분이라 방금 채점된 건은 늦게 반영된다. 공유 단추와 자동 게시는 만들지 않았다(링크로 열어 저장).

## 증시 장 시작·마감 황금 Flash와 모바일 푸시 (2026-12-21)

글로벌 주요 증시의 정규장 개장·마감 직후 5분 안이면 알린다. 데스크톱 웹은 화면 테두리·배너가 황금색으로 번쩍이고, 모바일·앱은 Flash 팝업 없이 브라우저/PWA 알림과 앱 안 알림 목록으로 전달한다.
- **시각 판별** `src/lib/marketSessionAlert.ts`: 미국(NYSE·NASDAQ 09:30~16:00 ET), 한국(KRX 09:00~15:30 KST), 일본(TSE 09:00~15:30 JST), 영국(LSE 08:00~16:30), 독일(Xetra 09:00~17:30), 홍콩(HKEX 09:30~16:00 HKT)을 IANA 시간대로 읽어 서머타임을 자동 반영한다. 시장 현지 날짜가 주말이면 건너뛰고, 기본 휴장일(고정 공휴일·n번째 요일 공휴일·부활절 기반 휴장)만 거른다. 음력 연휴, 일본 대체휴일, 임시 휴장, 조기 마감은 넣지 않았다.
- **중복 차단**: 같은 시장·이벤트·현지 날짜(`us:market-open:2026-12-21`)당 하루 한 번만 발동한다. 기록은 `localStorage` `cv-market-session-alert-shown-v1`에 이틀만 남긴다. 감시자 `MarketSessionFlashWatcher`는 10초마다 확인하고 한 바퀴에 하나만 내보낸다(같은 시각에 열리는 한국·일본처럼 이벤트가 겹쳐도 배너·소리가 겹치지 않는다).
- **데스크톱**: `FlashAlertKind`에 `market_session`을 더하고 `flashTone`이 `gold`를 돌려준다. 기존 황금색 테두리(`#EAB308`·`#FACC15`), 금색 배지, 글로우를 그대로 쓰고 배지 문구는 「장 시작」/「장 마감」이다. `BreakingFlashBanner`는 거래소 이름과 현지 시각만 적고 누를 곳은 없다. 소리는 거시 «차-칭»이고 기존 음소거 설정(`cv-sound-enabled`)을 따른다.
- **모바일·앱**: `deliverMarketSessionEvent`가 `lib/mobileAudioBlock`의 모바일 경계(768px 이하 화면·거친 포인터·모바일 UA·Capacitor 앱)와 같은 판별을 쓰면 `pushFlashAlert`를 부르지 않는다. 권한이 있으면 `ServiceWorkerRegistration.showNotification`을 먼저, 없으면 `new Notification`으로 띄우고, 권한이 없거나 앱 WebView면 조용히 앱 안 기록만 남긴다. 권한은 `MobileMarketSessionInbox`의 「알림 허용」을 누를 때만 묻고, 웹 푸시 구독은 기존 `ensurePushSubscription`·`ensureNativePushToken`을 재사용한다. 앱 안 기록은 `marketSessionInbox.ts`(`localStorage` `cv-market-session-inbox-v1`, 최근 40건)에 두고 폰 알림 탭에 보여 준다. 모바일 Flash 차단으로 `flashBootHold`가 켜져 있어도 감시자는 모바일에서 그 문을 쓰지 않는다.
- **테스트**: `marketSessionAlert.test.ts`(시간대·서머타임·주말·휴장·5분 창·하루 한 번), `marketSessionDelivery.test.ts`(데스크톱 Flash, 모바일 푸시·기록 분기, Notification 안전 분기, 기록 저장소), `MarketSessionFlashBanner.test.ts`(황금 배지·테두리·글로우 렌더와 영어 화면).
- **한계**: 실제 브라우저 권한 요청·Service Worker 알림 수신과 Capacitor 앱 화면은 샌드박스에서 확인하지 못했다. 단위 테스트로만 검증했다. 휴장일 목록은 기본값이라 음력 연휴(설·추석, 홍콩 음력설)나 임시 휴장일에는 한 번 울릴 수 있다.

## 봇 차단 임시 해제 스위치 (2026-12-23, 필성 지시)

외부 진단·점검을 받을 때 봇 차단을 잠시 끄는 환경 변수 `BOT_GUARD=off`를 뒀다(`src/lib/botBlockGuard.ts`의 `isBotGuardOff`). 기본값은 그대로 막는다. 값이 `off`일 때만 미들웨어의 UA 403 차단이 빠지고, `/robots.txt`는 AI 크롤러 Disallow 없이 `/api/`·`/admin/`만 막는 한 줄로 바뀐다. 스캐너 경로 차단·API 출처 검사는 이 스위치와 상관없다. Vercel 환경 변수에 넣고 다시 배포하면 켜지고, 점검이 끝나면 변수를 지우고 다시 배포한다. 켜 두는 동안 AI 수집 봇과 스크래퍼가 페이지를 읽을 수 있다. 한계: 운영에서 실제로 풀리는지는 배포 뒤 `curl -A ClaudeBot`으로 확인해야 하고, 여기서는 단위 테스트로만 봤다.

## 북한 매체(조선중앙통신 등) 표시 원칙

필성 님 결정(2026-12-23 「이거 하자 ㄱㄱ」): 국내 접속이 막힌 북한 매체(`KR_BLOCKED_DPRK_HOSTS`, `src/lib/dprkMedia.ts`: kcna.kp·rodong.rep.kp·uriminzokkiri.com 등)의 글은 정보통신망법 44조의7 차단 위험이 있어 본문·사진 전체를 저장하거나 다시 게시하지 않는다. 뉴스 목록은 편집 데스크(`runNewsDesk`)가, 공식 문서는 `/api/official-docs`의 `publicDoc`이 요약·사진·보관본·파일 표시를 덜어 내고 제목 번역, 거리 두기 한 줄(「북한 관영 매체의 보도로, 북한 측 주장이다…」, AI 없이 고정 문장), 「국내 접속 차단」 표시(`krBlocked`), 원문 링크만 싣는다. 원문 전문 읽기(`/api/official-docs/fulltext`)는 이 호스트를 `kr-blocked`로 거절하고 리다이렉트로 들어와도 끊는다. 새 화면에 북한 매체 글을 실을 때도 `applyDprkMediaPolicy`를 거친다.

## 전선 도시 함락은 Flash 경보와 콜아웃으로 띄운다 (2026-12-27, 필성 지시)

「전선에서 도시 함락 같은 속보가 뜨면 Flash 알람이 뜨면서 콜아웃이 뜨게」. 점령·탈환·captured는 이미 전선 낱말이라 경보(심각도 4)였는데, 「Pokrovsk falls to Russian forces」·「러시아군 포크로우스크 함락」·「Russia claims full control of …」는 심각도 1이라 경보도 콜아웃도 없었다. 콜아웃 후보는 Liveuamap 큰 타격과 선박 피격뿐이라 뉴스로 들어온 함락은 후보가 될 수 없었다.
- **판별(`src/lib/cityFallFlash.ts`, `isCityFallText`)**: 제목에 함락 표현(`falls to`·`fall of <지명>`·`takes/claims full control of`·`overrun`·「함락」·「완전 장악」·「손에 넘어」)이 있고, 제목이나 본문에 무장 세력·전선 낱말(군·반군·전선, 교전국·전쟁 지역 이름 포함)이 같이 있어야 한다. 시장·기업·교도소·스포츠 같은 다른 뜻(`stock falls to`, `takes control of company board`, `$60`·`%`)과 미래형·경고·미확인(`could fall`, 「우려」)은 뺀다.
- **경보**: `bannerSeverity`가 이 판별을 통과한 제목을 4로 올린다(`isKineticText` 바로 뒤). 위쪽 가운데 Flash 배너·테두리·소리는 기존 경보 길 그대로다.
- **콜아웃**: `breakingCandidates`가 네 번째 인자 `news`(속보 수신함 `deskItems`)에서 RSS 속보 중 함락 제목(`isCityFallNewsItem`, 원문·번역 제목 중 하나만 맞아도 됨)을 후보에 더한다. 나머지 규칙은 그대로다: 화면을 연 뒤 새로 온 것만, 1시간 안, 동시에 하나, 250km 안은 「같은 지역 N건 더」로 합침, 15초, 지구본을 만지는 동안은 미룸. 콜아웃 배지는 수신함 카드와 같은 판정(확인·유력·단독 보도·자료 없음)이다.
- **같이 고친 것**: 「Police captured suspect in Kyiv」처럼 `captured` 뒤에 용의자·범인이 오는 체포 기사가 전선 경보(4)로 올라가던 것을 빼 냈다(`captured suspect·gunman·fugitive…`).
- **테스트**: `cityFallFlash.test.ts`, `bannerSeverity.test.ts`(도시 함락), `breakingCallout.test.ts`(후보·기준선).
- **한계**: 화면은 보지 못했다(이 환경에 브라우저가 없다). RSS 속보 좌표는 제목·본문의 지명으로 찾은 값이라 같은 이름의 다른 도시에 찍힐 수 있고, 콜아웃은 그 좌표에 붙는다. 「Russia claims full control of …」처럼 한쪽 주장도 경보로 올리며, 판정 배지(단독 보도 등)로만 구분된다. 교전국·전쟁 지역 이름을 맥락으로 인정해서 그 나라 기업 기사가 「…takes control of」로 올라올 수 있어 기업 낱말 목록으로 막았지만 목록 밖 낱말은 샌다. 낱말 목록은 사례로 잡은 시작값이다.

## 속보 읽음 표시와 j/k 카드 이동 (2026-12-27, 필성 지시)

속보 창에서 한 번 연 카드는 옅어지고(`data-flash-read`, 투명도 60%), 창 머리 건수 옆에 「안 읽음 N」이 붙는다(`data-desk-unread`). 읽음 목록은 `src/lib/flashRead.ts`(localStorage `vg_flash_read_v1`, 최대 500개, 오래된 것부터 버림)에만 두고 서버로 보내지 않는다. 지금 열려 있는 카드는 옅게 하지 않는다.
- **키보드**: `src/lib/flashDeskKeys.ts`. j/k로 카드를 아래·위로 옮기고(포커스를 옮기며 `scrollIntoView`), 카드가 포커스를 가진 채 Enter를 누르면 단추 기본 동작으로 열린다. 입력칸 안, Ctrl/⌘/Alt/Shift 조합, 키 반복, 한글 조합 중에는 받지 않는다. 속보 창이 가려져 있으면(`aria-hidden`) 듣지 않는다. s는 포커스가 있는 카드 줄에 별 단추(`data-flash-star`, `FlashStarButton`)가 있을 때만 누른다. 별 단추는 #1314(별표와 판정 승급 푸시)로 함께 들어와 있어서 지금은 s를 누르면 그 별이 눌린다. 안내 창에는 아직 싣지 않았다. 단축키 안내(`KEYBOARD_GUIDE_ROWS`)에는 J·K 한 줄을 더했다.
- **테스트**: `flashRead.test.ts`, `flashDeskKeys.test.ts`, `LiveFlashDesk.readKeys.test.ts`(연결은 소스 문자열로만 확인).
- **한계**: 화면과 키 동작은 브라우저로 보지 못했다. 읽음은 카드를 누른 것만 센다(스크롤로 본 것은 읽음이 아니다). 같은 속보가 다른 id로 다시 올라오면 안 읽음으로 돌아온다. 500개·투명도 60%는 시작값이다.

**국방부·군 공식 사진(`src/lib/officialDocs/defensePhotoPolicy.ts`, 필성 님 2026-12-27 「적용」):** 상업 이용이 허용된 6곳(미국 .mil·defense.gov·war.gov·DVIDS, 일본 방위성, 대만 국방부, 한국 국방부·합참 공공누리 1유형, 노르웨이 regjeringen.no, 러시아 mil.ru)만 사진을 띄운다. 그 밖의 나라 국방부·군(독일·네덜란드·호주·나토·IDF·우크라이나 국방부·ArmyInform·영국 국방부 경로·중국 국방부·81.cn·프랑스·스페인·폴란드 국방부 경로·체코·라트비아·에스토니아·리투아니아·루마니아·스웨덴·러시아 국방부 텔레그램·즈베즈다·예멘 26 September)의 사진은 저장하지 않고(`ingestRows.ts`) 이미 저장된 행도 `/api/official-docs`의 `publicDoc`이 `mediaUrl`·`mediaThumbUrl`을 비우고 `photoWithheld: true`를 단다. 사진 파일이 빼는 발행처 서버에 있어도 뺀다. 국영 통신사(TASS·RIA·CGTN) 사진은 통신사 사진이라 이 규칙 밖이다. 근거는 각 기관 이용 약관을 읽은 2026-12-23 조사다.

## 이메일 확인 링크는 버튼을 눌러야 확인된다 (2026-12-26)

필성 님 신고: 매일 브리핑은 잘 오는데 심층 보고서 확인 링크를 열면 「링크가 유효하지 않습니다」가 떴다. 사이트 `GET /email/confirm`이 열리자마자 워커를 불러 `confirm_token`을 NULL로 지웠기 때문에, 메일 앱·보안 스캐너의 프리페치나 두 번째 열기가 토큰을 먼저 쓰면 실제로 연 화면에 invalid가 떴다. 워커 확인 처리의 `catch`도 DB 오류까지 `invalid`로 돌려줘 원인을 가릴 수 없었다.

- **화면(`GET`)**: `src/app/email/confirm/route.ts`의 `GET`은 토큰을 쓰지 않고(워커를 부르지 않는다) 확인 버튼이 있는 화면만 그린다. 화면 문구·CSS는 `confirmPage.ts`, 다크 머리띠(`#02040A`)와 라이트 카드(`#FFFFFF`)는 `/email/done`과 같다. JavaScript 없이 동작하는 `<form method="post" action="/email/confirm">`이고, 토큰과 심층 분야(`cats`)는 hidden input으로 넘긴다. `cache-control: no-store`·`referrer-policy: no-referrer`·`x-robots-tag: noindex, nofollow`. 토큰 형식(64자 hex)이 아니면 워커를 부르지 않고 `/email/done?result=invalid`로 303 보낸다.
- **처리(`POST`)**: `POST /email/confirm`이 왔을 때만 `emailWorkerAction`으로 워커를 불러 토큰을 소비하고 `/email/done?result=…`(confirmed·confirmed-deep·invalid·error)로 303 보낸다.
- **워커**: `GET /email/confirm`은 예전 그대로 직접 호출·기존 테스트와 호환된다. 확인 처리 중 예외는 `console.error("[email-confirm] …")`(토큰 원문은 남기지 않는다)로 남기고, `?format=json`이면 500 `{ ok:false, state:"error" }`, 직접 연 HTML이면 500 오류 쪽지를 돌려준다.
- **오류 분리**: `src/lib/emailWorker.ts`의 `EmailActionState`에 `error`가 생겼다. 워커 5xx, `state:"error"`, JSON이 아닌 응답, 타임아웃·네트워크 예외는 모두 `error`이고 `invalid`는 토큰 형식 오류나 워커가 `state:"invalid"`를 준 경우뿐이다. `EmailDoneCopy.tsx`의 `result=error`는 「일시적인 서버 오류로 확인을 마치지 못했습니다. 잠시 뒤 같은 링크를 다시 열어 주세요.」(KO/EN)를 보여 준다.
- **테스트**: `src/app/email/confirm/route.test.ts`(GET 비소비·폼·POST 처리·오류), `src/lib/emailWorker.test.ts`(오류 매핑), `src/app/email/done/EmailDoneCopy.test.ts`, `emailConfirmWelcome.test.ts`(워커 500·로그에 토큰 없음).
- **한계**: 실제 메일 앱의 프리페치를 재현한 것이 아니라, GET이 워커를 부르지 않는다는 점을 단위 테스트로 확인했다. 화면 모양은 실제 브라우저로 보지 못했다.

## 연례 보고서 노트 (2026-12-26, 필성 지시)

큰 싱크탱크가 해마다 내는 보고서를 노트 한 장으로 정리해 가운데 창으로 연다. 시그널 데스크 「보고서함」 탭 맨 위 「연례 보고서 노트」 선반에서 카드를 누르면 열린다(2026-12-26, 첫 진입 자동 팝업을 해제하고 옮겼다 — 「보고서함」 진입점이며 심층 보고서 「아카이브」 탭에는 넣지 않았다). 선반은 `AnnualReportShelf.tsx`, 창은 전역 `AnnualReportNoteModal` 하나다. 지금은 CFR(미국 외교협회) 「Preventive Priorities Survey 2027」 한 편이다.
- **자료는 사람이 쓴 정적 파일이다**: `src/data/annualReports/`(`cfrPps2027.ts`, 형식은 `types.ts`, 목록은 `index.ts`). 열 때마다 AI가 요약하지 않는다. 줄마다 원문 PDF 쪽수(PDF 뷰어 기준, 인쇄 쪽번호보다 2 크다)와 관측·주장·한계 표시를 달고, 인용은 15낱말 이하로 원문 그대로 적는다. 형광펜은 인용 속 `**…**` 대목에만 칠하고 우리 요약에는 칠하지 않는다. 요약은 「~습니다」 짧은 문장이고 한 줄에 130자를 넘기지 않는다(테스트가 본다).
- **인용 대조**: PDF는 저작권과 크기 때문에 저장소에 두지 않는다. `python3 -I scripts/verify-annual-report-quotes.py <원문.pdf> src/data/annualReports/cfrPps2027.ts`가 각 인용이 그 쪽 텍스트에 실제로 있는지 본다(`pdftotext` 필요). 2026-12-26에 7건 모두 맞았다. vitest는 구조(30건, 등급 9·9·12, 칸별 4·2·3·5·4·12, 쪽수 범위, 인용 길이)만 본다.
- **전망은 보고서에 있을 때만 쓴다**: 「보고서가 내다본 내년」 묶음은 보고서 자체 문장(응답자가 우크라이나 전쟁이 2027년 깊숙이 이어진다고 본 것)에 기대고, 우리가 예측하지 않는다. 전망이 없는 보고서는 「전망을 따로 다루지 않습니다」라고 적는다. 설문 결과는 전문가 의견이지 예측 모델이 아니라고 창 아래에 적는다.
- **3×3 격자**: 가능성(가로)×영향(세로) 칸에 건수와 이름만 둔다. 원문 17쪽 차트의 점 위치는 옮기지 않는다. 가능성·영향 축은 원문 머리글 「Likelihood; Impact」 순서로 확인했다(서안·가자는 가능성 높음·영향 중간, 쿠바·대만·대형 테러는 가능성 중간·영향 높음).
- **「30초 핵심만」**: 핵심 표시한 줄과 한계 묶음만 남긴다. 한계는 끄지 않는다.
- **표지와 사진은 쓰지 않는다**: CFR이 표지 이미지 재사용을 허락했는지 확인하지 못했다. 약관 페이지는 받아지지 않았고, 검색에서는 CFR Press 출판물 재게재에 허락 양식이 필요하다는 안내만 봤다. 카드는 기관 이름과 제목만 쓴다.
- **쓰지 않은 것**: 원문 「About」 쪽의 센터 자체 정치 성향 문장(트럼프 행정부 비판 등)은 노트에 싣지 않았다. 싣는다면 센터의 주장으로 표시한다.
- **코드**: `src/components/globe/AnnualReportNoteModal.tsx`(창, 전역 마운트는 `GlobeDashboard`의 싱크탱크 리더 옆), `src/lib/annualReportStore.ts`, 선반은 `ThinkTankFeedPanel.tsx`. 테스트는 `annualReports.test.ts`·`AnnualReportNoteModal.test.ts`. 새 보고서는 파일을 만들고 `index.ts`에 한 줄을 더한 뒤 위 대조 스크립트를 돌린다.
- **한계**: 화면을 보지 못했다(샌드박스에 브라우저가 없고 PR 브랜치에는 미리보기가 없다). 창 크기·글자 크기·형광펜 색은 시작값이다. 노트 글은 한국어뿐이고 영어 화면은 그 사실을 한 줄로 밝힌다. 뉴스/예측시장 연결은 아직 없다. 줄 요약은 사람이 쓴 해석이라 필성의 검수가 필요하다.
- **지난해판 대비 (2026-12-26)**: 건마다 `prevTier`(지난해 30건에서의 등급, `null`이면 신규)를 달고, `compare.ts`가 올라감·내려감·신규·그대로를 센다. 창에는 「2026년판과 맞대 보면」 표와 격자 칸 이름 뒤 「(II→I등급)」·「(신규)」 표시가 나온다. 2027 대 2026은 올라감 1(예멘), 내려감 7(베네수엘라·러시아-NATO·북한·남수단·소말리아·아이티·수단), 신규 3(쿠바·대형 테러·콜롬비아), 그대로 19, 빠짐 3(미국 내 정치 폭력·모잠비크·방글라데시)이다. 지난해판 PDF(21쪽)를 읽고 등급 표를 맞댄 값이고, 지난해 10·10·10 분포와 맞는지 테스트가 본다. CFR은 건별 순위표를 내지 않고 등급만 매기므로 「순위」가 아니라 「등급 이동」으로만 적는다. 설문 문항·표본이 해마다 달라 같은 잣대의 변화가 아니라는 말을 표 아래에 적었다. 지난해판 쪽수(`prevPdfPage`)는 지난해 PDF 기준이다. 한계: 지난해판 쪽수는 키워드로 쪽만 대조했고 인용 스크립트는 올해판만 본다.
- **지도에서 보기 (2026-12-26)**: 격자 칸 안 이름(밑줄)을 누르면 노트 창을 닫고 그 지역으로 지구본이 간다(`GlobeDashboard`가 `onFlyTo`로 `unifiedFlyTo(lat, lng, 1.1)`을 넘긴다). 좌표(`geo`)는 지역 중심을 우리가 고른 근사값이고 사건 지점이 아니다(서안·가자는 각 지역 중심, 대만은 섬 중앙, 사헬은 말리 부근, 카메룬은 북서부). 장소가 없는 AI 사이버공격·대형 테러는 단추가 없다. 보고서 안내 문구와 칸 아래 설명에 근사값이라고 적었다. 한계: 지구본이 실제로 그 자리로 가는 모습과 고도 1.1이 지역 단위로 적당한지는 화면으로 못 봤다. 속보·예측시장 연결은 이 PR에 없다.

- **보고서 4편 더 (2026-12-26, 필성 지시 「6개 한번에」)**: ODNI 2026 위협평가(`odniAta2026.ts`, 34쪽 전체), USCC 2026 보고서 요약본(`usccAnnual2026.ts`, 56쪽 요약본만), SIPRI 2026 연감 무료 요약본(`sipriYearbook2026.ts`, 28쪽), USGS 광물 통계 2026(`usgsMcs2026.ts`, 226쪽 중 앞 PDF 4~20쪽만). 격자가 없는 보고서는 `contingencies`를 빈 배열로 두면 격자·지난해판 표가 빠진다. `methodTitle`·`authorNote`·`footerNote`로 조사 방법 제목, 저자 한 줄, 맨 아래 문구를 보고서마다 바꾼다.
  - **표시 원칙**: 정부·의회 기관이 직접 낸 평가(ODNI·USCC)는 사실이 아니라 기관의 판단이라 줄을 「주장」으로 적고 저자 줄에 그렇게 밝힌다. 통계집(USGS)과 연구소 집계(SIPRI)의 수치는 「관측」(보고된 값)으로 적는다.
  - **인용 대조**: 51건 모두 `scripts/verify-annual-report-quotes.py`로 원문과 맞는다. 스크립트는 줄바꿈용 소프트 하이픈을 지우도록 고쳤다. 2단 편집 PDF(USCC 32쪽)는 추출 순서가 섞여 이어 읽히지 않는 문장은 인용 없이 요약만 적었다.
  - **못 한 것**: DoD 중국 군사력 보고서(media.defense.gov)와 UNCTAD 해운 보고서(unctad.org)는 이 환경에서 403이라 만들지 못했다(우회하지 않았다). DoD는 2026년판을 확인하지 못했고 2025년 12월판이 최신이다. USCC 본문 10개 장, SIPRI 연감 본문, USGS 광물별 각론은 읽지 않았다. 저작권·이용 조건은 미국 정부 문서(ODNI·USGS)만 공공 저작물로 보고, USCC·SIPRI는 확인하지 못했다. 화면은 보지 못했다. 줄 요약은 사람이 쓴 해석이라 필성의 검수가 필요하다.
- **첫 진입 자동 열기는 2026-12-26 해제**: 실서버 점검에서 입장 직후 「2027년 주시할 충돌 30건 설문」 노트 창이 지구본을 덮는 것을 확인해 `AnnualReportReleaseWatcher`·`annualReportRelease.ts`와 그 테스트를 지웠다. 보고서 노트는 저절로 뜨지 않는다 — 시그널 데스크 「보고서함」 탭 맨 위 선반(`AnnualReportShelf`, `data-annual-report-open`)에서 카드를 눌러야 열린다. `publishedOn` 필드는 자료에 남겨 둔다.

## 진영 면 소스는 단순화를 끄지 않는다 (2026-12-26, 필성 제보)

호버나 카드를 열 때 지구본의 한 구역이 보였다 안 보였다 한다는 제보가 있었고, 콘솔에 «Max vertices per segment is 65535: bucket requested 99480»이 일곱 번 떴다. 진영 면 GeoJSON 소스 넷(축 허브·위성국·동맹·스윙)이 `tolerance={0}`이라 나라 윤곽을 줄이지 않고 타일에 실었고, 해안선이 긴 나라는 저줌 타일 하나가 한도를 넘어 그 면이 통째로 빠진 것으로 본다. 값을 `src/lib/blocGeojsonTolerance.ts`의 `BLOC_GEOJSON_TOLERANCE`(0.375, geojson-vt 기본값)로 바꿨다. `blocGeojsonTolerance.test.ts`가 0이 돌아오는 것을 잡는다.
- 한계: 경고가 어느 레이어에서 났는지는 콘솔 메시지에 없어서 진영 면이 원인이라는 것은 코드 읽기로 좁힌 추정이다. 이 환경에는 WebGL이 없어 고친 뒤 화면을 보지 못했다. 같은 경고가 계속 뜨면 다음 후보는 야경 도시 윤곽 선(`night-urban-edge`·`night-urban-halo`)과 도로 소스다.

## 전역 야경에서 확대 야경으로 넘어가는 구간 (2026-12-26, 필성 지시)

「야경이랑 확대해서 보이는 야경 자연스럽게 뜨도록」. NASA 등고선 면(`night-glow-fill`)이 줌 8까지 0.8을 쥐고 있다가 9.5~12에서 급히 빠져, 5km 칸 모양 덩어리와 바탕지도 길 불빛이 같이 보이는 구간이 길었다.
- glow 불투명도를 줌 6부터 완만하게 내리고(7에서 0.9, 8에서 0.7, 9에서 0.48, 10에서 0.28, 11에서 0.12, 12에서 0.04) 줌 13에서 0이 되게 긴 꼬리를 뒀다.
- 바탕지도 길 번짐(`night-road-bloom`)은 줌 9.4, 중간 길은 9.6, 골목은 10에서 다 차오른다(각 0.8·0.4·0.4줌 늦춤). 큰 길(`night-road-glow-major`)은 줌 8.2 그대로다. 번짐이 glow의 부드러운 느낌을 이어받게 하려는 것이다.
- `nightLightsGlobal.test.ts`가 glow가 줌 한 칸에 0.25 넘게 꺼지지 않는지, 줌 6~12에서 glow와 큰 길 불빛의 합이 0.85 아래로 내려가지 않는지 본다.
- 한계: 이 환경에 WebGL이 없어 화면으로는 못 봤다. 줌 값은 코드에서 두 층의 곡선을 맞대 잡은 시작값이다. 아직 덩어리 모양이 거슬리면 glow 꼬리(줌 9~12)를 더 일찍 내린다.
- **도시 외곽선은 모두 뺐다 (2026-12-26, 필성 지시)**: `night-urban-halo`·`night-urban-edge` 레이어를 지웠다. 어느 줌에서도 도시 윤곽선이 그려지지 않고, 야경은 NASA 등고선 면·작은 도시 점·길·바탕지도 불빛이 맡는다. `urban` 소스는 쓰는 레이어가 없어 더는 받지 않는다(`public/data/night-lights/urban.json`은 굽는 스크립트 때문에 남겼다). 위 전역 야경 절의 「도시 경계선은 확대해야 나온다」는 이 항목으로 대체된다. 화면은 못 봤다.

## 실서버 첫 진입 UX 4종 수정 (2026-12-26, 필성 지시)

- **연례 보고서 노트 자동 팝업 해제**: 입장 직후 노트 창이 지구본을 덮던 `AnnualReportReleaseWatcher`·`annualReportRelease.ts`(와 테스트)를 지웠다. 진입점은 시그널 데스크 「보고서함」 탭 맨 위 `AnnualReportShelf.tsx`(`data-annual-report-shelf`, 카드마다 `data-annual-report-open`)이고, 누를 때만 `AnnualReportNoteModal`이 열린다. 도크 싱크탱크 패널(`ThinkTankFeedPanel`)의 선반은 걷었고 심층 보고서 「아카이브」 탭에는 넣지 않았다. 노트 창의 종이색은 사건 파일·싱크탱크 리더와 같은 양피지 팔레트라 그대로 둔다.
- **「상황이 바뀌면 알려드릴까요?」 배너 (`PushOptInBanner`)**: 랜딩 히어로가 덮고 있는 동안에는 55초 체류 타이머를 걸지 않는다(`useLandingCurtainActive` — 히어로를 보는 시간까지 세면 입장하자마자 떴다). 시그널 데스크의 「매일 07:00 브리핑 받기」 버튼(`[data-desk-briefing-signup]`)이 보이면 그 위로 올려(측정한 버튼 top + 8px, `data-push-optin-lift`) 버튼을 가리지 않는다.
- **80% 프리징 조사**: 실서버(`?enter=1` 직접 진입)에서 로딩 73%→81%→로딩 막 해제는 10.6s→14.2s→15.4s였고, 120ms를 넘는 메인 스레드 작업은 전부 MapLibre `frame`(triggerRepaint) rAF 콜백이었다(테스트 브라우저 GPU에서 프레임당 0.6~3.2s). 우리 JS의 동기 작업은 로딩 구간에 최대 ~850ms(대부분 300ms 이하)였다. 손댄 곳은 하나 — `deferredHeavyReady`(API 서른너덧 개를 부르는 무거운 감시자)가 대시보드 마운트 1.8초 뒤에 켜져 80% 구간·입장 직후의 지구본 렌더 프레임 위에 얹히고 있어, 데스크톱은 `globeReady` 뒤 1.8초 + 한가할 때로 미뤘다(폰은 전과 같이 마운트 1.8초 뒤).
- **UKMTO 한국어 요약**: `ukmtoDesk.ts`의 `buildUkmtoKoDigest(detail)`가 원문의 UKMTO 상용 문구에서 확인되는 사실만 한국어 항목(최대 4개)으로 뽑는다(예: 「승무원 전원 안전 · 정체불명 발사체에 피격 · 화재 진화됨 · 환경 영향 보고 없음」). 번역 API 호출은 0건이다. 한국어 화면은 요약을 먼저 보이고 영문 원문은 `<details data-ukmto-original>`(「영문 원문 보기」)로 접어 두며, 요약을 만들 수 없는 원문은 요약을 지어내지 않는다. 영문 화면은 원문 그대로다.
- **브랜드·건수**: 랜딩 히어로·하단 푸터의 `VG / 01` 잔존 2곳을 `CCG / 01`로 바꿨다. 시그널 데스크 건수는 `sorted` 하나를 기준으로 머리말·카테고리 탭(전체·하위)·판정 막대가 모두 같은 수를 센다 — 예전에는 판정 막대가 필터 전 `items`(탈락 1건 포함), 「전체」 탭이 예측시장 연동 묶음 2건을 뺀 `flashCatItems`를 셌다.
- **검증**: `npx vitest run`(해당 묶음 149파일 1260테스트 + 최상위 components 33파일 237테스트) 통과, `npm run lint`, `tsc`(변경 파일 스코프), `verify:maplibre·ui-tokens·product-spec·workers-assets·security` 통과. 전체 `tsc`·전체 `vitest`는 이 샌드박스 메모리에서 OOM이라 CI에 맡긴다. 화면 확인: 새 배너 자리·요약 행 모양은 실제 브라우저에서 보지 못했다.

## 우측은 속보 전용 · 하단 서랍(트레이딩·시그널·자료·보고서·원문) · 속보 노트 보고서 (2026-12-26, 필성 지시)

「우측에 있는걸 하단부에 옮기고, 속보창만 우측에 남겨라」·「원문확인을 아래에서, 속보요약을 우측에서」·「한줄 요약이 아니라 사건창마다 보고서 창이 나와서 그 뉴스기사를 요약해주는거지. 연례 보고서 요약하듯이 노트정리처럼. 그리고 관련 근거도 같이 나와주면 좋겠고」·「하단부는 따로 원문에 대해 켜고 싶을때 키는 그런느낌으로」·「번역 및 AI 토큰 과사용되어 과금 폭탄 발생하지 않게」·「우측 속보는 최대 100여개씩」·「1안 · 저 8개 탭 도크까지 전부 하단 서랍으로 내리기」.
- **우측 `LiveFlashDesk` = 속보 카드 목록 하나만**: 머리말 `SIGNAL_DESK_TITLE`은 `{ ko: "속보", en: "FLASHES" }`, 카테고리 칩은 속보용 다섯(전체·거시·국채·에너지·해운·통상·제재·안보·전보)뿐이고, 예측시장 연동 묶음이 맨 위 + 전 분류 카드 목록. 옛 「시그널·인물·예측시장·보고서함」 네 탭(`data-desk-tabs`)과 시그널 보드·회색지대 줄·TraderTriggersStrip·CrinkInboxSection·PrimaryRecordFeed·UKMTO/국방부/군사동향 목록·KeyVoiceStrip·AnnualReportShelf·OfficialRecordsStrip은 전부 하단으로 내렸다. 옛 우측 8개 탭 도크(`RightDock` JSX)도 우측에서 제거.
- **점진 로딩 상한 100건**: `DESK_MAX_ROWS = 100`(`lib/liveDesk/progressiveRows.ts`, `capDeskRows`), 첫 8장 → 260ms마다 12장씩 `data-desk-more`(누르면 더 보기)로 100장까지 이어 그리고 멈춘다. 100건을 넘으면 `data-desk-capped`(「최신 100건까지 표시 · 전체 N건」). `useTr` 범위는 그린 제목(revealRows ≤ 100) + 앞 `SUMMARY_TR_LIMIT = 40`건 요약 — 늘리지 않았다.
- **하단 서랍 `BottomIntelStack` (`IntelNewsSheet`)**: 평소 닫힘(`autoOpenOnMount={false}`). 접힌 바는 1줄 헤드라인 대신 「시그널 · 원문」 열기 손잡이(`data-intel-drawer-handle`, `INTEL_DRAWER_TITLE`). 상위 탭은 넷(`data-intel-primary-tab`): **트레이딩**(기본; 알약 시장·거시·기업·에너지·지진·해양·회랑·차단·긴급공시·무기수출 — 시장·거시는 `MarketMacroNewsPanel`, 기업은 `CoreCompanyNewsPanel`, 나머지 5개 알약은 `RightDock` 한 칸씩 embedded), **시그널**(보드·UKMTO·국방부·군사동향·전선·육상·동향·GDELT·VIINA·텔레그램 — 보드~군사동향은 `SignalDrawerSections`, `data-desk-cat-tab="defense"`는 국방부 알약에 유지), **자료·보고서**(인물·보고서함(CFR/USCC 선반+공식 기록)·싱크탱크·1차 원문·영상 — 연례 보고서 선반은 여전히 심층 보고서 「아카이브」에는 넣지 않는다), **원문**(노트 보고서의 「하단에서 원문 보기」로만 열림: 원문 제목·발췌·출처·시각·`원문 기사 열기 ↗`·`[번역]` 버튼). 옛 탭 이름(`openNewsPanel(tab)`)은 `resolveIntelDrawerLocation`으로 새 탭·알약에 매핑. 지경학 모드(`preferEconomyNews`)의 경제 탭·「속보 피드」 목록은 그대로.
- **`SignalDrawerSections`**(`components/globe/desk/SignalDrawerSections.tsx`): 우측에서 옮긴 시그널·인물·보고서함·1차 원문 섹션을 `pill`로 골라 그린다(`pill` 없으면 옛 전체 시그널 화면). 새 `useTr`/자동 번역 없음 — `title` 등 이미 받아 둔 필드만.
- **속보 노트 보고서**: 카드 클릭 → `FlashNoteReportModal`(양피지, `data-flash-note-report`, `zc("alert")`)이 먼저 뜨고 「교차검증 사건 파일 전체 보기 →」로 기존 `ParchmentDossier` 전환(`reportMode: "note" | "dossier"`). 노트는 순수 빌더 `lib/flashNote/buildFlashNote.ts` — `flashVerdictFor` 번들 + `buildRuleBasedClaimMatrix` + `buildDossierEvidence` 결과만 규칙으로 정리(무슨 일·확인된 것·아직 확인되지 않은 것·관련 근거·한계, 없으면 「없음·미확인」, 투자 권유 표현 금지, `30초 핵심만` 토글). 새 번역·AI 호출 0건.
- **과금 안전**: 원문 탭의 `[번역]`만 사용자가 눌렀을 때 기존 `translateTextsBatch`(서버 D1 30일 캐시·single-flight·일일 20만 자 상한) 한 건 호출. 노트 빌더·모달·이동한 섹션·8개 도크 알약에는 `fetch`/`translate-text`/`claude` 호출이 없다(`buildFlashNote.test.ts`·`FlashNoteReportModal.test.ts`가 소스로 고정).
- **테스트**: `liveFlashDesk*`·`figmaTerminalAlign`·`flashDeskSignalHierarchy`·`LiveFlashDesk.marketNews`·`breakingFeed`·`BottomIntelStack.breakingFeed`·`BottomIntelStack.corporateTab`·`AnnualReportNoteModal`·`KeyVoiceStrip`·`OfficialRecordsStrip`·`AllianceGreyzoneStrip`·`DodContractsPanel`·`CrinkWatchWindow`·`mapCardFlyThenOpen`·`useMaritimeAlertBriefs`·`marketBoardDock`·`bottomNewsSheetUnify`를 새 배치에 맞게 갱신, `buildFlashNote.test.ts`·`FlashNoteReportModal.test.ts` 신설.
- **e2e 스모크**: `e2e/smoke.spec.ts` ③·④가 없어진 `[data-right-dock]`를 찾던 것을 새 계약으로 고쳤다 — ③은 오른쪽 「속보」 창과 안 겹치는지, ④는 우측 도크 0개·닫으면 `[data-desk-inbox-toggle]`만 남고 다시 열면 숨는지(헤더 닫기 단추 이름 「속보 창 닫기」/Close the flash panel).
- **우측 기둥 오른쪽 정렬(2026-12-28)**: 기둥(`data-right-rail`)은 가장 넓은 칸(전술 범례·속보 알림)의 폭으로 서는데, 「시그널 데스크」 여는 단추(`DeskInboxToggle`)가 `w-fit`만 있어 기둥 왼쪽에 붙고 오른쪽 끝에서 270~290px 떨어져 e2e ④(오른쪽 끝 40px 이내)가 계속 떨어졌다. 단추에 `self-end`를 달아 기둥 오른쪽에 붙인다. 화면은 못 봤고, 원인은 측정값이 단추 글자 폭(안 읽은 수)에 따라 268~291로 달라지는 것으로 좁힌 추정이다.
- **한계**: 샌드박스에 WebGL·브라우저가 없어 하단 서랍 알약 모양·`RightDock` embedded 폭·모바일 배치는 화면으로 보지 못했다. 전체 `tsc`·전체 `vitest`는 이 샌드박스 메모리에서 OOM이라 변경 파일 스코프와 CI에 맡긴다.
- **새 속보 도착 비행 (2026-12-26, 「그 새로운 속보가 뜨면 속보창으로 상단중앙에서 날아가는 효과까지」)**: `lib/liveDesk/flashArrivalFlight.ts` + `components/globe/FlashArrivalWatcher.tsx`(GlobeDashboard에 늘 마운트). GlobeDashboard가 `deskItems`의 id를 `nextFlashArrivalState`로 견줘 첫 스냅샷은 기준선으로만 기억하고, 그 뒤 새 id가 들어올 때만 `emitFlashArrivalEvent`를 보낸다. 감시자가 상단 중앙(뷰포트 7.5%, 44~120px)에서 레드 속보 칩(`새 속보`/`NEW FLASH`, `data-flash-arrival-fly`, `FLASH_ARRIVAL_CHIP_COLORS` — 빨간 그라데이션 바탕·밝은 빨강 테두리·빨간 발광·흰 발광 점 `data-flash-arrival-dot`)을 호를 그려 우측 「속보」 창 머리말(`[data-live-flash-desk] [data-flash-desk-header]`)로, 창이 닫혀 있으면 「속보」 여는 단추(`[data-desk-inbox-toggle]`)로 날려 안착시키고 `flash-desk-pulse`(240ms × 2, `@media (prefers-reduced-motion: reduce)`에서 끔)로 반짝인다. 키프레임은 `transform`·`opacity`만, `prefers-reduced-motion`·폰·숨김 탭은 생략, `FLASH_ARRIVAL_COOLDOWN_MS = 1200` 쿨다운으로 한 번에 한 개만. 테스트 `flashArrivalFlight.test.ts`(초기 로드 미발동·reduced-motion·쿨다운·선택자·CSS).


## FREE / PRO 2단 비교표 — 다니엘 기준 + 비상업 소스 약관 점검 (2026-12-26, 필성 지시)

「그들의 맞게 상품구성 설계하자」→「ㄱㄱ」으로 확정한 2단 경계를 얼리버드 창(`ProEarlyBirdModal`)에 반영했다. 가격은 그대로 첫 2개월 $29/월 → 이후 $49/월이고, Polar.sh 연결 전이라 결제창은 열리지 않는다(이메일 예약만).
- **FREE**: `1 관측` 야경 지구본 · 기본 속보·수렴 배너 · 예측시장 확률·24h 변동 · 원문 링크 · 1줄 요약 · 매일 07:00 브리핑 메일.
- **PRO**: `3 트레이더 상황판` · 평시 대비 `Nx` 기준선 · 전역 급유기 보라색 궤적 · 레이스트랙/공역 텅 빔(화면 배선 예정) · AIS 끄기(다크 선단)·BGP 선행 신호 · 즉시 초인종 알림(예정) · A4 전문 읽기 · A4 PDF 다운로드·본문 인용 자료(예정) · `72h 타임스크러버` 전체(예정) · 1클릭 16:9 브리프 카드(워터마크 포함 FREE / 워터마크 없음 PRO, 예정) + 기존 잠금 줄(달러 유동성·COT 6개 시장, 매크로 래더)과 조건부 경보(무료 2개) + 기존 베타 선공개 9줄.
- **상태 표기(정직)**: `free` · `gated`(지금 실제 ProFeatureGate 2곳) · `limited`(조건부 경보 무료 2개) · `beta-open`(†, 베타 기간 중 누구나 — Polar.sh 결제가 열리면 Pro 전용으로 잠김) · `planned`(◇, 아직 앱에 없음 — 만들어지면 베타 중 무료 공개 후 정식 출시 때 Pro 전환). 예정 줄을 "유료 잠금 완료"처럼 적지 않는다.
- **DESK**: 팀·리서치펌 개별 상담 월 $199~, 결제창 없이 `mailto:contact@crosscheckglobe.com` 문의만(`PRO_COMPARISON_DESK`, `data-earlybird-desk`).
- **비상업 소스 점검**(`docs/commercial-licensing.md` 새 절): GFW는 `/api/dark-fleet` 이 유료 티어에서 `license_required` 로 막고, 익명 Open Waters AIS 는 워커가 `COMMERCIAL_TIER_ENABLED=true` + 토큰 없음일 때 호출을 건너뛰며 `showAis` 는 `layerPrefGate` 가 유료 티어에서 강제 OFF 한다. **GTA(`gta-interventions`)는 런타임 차단이 없다** — `PREF_TO_LAYER_ID` 에 `showGtaInterventions` 매핑이 없고 라우트에도 티어 검사가 없다. 지금은 `COMMERCIAL_TIER_ENABLED=true` 빌드에서 `verify:commercial` 이 31건(레이어 30 + SIPRI 1)을 잡아 빌드를 막는 것뿐이다. 유료화 전에 GTA 매핑을 먼저 넣어야 한다.
- **코드**: `src/lib/proComparison.ts`(+`proComparison.test.ts`), `src/components/beta/ProEarlyBirdModal.tsx`(+`betaFunnelUi.test.ts`).
- **한계**: 브라우저 화면으로 새 표(22줄)와 DESK 줄 모양은 보지 못했다(SSR 단위 테스트만). 예정 항목의 일정은 없다.

## 속보 별표와 판정 승급 푸시 (2026-12-27, 필성 지시)

속보 카드 오른쪽의 별(☆)을 누르면 그 속보를 따라간다. 판정이 단독 보도·자료 없음에서 유력으로, 유력에서 확인으로 올라가면 창을 닫아 둬도 웹 푸시가 간다. 화면이 열려 있을 때의 도장 연출(`VerdictUpgradeStamp`)은 그대로고, 이 기능은 화면을 닫은 사이의 승급을 알리는 쪽이다.
- **화면**: `FlashStarButton`(`LiveFlashDesk` 카드 줄에 한 줄로 끼움), 목록은 `src/lib/flashStars.ts`(localStorage `vg_flash_stars_v1`, 열 개까지). 별을 달면 푸시 권한을 묻고(`ensurePushSubscription`), 허용하면 `/api/flash-stars`로 서버에 올린다. 허용하지 않으면 별표만 이 브라우저에 남고 단추 옆에 「알림 꺼짐」이 붙는다.
- **서버**: `workers/cron-ingest/src/starAlerts.ts`. 5분 크론(`runFastAlerts`)이 `/api/news-stream`을 한 번 읽어 별표 단 속보의 판정을 매긴다. 처음 읽은 판정을 기준으로만 잡고, 기준보다 높아졌을 때만 푸시한다. 이미 알린 순위 이하·내려간 판정은 알리지 않는다. 확인까지 오르면 구독을 끄고, 72시간이 지나면 만료한다. 보내지 못하면 알린 순위를 올리지 않아 다음 회차에 다시 시도하고, 푸시 구독이 사라졌으면(`gone`) 구독을 끈다. 새 유료 API·LLM·번역 호출은 없다.
- **표**: `drizzle/0072_flash_star_subscriptions.sql`. 원격 D1에는 `npm run db:migrate:remote`로 적용해야 한다(적용 전에는 워커의 별표 등록이 오류를 내고, 다른 알림은 영향이 없다). 워커가 SQL을 직접 쓰므로 `schema.ts`에는 넣지 않았다. 구독자당 열 개, 전체 5,000행, 회차당 500행까지.
- **API**: `/api/flash-stars`(GET 목록·POST 켜기·DELETE 끄기)는 `conditionalAlerts` 속도 제한 묶음을 같이 쓴다. 푸시 주소는 허용한 푸시 서비스 호스트만 받는다.
- **말하는 범위**: 서버가 보는 판정은 독립 매체 수로 센 매체 판정뿐이다. 화면에서 센서 근거(위성 열점·경보)로 올라간 판정은 서버가 모르므로, 화면에서 「확인」으로 보이는 속보도 서버 기준으로는 아직 유력일 수 있다. 푸시 문구에도 「독립 매체 수로 센 판정이며 보도가 사실이라는 뜻은 아닙니다」를 단다. 뉴스 스트림의 hero·flashHeroes·verified·stateMedia 밖에 있거나 판정이 없는 속보는 평가하지 못하고 건너뛴다.
- **테스트**: `starAlerts.test.ts`(판단 규칙, 문구, 실제 SQLite로 켜기·끄기·상한·기준·승급·재시도·만료, `vitest.config.ts`에 포함), `flashStars.test.ts`, `FlashStarButton.test.ts`, `src/app/api/flash-stars/route.test.ts`.
- **한계**: 화면과 실제 푸시 수신은 보지 못했다(이 환경에 브라우저·푸시 서비스가 없다). 워커 배포 전에는 서버 쪽이 돌지 않는다. 별표 열 개·72시간·5분 간격은 시작값이다.

## 지도 위 국가·진영 설명 카드는 띄우지 않는다 (2026-12-27, 필성 지시)

지도 위를 훑을 때 커서 오른쪽에 뜨던 국가 설명창을 껐다. 국가 영토(`country`) 카드는 12/19에 이미 껐고, 이번에는 국가 이름과 소속 설명을 보이던 진영 면 카드 넷(동맹 블록 `allied-bloc`, 스윙·BRICS+ `swing-bloc`, CRINK 축 허브 `axis-hub`, 연계국 `axis-satellite`)을 같은 방식으로 숨겼다. `buildHoverCard`(`useHoverCard.ts`)가 이 네 면에서 숨김용 기본(`ocean`) 카드를 돌려주고, `HoverCardLayer`가 그 카드를 그리지 않는다.
- 군사기지·분쟁 구역·GPS 재밍·자원 매장·함선·항공기 같은 데이터 카드는 그대로다. 스윙·BRICS+의 클릭 상세 카드도 그대로다.
- 테스트: `useHoverCard.test.ts`, `swingBlocCard.test.ts`, `CursorHoverCard.ssr.test.ts`를 「카드를 만들지 않는다」로 바꿨다.
- 한계: 화면은 보지 못했다. 필성이 말한 「국가 설명창」이 이 진영 카드인지는 코드로 추정했다. 다른 카드가 남아 있으면 어느 면 위인지 알려 주면 같은 자리에서 끈다.

## 속보 양피지는 왼쪽 정렬 편집형, 훈련 브리프는 사실표와 사진 (2026-12-27, 필성 지시)

실서버 훈련 브리프(「육상 훈련 · Japan protests…」)가 얇은 제목에 전 줄 가운데 정렬이고 「구분: … · 참여국: …」 한 줄이 뭉쳐 읽기 어려웠다. 신속속보 양피지가 다 같은 틀이라 공용 `ParchmentLetter`의 `newsFlashFont` 변형(`.parchment-letter--news-flash`, `globals.css`)을 고쳤다.
- **공용 변형**: 제목·본문·구분선·버튼 줄을 왼쪽 정렬로(버튼은 오른쪽), 모서리 장식과 격자무늬는 걷고, 제목 위에 구분 딱지(kicker)와 굵은 고딕 제목, 단색 짧은 막대 구분선을 둔다. 구분선 가운데 「?」가 찍히던 것은 깨진 장식 글자(`content: "?"`)라 모든 양피지에서 비웠다. 역사·환영 편지는 이 변형을 쓰지 않아 배치는 그대로다.
- **같은 변형으로 옮긴 곳**: 훈련 브리프, 공습경보 브리프(`AirRaidBriefingParchment`), 거시 일정 브리프(`MacroBriefingParchment`)에 `newsFlashFont`·`blackInk`를 달았다. 앞의 속보 사건·지도 카드·해협 스트레스는 이미 쓰고 있었다.
- **훈련 브리프 구조**(`ExerciseBriefingParchment.tsx`): 딱지(구분) · 제목 · 사진 · 본문 첫 단락(공개 요약, 없으면 「공시나 공개 요약이 없습니다.」) · 사실표(확실도·참여국·위치·기간·출처) · 작은 주의 문구 · 원문 열기. `buildExerciseBriefingContent`의 `paragraphs`·`title`은 예전 그대로 두고 `kicker`·`headline`·`lede`·`facts`·`notes`·`photo`를 더했다.
- **사진**: 출처 기사 페이지의 대표 이미지(og:image)를 서버가 찾아 훈련 출처의 `imageUrl`에 붙인다(`exercisePhoto.ts`, `/api/military-exercises`가 파생 훈련 앞 8건만, 건당 2초, `fetchArticleOgImage`가 robots.txt를 지키고 인스턴스 안에서 6시간 기억). 사용자가 준 주소는 받지 않고 훈련 목록이 이미 든 출처 주소만 써서 서버 쪽 요청 위조 길을 열지 않는다. 구글 뉴스 중계 주소는 구글 로고가 나와서 건너뛴다. 사진이 없거나 `http(s)`가 아니면 사진 칸 자체를 그리지 않고, 있으면 「사진: ○○ 기사의 대표 이미지입니다. 이 훈련의 현장 사진이 아닐 수 있습니다.」를 붙인다. 기사 사진을 우리 서버에 저장하지는 않는다(주소만 갖고 브라우저가 출처에서 바로 받는다).
- **테스트**: `ExerciseBriefingParchment.test.ts`(구조·사진 문구·요약 없음), `exercisePhoto.test.ts`.
- **한계**: 사진이 붙는 훈련은 뉴스에서 파생된 앞 8건뿐이고 손으로 정리한 훈련(`exerciseBriefs.ts`)과 D1 훈련에는 붙지 않는다. 기사 대표 이미지는 훈련과 무관한 일반 사진일 수 있어 문구로 밝혔다. 한국어 화면에서도 기사 원제는 영어 그대로 나온다(번역하지 않음). 실제 브라우저가 아니라 정적 렌더를 크롬으로 찍어 봤고(모의 이미지, Wanted Sans 글꼴은 로드 안 됨), 실서버 사진 적중률은 재지 못했다.

## 항모 마커는 GPS 교란 레이어와 상관없이 보인다 (2026-12-28, 필성 지시)

「항모랑 주요함선 전술창에서 보여야함. 왜 안보임」. `useLiveOverlayMarkers`가 GPS 교란 레이어(`showGpsInterference`)가 켜져 있으면 미국·타국 항모 목록을 통째로 비웠다(옛 「GPSJam 솔로」 규칙). GPS 교란은 첫 화면과 관측창 기본 ON이고 전술창 프리셋은 이 키를 끄지 않아, `showUsCarriers`가 켜져 있어도 항모가 늘 안 보였다. 이제 항모는 `showUsCarriers`와 경제 보기 여부만 따른다. 테스트는 `useLiveOverlayMarkers.carriers.test.ts`(소스 문자열 검사).
- **함선(AIS)은 이 규칙과 무관하다**: 군함·상선 AIS는 원래 GPS 값으로 가리지 않는다. 다만 Ultra-Lite(레이어 상한 16)에서 전술 프리셋을 누르면 상한 때문에 `showAis`·`showNuclearSubWatch`·`showMajorMilitaryOob`가 꺼진다(2026-12-28 프리셋 적용 계산으로 확인). 일반 모드(상한 30)에서는 모두 켜진다.
- **한계**: 화면은 보지 못했다(브라우저·WebGL 없음). 항모 위치 자료(`usCarriers`·`foreignCarriers`)가 비어 있거나 화면 밖이면 여전히 안 보인다.

## 우측 창은 속보 100건 · 시그널 100건을 따로 센다 (2026-12-28, 필성 지시)

「전술모드 우측 속보창은 속보를 배치시켰으면 해. 시그널이 더 많은 것 같아. 지역명 기재해주고. 속보 100건 시그널 100건」. 우측 창(`LiveFlashDesk`) 목록에는 뉴스 피드 속보(RSS·NewFeeds)와 현장 신호(라이브유에이 전선·타격, UKMTO 선박, 훈련·정세)가 한 줄로 섞여 최신 100건에서 잘렸다. 현장 신호가 더 많아 속보가 밀렸다. 12/26의 「우측은 속보 목록 하나」 구조를 이렇게 바꾼다.
- **갈래 탭**: 목록 맨 위에 `속보 | 시그널` 탭(`data-desk-kind-tabs`)이 서고 탭마다 건수가 적힌다. 판별은 `src/lib/liveDesk/deskKind.ts`의 `deskFeedKind`(기존 `deskCategory`가 `flash`면 속보, 나머지는 시그널)이다. 갈래마다 최신 100건(`DESK_MAX_ROWS`)까지 따로 펼치고, 넘으면 「최신 100건까지 표시 · 전체 N건」이 붙는다. 처음 열리는 갈래는 속보이고 `initialFeedKind`로 바꾼다.
- **텔레그램은 속보 쪽이다 (2026-12-28, 필성 「속보가 RSS나 텔레그램에 뜬 보도」)**: 출처가 `liveua`여도 `origin`이 `telegram`인 글(Liveuamap 한도가 차서 들어온 채널 보도)은 속보 갈래다. mapa.ua·Liveuamap이 직접 준 글은 시그널로 둔다.
- **카테고리 칩**: 거시·국채·에너지·해운·통상·제재·안보·전보 칩과 그 건수는 속보 갈래만 센다. 시그널 탭에서는 칩 줄을 숨긴다(시그널에는 이 분류를 쓰지 않는다). 번역 범위도 지금 탭의 앞 목록(`listItems`)을 따른다. 예전에는 갈래와 상관없는 `sorted` 앞쪽을 번역했다.
- **지역명**: 카드 메타 줄에 지역 칩(`data-flash-region`)을 단다. `deskRegionLabel`이 전장 이름(`THEATER_LABELS`: 중동·러·우·중·대·한반도…)을 먼저 적고, 출처가 직접 준 지명이 있으면 `러·우 · 하르키우`처럼 뒤에 붙인다. RSS 속보의 `place`는 전장 id뿐이라 전장 이름만 쓴다. 라이브유에이는 `liveua.theater`와 `placeLabel`, UKMTO는 지명 문장이다. 전장도 지명도 모르면 칩을 달지 않는다(지역을 지어내지 않는다). 지명이 지역 id 그대로(`yemen`)이면 붙이지 않는다.
- **새 속보 비행(2026-12-28)**: 상단 중앙에서 속보 창으로 날아가는 「새 속보」 칩은 속보 갈래(RSS·NewFeeds)가 새로 올라올 때만 날린다(`GlobeDashboard`가 `deskFeedKind`로 거른다). 칩의 도착 지점은 창 머리말이라 탭과 상관없이 같다. 시그널이 새로 오면 칩 대신 시그널 탭(보고 있지 않을 때) 옆에 빨간 점(`data-desk-kind-fresh`, 30분 안 소식 수)을 단다.
- **새 카드 2단계 도착 모션 (2026-12-28, 필성 「우측에 신규 속보 뜨면 깜빡임후 적재 모션」)**: `src/lib/liveDesk/deskArrival.ts`의 `createDeskArrivalTracker`가 갈래별 기준 집합을 따로 들고 새 id를 판정한다. 첫 마운트(불러오는 중 빈 목록 뒤 첫 목록 포함)와 탭 전환 순간에는 기준선만 세우고 모션을 붙이지 않는다. 탭 전환 때는 이전 갈래의 모션을 `queue.clear()`로 거두고, 안 보는 동안 들어온 항목도 기준선에만 넣는다. 카테고리 칩으로 가려진 항목도 기준선에만 넣어 나중에 칩을 바꿨을 때 뒤늦게 깜빡이지 않는다. 새 id는 최신순 `DESK_ARRIVAL_MAX`(6)건까지만 55ms 차례로 모션이 붙고 나머지는 조용히 지나간다. 카드 래퍼에 `.desk-card-arrival`(globals.css `desk-card-arrival` 850ms, `animation-iteration-count: 1`)을 붙이고 `--desk-arrival-ink/glow/tint`로 색을 넘긴다. 1단계 깜빡임 0~0.55초(강조 테두리·안쪽 빛 펄스 2회), 2단계 적재 0.55~0.85초(`translate3d(0,-8px,0)` → `0`). 색은 속보 고긴급(확인 타격 `deskCategory === "strike"`·동맹 조항 발동 `greyzone.phase === "triggered"`) 크림슨 `#ef4444`, 일반 속보 오렌지 `#ff6a2b`·앰버 글로우 `#f59e0b`, 시그널 시안 `#38d6ff`다(`deskArrivalTone`). 모션 길이 + 지연이 지나면 `createDeskArrivalQueue` 타이머가 클래스를 뗀다. `prefers-reduced-motion: reduce`에서는 `animation: none`으로 끄고 같은 색 1px 테두리·배경 틴트만 남긴다. 초기 로드의 `flash-card-arrive` 낙하 페이드와 30분 NEW 표시는 그대로다. 옛 4초 불꽃 `flash-card-hot`·`flash-card-pop`은 없앴다.
- **테스트**: `src/lib/liveDesk/deskArrival.test.ts`(초기 로드 미발동·첫 목록 지연 기준선·새 id만 모션·상한·스태거·가려진 카드·탭 전환 미재발동·타이머 종료 뒤 해제·색·CSS 계약), `cardBlink.test.ts`, `deskKind.test.ts`(갈래·지역명), `liveFlashDeskCategorySplit.test.ts`(칩 건수가 속보만 센다, 시그널 탭, 지역 칩), `liveFlashDeskTabs.test.ts`, `liveFlashDeskProgressive.test.ts`.
- **한계**: 화면은 보지 못했다(이 환경에 브라우저·WebGL이 없다). 탭 높이 때문에 목록 자리가 한 줄(약 40px) 줄어든다. 「속보」와 「시그널」의 구분은 출처 종류 기준이라, 라이브유에이가 올린 뉴스성 글도 시그널에 들어간다. 시그널에는 판정 막대·판정 칩이 그대로 붙지만 센서 근거 판정이 아닌 건 독립 매체 수가 없어 `단독 보도`·`자료 없음`이 많이 나온다. 상단 판정 집계(확인·유력·단독·자료 없음)는 두 갈래를 합쳐서 센다. 모바일(`MobileLiveFeed`)은 손대지 않았다.

## 속보 탭은 최신 속보 100건으로 채우고, 칩은 속보마다 한 번씩 난다 (2027-01-02, 필성 지시)

필성 「신규 속보 뜨면 속보창으로 슝 날아가는거 속보 올 때마다로 바꾸자」 「속보수신함엔 신규속보 위주로 쫙 채워줘 속보칸에 100개」.
- **왜 100개가 안 찼나**: 속보 탭의 RSS 공급이 `hero`와 `flashHeroes`(전장마다 하나씩, 열 몇 건)뿐이었다. 게다가 목록 전체를 100건에서 자르던 합치기(`INCIDENT_STACK_MAX * 2`)가 자주 들어오는 시그널에 자리를 먼저 내줬다.
- **공급(`src/lib/liveDesk/flashDeskFeed.ts`의 `buildFlashDeskItems`)**: 기존 hero·flashHeroes에 편집 데스크를 통과한 `verified`(확인 매체, 최대 240건) 가운데 최근 24시간(`FLASH_DESK_MAX_AGE_MS`) 글을 더한다. 국영·당사자 매체(`stateMedia`)는 넣지 않는다. 경제·시장 피드 기사는 급보 판정(`shouldKeepRssFlashInInbox`)을 통과한 것만 받는다. 좌표는 `resolveNewsCoords`로 붙고, 못 찾으면 핀 없이 카드만 선다.
- **카드 가드**: 수신함 카드 가드(`isDeskInboxEligibleStackItem`)는 지정학·안보 RSS를 하드 카탈리스트만 통과시킨다(2026-12-21 결정). 채움용 글에는 `StackItem.deskFill`을 달아 이 기준을 건너뛰게 했다. 경제·시장 RSS에는 달지 않고, 기존 hero·flashHeroes 경로와 하드 카탈리스트 판별은 그대로다.
- **갈래별 상한(`capDeskItemsByKind`, `deskKind.ts`)**: 합친 목록을 갈래(속보·시그널)마다 최신 `DESK_MAX_ROWS`(100)건으로 자른다. 예전처럼 전체를 100건에서 자르지 않는다. 그래서 창 머리의 건수도 갈래마다 100이 상한이고 「최신 100건까지 표시 · 전체 N건」의 N은 이제 100을 넘지 않는다.
- **비행(`flashArrivalFlight.ts`)**: 쿨다운(`FLASH_ARRIVAL_COOLDOWN_MS`)을 없앴다. 새 속보 건마다 칩 하나를 날리고, 한꺼번에 들어오면 최신순으로 `FLASH_ARRIVAL_STAGGER_MS`(180ms) 간격을 두고 `FLASH_ARRIVAL_MAX_PER_BATCH`(6)건까지만 날린다(`emitFlashArrivalEvents`). 속보 갈래(RSS·NewFeeds·텔레그램)만 날리고 시그널은 탭의 점으로만 알리는 규칙, 모바일·모션 줄이기·숨은 탭 생략은 그대로다.
- **RSS 하루 4,800건**: 수집량은 이미 하루 4,800건 안팎이다(위 「번역은 한 번만」). 화면이 받는 사본은 확인 매체 240건이고 속보 탭은 그중 최신 100건만 그린다. 사본 크기와 번역 글자 상한 때문에 4,800건을 그대로 화면에 싣지는 않는다.
- **테스트**: `flashDeskFeed.test.ts`(120건 공급·24시간 창·중복·좌표·경제 시황 거름), `deskKind.test.ts`(갈래별 상한), `flashArrivalFlight.test.ts`(쿨다운 없음·시차·상한).
- **한계**: 화면은 보지 못했다(이 환경에 브라우저가 없고 PR 브랜치에는 미리보기가 없다). 하드 카탈리스트 기준을 건너뛰므로 속보 탭에 일반 보도가 섞여 든다. 24시간 창·100건·180ms·6건은 시작값이다. 카드 100장이 한 번에 쌓일 때 렌더 부담은 재지 못했다(첫 8장 뒤 12장씩 이어 그리는 기존 방식 그대로). 속보가 많이 쏟아지는 시간에는 칩이 6개까지 잇달아 난다.

## 읽은 속보는 아래로 떨어져 하단 서랍 「속보」 탭에 쌓인다 (2027-01-02, 필성 지시)

필성 「우측은 우측대로 날아가고 그냥 몰입해서 보는 창인 적재는 거기 쌓이는걸로. 우측에서 읽은것들은 하단 아래로 내려가는 모셔닝까지」. 새 속보는 지금처럼 칩이 날아가 우측 속보창에 쌓이고, 우측에서 연 카드는 하단 서랍으로 내려간다.
- **우측(`LiveFlashDesk`)**: 카드를 누르면 읽음 표시와 함께 선반 저장소에 쌓고(`pushFlashShelf`), 카드가 0.32초 동안 아래로 떨어진 뒤(`desk-card-fall`, `transform`·`opacity`만, `DESK_FALL_MS`) 목록에서 빠진다. 이미 읽은 카드는 새로고침 뒤에도 목록에 안 나온다(읽음 목록 `vg_flash_read_v1`이 기준이다). 모션 줄이기에서는 떨어지는 모션 없이 바로 빠진다. 읽지 않은 속보가 하나도 없으면 「읽은 속보는 하단 서랍의 「속보」 탭에 있습니다」를 적는다. 안 읽음 수·j/k 이동은 그대로다.
- **선반(`src/lib/flashReadShelf.ts`)**: localStorage `vg_flash_shelf_v1`, 최근에 읽은 순 200건까지. 줄마다 제목·출처·시각·원문 주소(http·https만)·읽은 시각을 싣고 서버로 보내지 않는다. 카드 원본(`StackItem`)은 이 탭이 열려 있는 동안만 메모리에 둔다. 그래서 사건 파일 단추는 같은 탭에서만 뜨고, 새로고침 뒤에는 원문 링크만 남는다.
- **하단 서랍(`BottomIntelStack`)**: 상위 탭 맨 앞에 「속보」(`flash`)가 생겼다. 안은 기존 「속보 피드」 줄(`BreakingFeedRow`)을 그대로 쓰고, 새로 내려온 줄은 1.6초 동안 강조한다. 기본으로 열리는 탭은 그대로 「트레이딩」이다. 접힌 손잡이에는 「읽은 속보 N」이 붙고, 카드가 내려와 닿으면 윗선이 한 번 반짝인다(`flash-shelf-land`, 모션 줄이기에서는 끔). 이 탭과 손잡이에는 번역·AI·네트워크 호출이 없다.
- **테스트**: `flashReadShelf.test.ts`, `flashReadToShelf.test.ts`(연결·모션 CSS·호출 없음), `LiveFlashDesk.readKeys.test.ts`.
- **한계**: 화면을 보지 못했다(샌드박스에 브라우저가 없고 PR 브랜치에는 미리보기가 없다). 0.32초·36px 낙하와 0.7초 반짝임은 시작값이다. 서랍이 닫혀 있으면 카드가 떨어지는 끝이 손잡이 위치와 정확히 맞지는 않는다(카드는 제자리에서 아래로 사라질 뿐 손잡이까지 날아가지 않는다). 선반을 비우는 단추는 아직 없다(준비 중). 우측에서 읽은 카드가 선반으로만 가고 우측에 남지 않으므로, 다시 보려면 서랍을 열어야 한다.

## 속보 탭은 들어온 순서대로, 노트 창에는 심층 영상을 붙인다 (2027-01-02, 필성 지시)

필성 「속보수신함의 속보는 쉴새없이 들어오는 대로 '보도' 위주로 쌓이도록」 「속보 카드 누르면 영상도 같이 보여야 함」 「영상은 제목이 딱 안 맞아도 돼. 그 기사를 뒷받침하는 심층 영상 역할」.
- **한 줄기 최신순(`LiveFlashDesk`)**: 속보 갈래는 분류(거시·에너지…)와 판정 순으로 갈라 세우지 않고 들어온 시각 최신순 한 줄기로 쌓는다(`key: "stream"`, 머리글 없음). 예측시장 연동 묶음만 예전처럼 맨 위에 두고, 카테고리 칩은 그대로 걸러 보기용이다. 시그널 갈래는 분류 묶음 그대로다.
- **심층 영상(`pickSupportingVideos`, `flashVideoMatch.ts`)**: 노트 창(`FlashNoteReportModal`)에서 제목이 같은 사건으로 읽히는 영상을 먼저 두고, 모자라면 제목 낱말이 겹치는 영상(겹침 많은 순·최신순), 그래도 모자라면 72시간 안 최신 방송 영상으로 채워 최대 3개를 붙인다. 제목이 맞은 영상이 하나도 없으면 「심층 영상 · 최근 방송사 영상 중 고른 참고용이며 이 기사를 직접 다룬 영상은 아닐 수 있습니다」를 적는다. 영상 풀은 기존 `/api/video-news`(방송 5곳)이고 새 수집·번역·LLM 호출은 0건이다. 속보 카드 안의 영상 칩과 사건 파일은 예전 엄격한 규칙(`pickVideosForFlash`) 그대로다.
- **테스트**: `flashDeskStream.test.ts`, `flashVideoMatch.test.ts`(심층 영상 채우기), `flashNoteVideo.test.ts`.
- **한계**: 화면은 보지 못했다. 채운 영상은 주제가 맞는다는 보장이 없다(문구로 밝혔다). 영상 풀이 방송 5곳 지정학 판이라 경제·한국 기사에는 더 어긋날 수 있다. 72시간·3개는 시작값이다. 속보 갈래가 판정순이 아니라 시간순이 되어 「확인」 카드가 위로 올라오지 않는다(판정 칩은 카드에 그대로 있다).

## 지구본 동적 연출 — 속보가 오면 지구가 반응한다 (2027-01-02, 필성 지시)

필성 「왜이리 지구본이 동적인 느낌이 안들지」 → 「싹다 넣는 PR, 재랜더링 과부하 차단」. 지구본이 상태를 보여 주는 판이지 일이 터지는 걸 보는 판이 아니었다. 연출 28개 중 아래 열여덟 개를 한 엔진으로 넣었다. 나머지는 「준비 중」이다.
- **리렌더 차단(이 PR의 제1 규칙)**: 대시보드는 새 카드가 들어올 때 `emitGlobeFxArrivals`(`src/lib/globeFx/arrivals.ts`)로 쓰기만 하고 상태를 만들지 않는다. 사건은 컴포넌트 밖 저장소(`globeFx/bus.ts`)에 있고, 지도 안 `GlobeFxLayer`(state·`<Source>`·`<Layer>` 없음, props는 불리언 둘)가 구독해 지도 소스 `globe-fx-src`에 `setData` 한 곳으로만 그린다. 그릴 게 없으면 루프가 스스로 멈춘다(`fxNextGapMs`: 한 번짜리 33ms rAF, 맥동·공전 100ms, 고리만 남으면 2초, 없으면 중단). 숨은 탭에서는 그리지 않는다. 계산은 전부 `globeFx/model.ts`의 순수 함수다.
- **넣은 것(번호는 제안 목록 기준)**: 1 충격파 링(경보급 3겹·중간 2겹·낮음 1겹, 지도 위 낮밤 상관없음) · 17 불꽃 입자 6개 · 13·15 도착 순간 흰 점 튐 · 5 몰림 맥동(400km 안 3건 이상, 10분 창, 최대 3곳) · 16 신선도 고리(5분 붉음→15분 주황→30분 앰버, 30분 뒤 사라짐) · 24 독립 매체 수 공전점(확인 3·유력 2, 10분) · 20 경보급(심각도 3)일 때 화면 가장자리 붉은 숨(WAAPI, 지도 컨테이너 안 DOM 하나) · 2 유휴 자전(10초 가만히 두고 전역 줌 3.4 아래일 때만, 2.4°/s, 경도만 옮겨 `setBearing` 상태를 건드리지 않는다, 66ms 간격) · 3 유휴 72시간 자동 재생(45초 유휴 + 자료 있음, 사용자가 만지면 자동 재생만 멈춘다) · 6·28 카운터 `GlobeFxHud`(「최근 10분 N건 · 확인으로 오름 M」, 숫자는 롤링 CSS, 받은 건이 0이면 안 그림, 지도 모드에서만) · 23 수신함 새 카드 스프링(`desk-card-arrival` 78% 구간에 3px 눌림) · 25 재생 날짜 큰 글씨(`ViinaReplayHud`). 12(판정 승급 도장)는 이미 `VerdictUpgradeRings`가 한다. 같은 날 더한 것: 4 자동 카메라(경보급 속보가 오면 3.2줌으로 1.8초 다가가 6초 머문 뒤 돌아온다. **기본 꺼짐**, 카운터 옆 「자동 카메라」 단추로 사용자가 켠다, `autoCamera.ts`, 3초 이상 가만히 있고 창이 없을 때만, 그 사이 만지면 돌아가지 않는다) · 18 위치 소리(경보급만, 0.14초·음량 0.05, 경도에 따라 좌우 패닝, `playFxPanPing`, 음소거·모바일 무음·첫 진입 유예는 다른 경보음과 같은 문) · 19 마우스 반응(`hoverPointerStore` 구독, 500km 안 가장 가까운 30분 안 사건에 흰 고리 한 겹, 가장 가까운 사건이 바뀔 때만 다시 그림) · 22 속보 창 판정 숫자가 바뀔 때 굴러간다(`data-flash-verdict-count`).
- **말하는 범위**: 도착 시각은 속보가 발행된 시각이 아니라 이 화면이 받은 시각이다. 카운터는 이 화면을 연 뒤의 건수이고 오늘 전체가 아니다. 「확인으로 오름」은 이 화면이 본 승급만 센다. 경로·출발지·원인을 지어내지 않고, 판정(확인·유력)은 연출이 바꾸지 않는다. 공전점 수는 판정 칩과 같은 기준(독립 매체)이지 새 판정이 아니다.
- **약한 기기·모션**: `lite`(초경량 또는 `!deviceFitsExtras()`)는 충격파 링 한 겹만 남기고 입자·공전·맥동·자전·자동 재생·가장자리 번쩍임을 모두 뺀다. `prefers-reduced-motion`은 링 한 겹만 남기고 나머지와 자전을 끈다. 자전·자동 재생은 모달·핀 카드·사건 파일·랜딩·트레이더 월이 떠 있거나 지도가 움직이는 중이면 멈춘다.
- **넣지 않은 것(준비 중)**: 7 발사지→착탄지 호(출발지 좌표가 실제로 잡히는 사건 자료가 없다), 8 시세 칩이 사건 점에서 튀어나옴(칩 비행의 출발점을 지도 좌표로 옮기는 화면 확인이 필요), 9 지진·열점 물결(소스별 새 건 기준선 배선이 필요), 10 항공기·선박 꼬리(급유기 말고는 항적 이력을 저장하지 않는다), 11 전선 점선 흐름 확대(전선 경계 레이어를 화면으로 못 봐서 보류), 14 낮밤 경계 부드러운 이동(1분 계단이 눈에 안 띄는 크기라 효과가 작다), 21 하이라이트 자동 투어(지난 24시간 승급 기록을 저장하지 않는다, 세션 기록뿐), 26 예측시장 급변 게이지(급변 알림에 좌표가 없다), 27 해협 통항 입자 흐름(해협별 흐름 방향 자료가 없다).
- **쉴새없는 느낌(2027-01-02, 필성 「실시간 느낌 낭낭하게」)**: 사건이 없어도 화면이 흐르게 했다. 속보 카드의 시간이 「12초 전」처럼 초 단위로 흐르고(`LiveAgo`, 5초 미만 「방금」, 1분 뒤 분 단위), 카운터 표시줄에 숨 쉬는 LIVE 점(`cv-live-dot`, 1.6초)과 「마지막 수신 N초 전」이 붙는다. 시계는 컴포넌트 밖 하나(`liveAgo.ts`, 1초, 숨은 탭 멈춤)이고 각 표시는 글자가 바뀔 때만 다시 그려서 카드 100장이 초마다 다시 그려지지는 않는다. 카운터는 여전히 받은 건이 0이면 안 그린다(수신 대기를 LIVE로 꾸미지 않는다).
- **테스트**: `globeFx/model.test.ts`(링·입자·신선도·몰림·공전·프레임 조립·갱신 간격·자전·자동 재생 조건·마우스 반응·패닝), `autoCamera.test.ts`, `bus.test.ts`, `arrivals.test.ts`, `components/globe/GlobeFx.test.ts`(리렌더 차단 소스 검사·배선·표시줄).
- **한계**: 화면을 보지 못했다(샌드박스에 WebGL·브라우저가 없고 PR 브랜치에는 미리보기가 없다). 시간·반경·거리·세기·색은 모두 시작값이다. 자전은 지도 `move` 이벤트를 20Hz로 일으켜 지도 쪽 이동 처리(`handleMove`)가 그만큼 돈다. 그 처리는 state를 바꾸지 않지만(쿼터 5°로 묶은 bearing만 예외, 자전은 bearing을 안 바꾼다) 실제 프레임 비용은 재지 못했다. 안 좋으면 `SPIN_TICK_MS`나 자전 속도부터 줄인다. 지도 스타일이 통째로 바뀌면(바탕 전환) 다음 사건이 올 때까지 연출 레이어가 없다. 링은 MapLibre 원 레이어라 지구본 뒤편은 MapLibre가 가린다.

## RapidAPI ADS-B 는 전 세계 군용기만 (2027-01-02, 필성 지시)

필성 「ADBS rapidapi는 only 전세계 군용기만 가져오는걸로 하자」 「군용기 조회를 더 꽉 채우자」. RapidAPI ADS-B Exchange 키는 `/v2/mil/` 에만 보낸다.
- 화면 지역·민항 조회는 adsb.lol(ODbL)로 간다. 크론 워커의 호르무즈·홍해 보강 수집(`adsbxDensify.ts`·`adsbxRapid.ts`)은 지웠다.
- 크론 워커는 5분마다 `/v2/mil/` 한 번을 받아 D1에 넣는다(`adsbMilRapid.ts`). 월 호출은 `adsbx_rapid_state`의 `calls:YYYY-MM`으로 세고 9,000회(`ADSBX_RAPID_MONTHLY_CAP`)에서 멈춘다. 10분 크론의 adsb.lol 군용기 수집은 그대로다.
- 군용기는 있는 대로 싣는다(「개수 상관없이 있는대로」). 수집(10도 격자당 40대)·D1 조회(8도 격자당 24대)·API·화면(800대)의 상한을 풀었고, 폭주 응답만 10,000에서 끊는다. 민항은 그대로 솎는다.
- 게이트웨이(직접 발급) 키를 쓰면 지역 조회는 예전처럼 ADSBexchange 로 간다.
- 한계: 월 1만 회는 코드 주석에 적힌 요금제 값이고 RapidAPI 콘솔에서 확인하지 못했다. 클라우드 회선에서 adsb.lol·OpenSky 가 막히면 호르무즈·홍해 민항이 줄 수 있다.
