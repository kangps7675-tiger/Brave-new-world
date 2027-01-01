# 상업 라이선스 — 유료화 체크리스트

> 정본: `src/data/sourceCatalog.ts` 의 `commercialUse` · `dataLicense` 필드
> 게이트: `npm run verify:commercial` (빌드에서 자동 실행)
> 코드: `src/lib/licensing/commercialGate.ts` · `src/lib/licensing/odblDataPolicy.ts`
> 런타임 게이트(2026-12-29): `src/lib/commercial/gtaGate.ts` · `src/lib/commercial/audioLicenseGate.ts` · `src/lib/licensing/sipriPolicy.ts` · `src/lib/translateProviders.ts` · `src/lib/commercial/yahooFinanceNotice.ts`
> CI 가드: `scripts/check-ops-guards.mjs`(`npm run verify:ops-guards`)

---

## 데이터 라이선스 — 세 부류 (개정 2026-10-11)

| 대상 | 라이선스 |
|------|----------|
| **자체 제작 판단·기록물** (확전 신호, 사건 파일 근거·판정, 일별 이력, 큐레이션 레이어) | **`proprietary`** — 허락 없는 복제·재배포·대량 수집 금지 |
| **ODbL 원본에서 상속된 파생물** (OSM 기반 인프라, VIINA) | **`ODbL-1.0`** — 원 조건 상속. 렌더 전용으로만 제공 |
| **업스트림 원본** (ACLED·MarineTraffic·FIRMS·Liveuamap·언론 RSS 등) | 원 라이선스 유지. `dataLicense: "upstream"` 또는 `"CC-BY-4.0"` 등 **명시** |

> **ODbL은 기본값이 아니다.** ODbL은 복제와 상업적 재사용을 허용하는 공개 라이선스라서,
> 독점으로 지킬 자산에 쓰면 복제를 막을 법적 근거가 사라진다.
> 독점 선언과 ODbL 렌더 전용 해석의 법적 효력은 **변호사 확인 대기 중**이다.

`commercialUse`(유료 노출 가능 여부)와 `dataLicense`(데이터셋 라이선스)는 **별개**다.
업스트림을 ODbL이나 `proprietary`로 재표기하지 말 것.

정책 상수: `src/lib/licensing/odblDataPolicy.ts` · 출처 패널에 자체 제작물·ODbL 상속분 고지.

---

## 먼저 짚을 오해

> ❌ "데이터를 팔지 않고 화면만 보여주니 상업적 이용이 아니다"

**틀렸다.** Creative Commons NonCommercial 정의는

> "not primarily intended for or directed towards commercial advantage
> **or monetary compensation**"

요금제는 그 자체로 monetary compensation 이다. **그려서 보여주기만 해도, 그 화면에 접근료를 받으면 상업적 이용이다.**

### 두 축을 혼동하지 말 것

| 축 | 질문 | 방어 장치 |
|----|------|----------|
| **재배포** | 원본 DB 를 넘기는가? | `viinaRenderGate` — 렌더 전용, export API 없음 |
| **상업성** | 그 화면으로 돈을 받는가? | `commercialGate` — 이 문서 |

**렌더 전용이어도 유료면 상업적 이용이다.** 두 게이트는 서로를 대체하지 않는다.

---

## 현재 상태 (2026-12-29 `verify:commercial` 기준)

| 구분 | 개수 | 유료 노출 |
|------|------|----------|
| `allowed` | 77 | ✅ 가능 |
| `license-required` | 20 | ❌ 계약 필요 |
| `prohibited` | 0 | ❌ 약관이 금지 |
| `unknown` | 16 | ❌ 확인 전까지 차단 |

**유료화를 켜면 30개 레이어가 빌드를 막는다.** (2026-12-29 이전 31건 = 레이어 30 + SIPRI 1.
SIPRI 1건은 아래 노란불 1의 런타임 가드로 내려갔다 — `verify:commercial:paid` 결과는
문제 30건, 전부 `sourceCatalog.ts` 의 `commercialUse` 가 `allowed` 가 아닌 레이어다.)

`unknown` 을 차단하는 건 의도적이다 — **"아직 안 알아봤다"와 "괜찮다"는 다르다.**

---

## 명시적으로 금지된 것 (3)

### `military-activity` · `air-traffic` — adsb.fi

