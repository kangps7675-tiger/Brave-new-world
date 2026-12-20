# AIS 원천 교체 — aisstream.io → Open Waters AIS

aisstream.io 가 2026-12-31 UTC 에 문을 닫는다. 그날 이후에도 선박 레이어가 살아 있도록
AIS 수집을 Open Waters AIS(openwaters.io)로 옮겼다. MarineTraffic·Datalastic 경로는 그대로다.

## 무엇이 바뀌나

| | 이전 | 지금 |
|---|---|---|
| 원천 | aisstream.io WebSocket `wss://stream.aisstream.io/v0/stream` | Open Waters AIS REST `https://ais.openwaters.io/v1/vessels` |
| 받는 법 | 해역 배치마다 12초 접속해 라이브 메시지 수집 | 해역 배치마다 "지금 그 해역에 있는 배" 스냅숏 1회 |
| 정적 정보 | `ShipStaticData` 메시지를 따로 기다림 | 응답 feature 에 이름·선종·IMO·목적지·흘수·크기가 함께 옴 |
| 해역 범위 | 제한 없음(67개 상자, 29,045 제곱도) | 면적 상한에 맞춰 배치를 나눠 회차별로 회전 |
| 폴백 | 없음 | `AIS_PROVIDER=auto` 이면 Open Waters가 0척일 때 aisstream(종료 전까지) |

코드

- `workers/cron-ingest/src/aisAreas.ts` — 해역 상자와 면적 배치. 상자를 등급(`core`·`chokepoint`·`world`)으로 나누고, 면적 상한에 맞춰 띠로 자른 뒤 빈 자리에 채워 넣는다. `core`(호르무즈·바브엘만데브·대만해협)는 매 회차 맨 먼저, `chokepoint`는 자리보다 많으면 회차마다 돌아가며 부른다(2026-12-20).
- `workers/cron-ingest/src/openwatersAis.ts` — Open Waters 스냅숏 수집과 feature → `ais_vessels` 행 변환.
- `workers/cron-ingest/src/aisRows.ts` — 두 원천이 같은 선종 표기·분류를 쓰도록 뽑아 둔 공통부.
- `workers/cron-ingest/src/ais.ts` — 원천 선택. aisstream 스트림 코드는 레거시 폴백으로만 남긴다.

## 왜 스트림이 아니라 스냅숏인가

Open Waters는 구독(그리고 `/v1/vessels` bbox) **총면적**에 상한이 있다. 익명 100, 개인 토큰 400,
Region 2,500 제곱도이고 World만 무제한이다. 우리 해역 상자는 전부 29,045 제곱도라서, 400 제곱도짜리
토큰으로는 한 번에 다 볼 수 없다.

이 앱은 10분마다 D1 스냅숏을 갈아 끼우는 구조다. 같은 면적 예산이면 12초짜리 라이브 창을 여러 번
여는 것보다, bbox 한 번에 그 해역의 최근 30분 위치를 통째로 받는 쪽이 훨씬 많은 배를 담는다.
말라카 10°×10° 한 상자에서 2,150척이 왔다(2026-12-15 확인). 라이브 스트림이 필요해지면
`wss://ais.openwaters.io/v0/stream` 이 aisstream과 같은 와이어 포맷이다(토큰 필수).

## 설정

| 변수 | 기본 | 설명 |
|---|---|---|
| `OPENWATERS_AIS_API_KEY` | 없음 | Open Waters 토큰. 없으면 익명으로 돈다 |
| `AIS_PROVIDER` | `auto` | `openwaters` · `aisstream`(레거시) · `auto`(Open Waters 우선, 0척이면 aisstream) |
| `OPENWATERS_AIS_AREA_DEG2` | 토큰 400 · 익명 100 | 요청 하나가 담을 수 있는 면적. `unlimited`면 상한 없음(World) |
| `OPENWATERS_AIS_REQUESTS_PER_RUN` | 8 | 한 회차에 부를 bbox 요청 수(최대 60) |
| `OPENWATERS_AIS_MAX_AGE` | `30m` | 마지막 보고가 이보다 오래된 배는 뺀다 |
| `OPENWATERS_AIS_EXCLUDE_SOURCES` | `aishub` | 이 원천은 빼고 받는다(쉼표 목록). 빈 값이면 전부 받는다 |
| `OPENWATERS_AIS_CONTACT` | 저장소 주소 | User-Agent 에 넣는 연락처. Open Waters는 앱 이름·버전·연락처를 요구한다 |
| `OPENWATERS_AIS_BASE_URL` | `https://ais.openwaters.io` | 주소를 바꿀 때만 |

토큰은 `npx wrangler secret put OPENWATERS_AIS_API_KEY -c wrangler.ingest.toml` 로 넣는다.
익명으로도 돌지만 Cloudflare Worker는 여러 고객과 송신 IP를 공유해 주소당 한도(분 20회 면적 조회)에
쉽게 걸린다. 운영에서는 토큰을 넣는 쪽이 맞다.

## 한도와 값 (2026-12-15 기준)