> "adsb.fi open data is for **personal, non-commercial use only.**
> You may not license, sell, rent, or lease any part of the data or the service."

**해결책은 이미 있다:**
- `adsb.lol` 은 **ODbL** — 상업 이용 가능, 표기만 하면 된다
- `ADSBexchange` 상업 티어 — `.env` 에 `ADSBEXCHANGE_API_KEY` 이미 있음
- `airplanes.live` 는 독점 라이선스 — 확인 전까지 사용 금지

코드는 이미 배선돼 있다. `COMMERCIAL_TIER_ENABLED=true` 면
`adsb.fi` 와 `airplanes.live` 가 폴백에서 자동으로 빠진다
(`workers/cron-ingest/src/adsb.ts` · `src/lib/adsbClient.ts` · `src/lib/adsbWarmFetch.ts`).

> ⚠️ **요금제를 켜면 `COMMERCIAL_TIER_ENABLED` 도 반드시 켤 것.**
> 안 켜면 조용히 약관 위반이 계속된다.

### `hapi-conflict-casualties` — ACLED (제품에서 제거됨)

> "Commercial entities may not access or use the Content and/or Platforms
> **without first obtaining a corporate license** from ACLED."

추가 제약: ACLED 콘텐츠로 **대체재를 만들거나 수익화하는 것**을 명시적으로 금지하고,
AI/ML 학습 사용도 제한한다.

→ 제품에서 완전히 제거했다. 레이어·UI·API 라우트·`HAPI_APP_IDENTIFIER` 환경변수와
`sourceCatalog` 항목까지 모두 삭제했으며 `verify:commercial` 기준 `prohibited` 소스는 0개다.
상업 라이선스를 취득하기 전까지 다시 넣지 않는다. 문의: `acleddata.com/eula`

---

## 라이선스를 사면 열리는 것 (13)

협상 우선순위 판단용. 값어치 대비 비용이 좋은 순:

| 레이어 | 상대 | 비고 |
|--------|------|------|
| `gta-interventions` | Global Trade Alert | 데이터는 CC BY 4.0, **서비스 약관**이 비상업. 상업 조건 문의 |
| `ais` | MarineTraffic | 상업 라이선스 존재. 해운 버티컬이면 필수 |
| `world-stats` | Statistics of the World | 이미 유료 API — 상업 플랜 확인 |
| `news-economy-rss` | 각 매체 | 제목+링크는 통상 허용, 본문 재배포는 별도 |
| `telegram-osint` | 채널 운영자 | 카탈로그 MIT. **절반 스니펫 + t.me CTA** (전문 비표시) |
| `ukmto-incidents` | Royal Navy | OGL 은 상업 허용이나 **비공식 엔드포인트**를 쓰는 중 → 정식 피드 요청 |
| `reef-watch` | OpenSky Network | ReefWatch 는 MIT, OpenSky 가 비상업·연구용 |
| `neptun` · `tzeva-adom` | 비공식 피드 | 상업 시 제공자 문의 |

---

## Liveuamap (유료 API · 상업 허용) / DeepState 폴백

- **Liveuamap** (`liveuamap-frontline-events`, `liveuamap-control-polygons`) — About/ToS상 data·tiles·polygons를 **liveuamap.com 참조와 함께** 작업·소프트웨어 통합에 쓸 수 있음. 유료 API 플랜. `commercialUse: "allowed"`. 상세: `docs/third-party/liveuamap.md`
- **DeepStateMap.live** (우크라 점령 좌표 폴백) — API는 상업 사전 승인제. LiveUA 면이 없을 때만 (`deepstate-ukraine-occupied`, `license-required`). **`/api/deepstate/sync`는 LiveUA 우크라 통제면이 있으면 DeepState live fetch를 skip.** LiveUA 안정 시 `DEEPSTATE_SYNC_URL`을 비워 warm 자체를 끌 수 있음. 상세: `docs/third-party/deepstatemap.md`

## 확인만 하면 되는 것 (6) — 가장 싸게 늘릴 수 있다

`intel-hotspots` · `nuclear-sites` · `missile-silos` ·
`strategic-missile-bases` · `missile-launch-tests` · `reference-monitor`

원저작자 재배포 조건만 확인하면 `allowed` 로 올릴 수 있다.
**메일 한 통 값이다.**

---

## 유료화해도 되는 자산 (42)

핵심만:

**지경학 뼈대** — GEM 파이프라인·LNG(CC BY 4.0) · 크리티컬 노드(MIT) ·
경제 중심지(Wikidata CC0 + OSM ODbL) · 초크포인트(자체) · 무역로

**지정학 뼈대** — VIINA 전선(ODbL, 렌더 전용 유지) · 군사기지(OSM) ·
GDELT 계열 전부 · 분쟁구역 · 제재·무기금수

**자체 저작물 — 여기가 진짜 상품이다**
- `escalation-signals` — 확전 판정
- `resource-deposits` · `tunnels` — 자체 큐레이션
- 초크포인트 브리프 · 마찰 에피소드 · 허브 브리프 · GTI 지수
- EvidenceTier 프레임

> **유료화의 정당한 근거는 "남의 데이터 접근권"이 아니라 "우리 판단"이다.**
> 지도는 판단의 근거를 보여주는 화면이지 상품이 아니다.

---

## 새 레이어를 추가할 때

1. `sourceCatalog.ts` 에 `commercialUse` 를 **반드시** 지정
   — 모르면 `"unknown"`. 그러면 유료 노출만 막히고 무료는 정상 동작한다
2. **`dataLicense` 지정**
   — 직접 만든 판단·기록물이면 `"proprietary"`
   — ODbL 원본(OSM·VIINA 등)에서 상속된 파생물이면 `"ODbL-1.0"`
   — 외부 원본이면 `"upstream"` / `"CC-BY-4.0"` 등 실제 값 (**권리 없는 것을 proprietary로 적지 말 것**)
3. `allowed` 가 아니면 `commercialNote` 에 **약관 원문 인용**
   — 나중에 왜 막았는지 다시 조사하지 않도록
4. UI 토글이면 `PREF_TO_LAYER_ID` 에 매핑
5. `npm run verify:commercial` 통과 확인
6. 유료 상품 패키지는 `commercialSafeLayerIds()` 에서만 고를 것

---

## 비상업 소스 3종 — 유료 티어 차단 현황 (2026-12-29 코드 기준)

| 소스 | 환경변수 | 쓰는 곳 | 유료 티어 런타임 차단 | 빌드 게이트 | 남은 일 |
|---|---|---|---|---|---|
| Global Fishing Watch 다크 선단 | `GFW_API_TOKEN` | `src/lib/globalFishingWatch.ts` → `/api/dark-fleet` | **있음** — `/api/dark-fleet` 이 `currentProductTier() === "paid"` 이면 `license_required` 로 빈 값을 돌려준다 | `gfw-dark-fleet`(license-required) — `verify:commercial:paid` 실패 | GFW 상업 계약(apis@globalfishingwatch.org) 전에는 유료 티어를 켜지 않는다 |
| Open Waters AIS 익명 등급 | `OPENWATERS_AIS_API_KEY` | `workers/cron-ingest/src/openwatersAis.ts` | **있음(토큰 없을 때만)** — `COMMERCIAL_TIER_ENABLED=true` 이고 토큰이 없으면 익명 API를 부르지 않고 빈 결과와 오류 문구를 남긴다. 토큰이 있으면(유료·기여자 등급) 호출한다. 앱 쪽은 `layerPrefGate` 가 유료 티어에서 `showAis` 를 강제로 끈다(`ais` = license-required) | `ais`(license-required) — `verify:commercial:paid` 실패 | 상업 등급 토큰(Region $99/월·World $199/월 등)을 받기 전에는 유료 티어에서 AIS 꺼짐 |
| Global Trade Alert 무역조치 | `GTA_API_KEY` | `scripts/fetch-gta-interventions.js` → `/api/layers/gta-interventions`(정적 JSON) | **있음 (2026-12-29 신규)** — `src/lib/commercial/gtaGate.ts`. 상업 티어에서 `GTA_COMMERCIAL_LICENSE_OK=true` 가 없으면 ① 수집 스크립트가 GTA API 를 부르지 않고 건너뛰고 ② 라우트가 정적 파일을 읽지 않고 `reason: "license_required"` 빈 응답을 돌려주며 ③ `layerPrefGate.PREF_TO_LAYER_ID` 의 `showGtaInterventions → gta-interventions` 매핑이 유료 티어에서 토글을 강제로 끄고 ④ `opsChecks.gtaActive` 가 false 가 된다 | `gta-interventions`(license-required) — `verify:commercial:paid` 실패 | 상업 라이선스 문의(data@globaltradealert.org) 전에는 `GTA_COMMERCIAL_LICENSE_OK` 를 켜지 않는다. 빌드 게이트는 `sourceCatalog.ts` 의 `commercialUse` 를 바꾸지 않는 한 남는다 |