| 등급 | 값 | 면적 | 비고 |
|---|---|---|---|
| 익명 | 무료 | 100 제곱도 | 비상업, 주소당 분 20회 면적 조회 |
| 개인 토큰 | 무료 | 400 제곱도 | 비상업 |
| Fleet | $49/월 | MMSI·IMO 목록만 | 500척 |
| Region | $99/월 | 2,500 제곱도 | 상업 이용 포함 |
| World | $199/월 | 무제한 | 상업 이용 포함 |

무료 등급은 **비상업용**이다. 이 앱이 유료 화면에 AIS를 노출한다면 Region 이상이거나
기여자 등급이어야 한다. 결제 전에 hello@openwaters.io 에 용도를 알리면 등급을 확인해 준다.

우리 해역(29,045 제곱도)을 400 제곱도로 나누면 91개 배치다. 회차당 8개(초크포인트 4 + 회전 4)를
부르므로 한 바퀴에 22회, 10분 크론 기준 약 3시간 40분이다. 초크포인트·중동·동북아 18개 상자는
매 회차 갱신되고, 먼바다·대양 상자가 회차를 나눠 돈다. World 플랜이면 배치 1개로 한 번에 끝난다.
`OPENWATERS_AIS_REQUESTS_PER_RUN` 을 올리면 한 바퀴가 짧아진다(분 60회 한도 안에서).

## 출처 표기와 라이선스

Open Waters는 원천을 섞어 제공하고, 원천마다 조건이 다르다. 화면·지도 표기는 `Open Waters AIS` 로 하고,
`/api/ais` 응답 attribution 도 `MarineTraffic / Open Waters AIS` 로 바꿨다.

- **AISHub** — 원문·위치를 다른 곳에 넘기는 것을 금지한다(2027-01-01 부터 적용). 그래서 기본으로 뺀다(`OPENWATERS_AIS_EXCLUDE_SOURCES=aishub`). 빼면 말라카 같은 해역 표본이 눈에 띄게 줄어든다.
- **자원봉사 수신 집계(ODbL)** — 지도·보고서로 공개하면 파생 DB를 ODbL로 제공해야 한다. 내부 저장만으로는 share-alike가 걸리지 않는다.
- **Kystverket·BarentsWatch(NLOD) · Digitraffic(CC BY 4.0)** — 출처와 라이선스를 함께 표기하면 상업 재사용까지 허용된다.
- **aisstream.io 경유분** — 재사용 조건이 공개된 적이 없다. 화면에 계속 쓰려면 확인이 필요하다는 점을 남겨 둔다.

각 원천의 정확한 문구는 https://openwaters.io/ais/faq/license/ 에 있다.
응답의 `attribution` 키와 feature 의 `source` 를 D1에 함께 남기지 않으므로, 원천별 표기가 필요해지면
`ais_vessels` 에 열을 하나 더 두고 여기서 채워야 한다(이번 PR 범위 밖).

## 실패했을 때

- 401·403(토큰·User-Agent) 이면 그 회차 수집을 접고 오류를 남긴다.
- 429 면 `Retry-After` 를 오류 문자열에 남기고 그 회차를 접는다.
- 400 `bbox not allowed for this key` 는 면적 상한을 넘겼다는 뜻이다. `OPENWATERS_AIS_AREA_DEG2` 를 실제 플랜에 맞춘다.
- `truncated: true` 는 30분 넘은 정박 선박이 500척을 넘었다는 뜻이다. `OPENWATERS_AIS_MAX_AGE` 를 줄이면 사라진다.
- `COMMERCIAL_TIER_ENABLED=true` 인데 토큰이 없으면 아예 부르지 않는다. 무료 익명 등급이 비상업 전용이라, 상업 빌드가 그것을 조용히 쓰지 않게 한 가드다.
- Open Waters가 0척이고 `AIS_PROVIDER=auto` 면 aisstream 으로 한 번 더 시도한다(2026-12-31 까지).
- 되돌리기: `AIS_PROVIDER=aisstream` + `AISSTREAM_API_KEY`(종료 전까지만).

## 확인한 것 (2026-12-15)

- `wss://ais.openwaters.io/v0/stream` 접속과 구독 프레임 형식 확인. 토큰이 없거나 틀리면 `{"error":"Api Key Is Not Valid"}` 한 프레임 뒤 close 1008.
- `wss://ais.openwaters.io/v1/stream` 익명 구독 + `snapshot: true` 로 노르웨이 해역 이벤트 수신(25프레임). 이벤트마다 `source`·`license`·`attribution` 이 붙는다.
- `GET /v1/vessels?bbox=58.5,9.5,60.5,11.5&max_age=30m` 200, 노르웨이 해역 선박. `/v1/vessels?bbox=30,-85,50,-65` 는 400 `bbox not allowed for this key`(익명 면적 상한 확인).
- 말라카 `bbox=1,100,11,110` 2,150척 1MB 응답.
- `/v1/stream` 은 User-Agent 검사를 하며 ais.openwaters.io 는 2027년부터 이를 거부한다. Cloudflare Worker의 WebSocket은 User-Agent를 지정할 수 없어서, Worker에서 쓸 수 있는 경로는 검사에서 빠진 `/v0/stream`(토큰 필수)이다.