- 2026-12-26 `COMMERCIAL_TIER_ENABLED=true node scripts/verify-commercial-licensing.js` 결과: 문제 31건(SIPRI 스위치 1건 + 레이어 30건).
- 2026-12-29 같은 명령 결과: **문제 30건(레이어 30건만)**. SIPRI 1건은 런타임 가드로 내려갔다(info 로 표시). 레이어 30건은 전부 `sourceCatalog.ts` 의 `commercialUse` 판정이라 이 PR에서 건드리지 않았다 — `sourceCatalog.ts` 는 PR #1381(`fix/drop-deepstate-marinetraffic`)이 수정 중이라 겹침을 피했다. **PR #1381 머지 후** `sourceCatalog.ts` 기준으로 재확인 필요.
- `scripts/ci-build.js` 는 `LICENSE_GATE_SKIP=1` 이 아니면 이 게이트를 그대로 부른다. 유료 티어를 켜면 위 30건을 정리하기 전까지 빌드가 막힌다.
- GTA 는 이제 런타임 차단이 있다(수집·서빙·토글·계기판 4곳). 그래도 빌드 게이트를 우회하거나 유료·무료 티어를 한 배포에서 섞는 경우를 위해 빌드 게이트의 `gta-interventions` 항목은 그대로 둔다.
- 개별 소스의 런타임 가드가 사라지지 않게 `scripts/check-ops-guards.mjs`(`npm run verify:ops-guards`)가 GTA 게이트 배선을 검사한다.

## 노란불 4종 — 상업화 전 정리 현황 (2026-12-29)

상업 티어(`COMMERCIAL_TIER_ENABLED=true`, 클라이언트는 `NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED=true` 도 함께)에서
아래 4가지는 런타임 게이트로 차단하거나, 차단하지 않는 이유를 명시했다. 허가 스위치는 **서면 허가·교체 전에는 켜지 않는다**.

| 항목 | 무료 티어 | 상업 티어 + 허가 스위치 없음 | 허가 스위치 |
|---|---|---|---|
| 1. SIPRI 무기이전 (속보 「무기 이전 기록」 칸) | 켜짐 (`SIPRI_ARMS_EVIDENCE_ENABLED = true`) | **꺼짐** — `isSipriArmsEvidenceActive()` / `isSipriArmsLensActive()` 가 false. `/api/sipri/arms` 는 404 `{ error:"disabled", reason:"license_required" }`, 속보 카드·출처 패널 SIPRI 절 숨김 | `SIPRI_COMMERCIAL_LICENSE_OK=true` (클라이언트는 `NEXT_PUBLIC_SIPRI_COMMERCIAL_LICENSE_OK=true` 도) |
| 2. Freesound CC BY-NC 5개 | 재생됨 | **재생·노출 안 함** — `/api/sound-stream` 이 403 `license_required`, 클라이언트 `useSoundStream` 은 요청도 하지 않음(무음), Freesound 자유 검색 결과에서 BY-NC 제외, 출처 패널 목록에서 제외 | `FREESOUND_NC_COMMERCIAL_LICENSE_OK=true` (또는 음원 교체) |
| 3. Google Translate 비공식 `gtx` 폴백 | 공식 번역 키가 없을 때만 마지막 수단 | **호출 안 함** — `configuredProviders()` 가 `gtx` 를 넣지 않는다. 공식 키(DeepL·Google Cloud)가 없으면 번역하지 않고 원문을 둔다 | 없음 — 공식 API 전환 (DeepL·Google Cloud) |
| 4. Yahoo Finance 시세 (`yahoo-finance2` · `query1.finance.yahoo.com`) | 사용 | **끄지 않음 (의도된 예외)** — 시장 보드가 Yahoo 에 의존해, 지금 게이트로 끄면 보드가 비어 버린다. 대신 `market-quotes-yahoo` · `market-quotes-sp500` 이 `license-required` 라 `verify:commercial:paid` 가 빌드를 막는다 | 없음 — 상업 전환 시 교체 (아래) |

### 노란불 1 — SIPRI 런타임 가드

- 코드: `src/lib/licensing/sipriPolicy.ts` 의 `isSipriCommercialBlocked()` · `isSipriArmsEvidenceActive()` · `isSipriArmsLensActive()`.
- 컴포넌트는 원시 플래그(`SIPRI_ARMS_*_ENABLED`)를 직접 보지 않고 위 함수를 본다 — API 라우트(`src/app/api/sipri/arms/route.ts`), 속보 카드(`src/components/globe/SipriArmsRecord.tsx`), 출처 패널(`src/components/MethodologySourcesPanel.tsx`), 허브 네비(`src/data/hubNav.ts` · `hubBriefs.ts`), `GeopoliticsChrome.tsx` · `GlobeDashboard.tsx` · `AxisLinkChip.tsx`.
- `scripts/verify-commercial-licensing.js` 는 `COMMERCIAL_TIER_ENABLED=true` 일 때 이 런타임 가드가 `sipriPolicy.ts` 에 남아 있는지 검사한다. 가드가 사라지면 예전처럼 빌드를 막는다.
- 회귀 테스트: `src/lib/licensing/sipriPolicy.test.ts`.
- 무료 티어는 지금처럼 속보 카드에 기록이 뜬다. 상업 라이선스를 받으면 `SIPRI_COMMERCIAL_LICENSE_OK=true` 로 연다.

### 노란불 2 — Freesound CC BY-NC 5개

`src/lib/commercial/audioLicenseGate.ts` 의 `NON_COMMERCIAL_AUDIO_EVENTS` 가 정본 목록이다(`src/lib/audioAttribution.ts` 의 `FREESOUND_ATTRIBUTIONS` 중 `CC-BY-NC` 항목과 1:1, 테스트가 대조).

| eventId | Freesound | 저작자 | 라이선스 |
|---|---|---|---|
| `frontline-bombing` | #161806 | Timbre | CC BY-NC 4.0 |
| `firms-exercise` | #612277 | Robinhood76 | CC BY-NC 4.0 |
| `shipping-lane-sea` | #693576 | Philip_Goddard | CC BY-NC 4.0 |
| `oil-gas-plant` | #58823 | ERH | CC BY-NC 4.0 |
| `coal-mining` | #410422 | jb_stems | CC BY-NC 4.0 |

- 서버: `src/app/api/sound-stream/route.ts` 가 상업 티어 + `FREESOUND_NC_COMMERCIAL_LICENSE_OK` 없음일 때 이 5개 `eventId` 를 403 `license_required` 로 막는다. `src/lib/freesound.ts` 는 검색 결과에서 BY-NC 라이선스 음원을 거르고, `resolvePreviewForEvent` 에서도 한 번 더 막는다.
- 클라이언트: `src/hooks/useSoundStream.ts` 가 이 5개는 재생 요청 자체를 하지 않는다(무음). `src/components/MethodologySourcesPanel.tsx` 는 상업 티어에서 CC BY-NC 출처 항목을 목록에서 뺀다.
- 회귀 테스트: `src/lib/commercial/audioLicenseGate.test.ts`.
- 대체로 없애려면 CC0/CC BY 음원으로 교체하고 `NON_COMMERCIAL_AUDIO_EVENTS` · `FREESOUND_ATTRIBUTIONS` · `audioManifest.ts` 의 `note` 를 함께 고친다(테스트가 서로 어긋나면 실패).

### 노란불 3 — gtx 폴백

- 코드: `src/lib/translateProviders.ts` 의 `isTranslateCommercialTier()` · `freeFallbackEnabled()` · `configuredProviders()`.
- 상업 티어에서는 `TRANSLATE_FREE_FALLBACK=on` 이어도 `gtx` 를 공급자 목록에 넣지 않는다. 공식 키가 없거나 실패하면 번역하지 않고 원문을 둔다(`ANTHROPIC` 은 `paid: true` 경로에서만, 공식 키 뒤에).
- `src/lib/translateGuard.ts` 의 `#1375` 네거티브 캐시(`readSharedHeldForFlip` / `writeSharedHeldForFlip` · `heldForFlip`) 로직은 건드리지 않았다.
- 회귀 테스트: `src/lib/translateProviders.test.ts` 의 「상업 티어 — 비공식 gtx 폴백 차단」.

### 노란불 4 — Yahoo Finance (끄지 않음 · 교체 조건 명시)

**현재 상태** — 시세 보드·차트·매크로가 Yahoo Finance 에 의존한다. 상업 티어에서도 일부로 끄지 않는다.

| 모듈 | 부르는 곳 |
|---|---|
| `src/lib/stockTickersFetch.ts` | `yahoo-finance2` quote/chart → `/api/stock-tickers` |
| `src/lib/sp500Quotes.ts` | `yahoo-finance2` quote → `/api/sp500-heatmap` |
| `src/lib/stockHistory.ts` | `query1.finance.yahoo.com/v8/finance/chart` → `/api/stock-tickers/history` |
| `src/lib/macroDeskSignals.ts` | `^MOVE` · `HG=F` · `GC=F` 일봉 → `/api/macro-desk` |
| `src/lib/commodityPolymarketOverlay.ts` | 원자재 일봉 → 오버레이 |

- 약관: Yahoo 이용약관은 개인·비상업 이용만 허락한다(`sourceCatalog.ts` 의 `market-quotes-yahoo` · `market-quotes-sp500` = `license-required`).
- 상업 티어 런타임 차단은 **없다**(의도). `verify:commercial:paid` 가 이 두 레이어로 빌드를 막으므로 유료 출시 전 교체가 강제된다.
- **상업화 전환 시 교체 필요 사항**
  1. 매크로·금리·환율·유가: FRED(`FRED_API_KEY` 이미 사용 · 미 정부 퍼블릭 도메인, `src/lib/fred.ts`) 확대로 이관.
  2. 주가·지수·선물: Databento·CME(`market-quotes-databento-cme`, license-required) 또는 상업 시세 라이선스 계약.
  3. 라이선스 없이 Yahoo 를 유료 화면에 계속 쓰지 않는다.
- 코드 기준: `src/lib/commercial/yahooFinanceNotice.ts` 가 기준(레이어 ID · 교체 원천 · 경고 주석 마커)을 들고, 위 5개 모듈 머리말에 `COMMERCIAL-WARNING(yahoo-finance)` 주석이 붙어 있다. `src/lib/commercial/yahooFinanceNotice.test.ts` 가 카탈로그 상태 · 주석 마커 · 이 문서 절을 고정한다.

## 유료화 전 최종 점검

```bash
# 1) 유료 모드에서 게이트가 통과하는지
npm run verify:commercial:paid

# 2) 통과하면 환경변수 켜기
#    .env: COMMERCIAL_TIER_ENABLED=true
#    wrangler: COMMERCIAL_TIER_ENABLED = "true"

# 3) 데이터 무결성도 함께
npm run verify:data && npm test
```

**게이트 우회는 `LICENSE_GATE_SKIP=1`** 이지만, 이건 법적 리스크라
데이터 게이트(`DATA_GATE_SKIP`)와 **별도 플래그**로 분리해뒀다.
우회할 일이 있으면 사유를 커밋 메시지에 반드시 남길 것.

---

## 수익화가 커지면 재검토할 것

- **SIPRI** — 현재 shelve. fair use 는 **비상업 + 10% 미만** 둘 다 만족해야 한다.
  유료화하면 비상업 요건이 깨진다. 로열티 경로가 약관에 명시돼 있다. 상업 티어에서는 런타임 가드가 끈다(노란불 1).
- **Freesound** — 음원마다 라이선스가 다르다. CC BY-NC 음원 5개는 상업 티어에서 런타임으로 막았다(노란불 2). CC0 교체 또는 상업 라이선스 확보.
- **Yahoo Finance** — ToS(개인·비상업). 상업 티어에서 끄지 않았다 — `FRED_API_KEY` 가 이미 있으니 FRED(미 정부, 퍼블릭 도메인) 우선으로, 주가·지수는 Databento·CME 또는 상업 시세 라이선스로 교체(노란불 4).
- **Google Translate 비공식** — 상업 티어에서는 gtx 폴백을 부르지 않는다(노란불 3). 유료 API(DeepL·Google Cloud)로 전환.
- **무료 티어로 회피 불가** — CC 정의가 "directed towards commercial advantage" 라
  유료 전환을 유도하는 무료 티어도 상업 목적에 종속된 것으로 본다

---

> 이 문서는 약관·조문 확인에 기반한 정리이지 법률 자문이 아니다.
> 실제 유료화 전에 변호사 검토를 받을 것.
