# 핵심 해역 위성 AIS (2026-12-21)

호르무즈·바브엘만데브·대만해협은 지상 수신(Open Waters)이 덮지 못해 2026-12-20 운영 사이트에서 최근 6시간 0척이었다. 이 바다를 채우려면 위성 AIS가 필요하고, 무료 위성 AIS는 없다.

## 업체 비교 (2026-12-20 공개 자료 기준)

| 업체 | 최저 가격 | 위성 | 해역 조회 | 우리 지도에 띄우기 |
|---|---|---|---|---|
| Datalastic | Starter €199/월(연 결제 €179), 2만 크레딧, 1척=1크레딧 | 예전 구독 때 홍해·바브엘만데브 선박을 받았다 | `vessel_inradius`(반경 50NM까지) | 약관 8절: 자기 서비스 안의 시각화·대시보드는 허용, 원본·API 응답을 공개 화면으로 내보내기는 금지 |
| Data Docked | 지상+위성 €220/월, 6천 크레딧 | 있음 | 반경 50km | 약관 4절: 내부 이용만, 공개 표시 금지 |
| VesselFinder API | 견적(문의) | 해역 API는 지상망 기준 | 사용자 지정 해역 | 약관 7.5절: 요금제가 허락할 때만 외부 표시 |
| MarineTraffic(Kpler) | 계약(문의) | 있음 | 사용자 지정 해역 | 계약 조건 |
| Spire Maritime | Kpler 인수 뒤 API 중단 안내 | 있음 | 다각형 | 새 계약은 Kpler |

VesselAPI·Open Waters 유료 등급은 지상망이라 이 문제를 풀지 못한다. Datalastic 가격은 제3자 정리(apis.io)에서 읽었고 Datalastic 가격 페이지에는 금액이 보이지 않았다. 구독 전에 가격 페이지에서 다시 본다. 2027-01-01부터 새 약관이 붙는다.

## 붙이는 법 (Datalastic)

연결 코드는 이미 있다(`workers/cron-ingest/src/datalastic.ts`). 키가 없으면 아무것도 부르지 않는다.

1. `npx wrangler secret put DATALASTIC_API_KEY -c wrangler.ingest.toml`
2. 요금제 크레딧에 맞춰 `DATALASTIC_MONTHLY_CREDITS`를 넣는다(Starter면 20000). 사건 스냅샷용 4,000은 따로 남긴다.
3. 작은 요금제면 `DATALASTIC_ZONE_SET=core`로 세 해역만 부른다. 간격은 `DATALASTIC_CORE_POLL_HOURS`(기본 3시간).

같은 키를 웹 쪽 환경 변수에도 넣으면 피격 선박 매칭과 해역 날씨도 다시 돈다.

## 크레딧 어림

한 번 부를 때 구역 안 선박 수만큼 나간다(최대 500). 세 해역 합이 한 번에 300척이라면 3시간 간격은 한 달 약 7만 2천, 12시간 간격은 약 1만 8천 크레딧이다. Starter(2만, 사건용 4천 제외)로는 `core` + 12~24시간 간격이 맞고, 3시간 간격은 상위 요금제가 필요하다. 실제 척수는 첫 주 `datalastic_zone_poll.vessel_count`로 본다. 월 예산을 넘기면 페이싱(`paceAllowance`)이 호출을 멈추므로 초과 청구는 없다.

## 남은 일

- `/api/ais`는 받은 선박 목록을 그대로 공개 JSON으로 내준다. Datalastic 약관 8절의 원본 공개 금지와 부딪힐 수 있어, 상업 공개 전에 위성 행을 지도 표시용으로만 줄이는 작업이 필요하다.
- 상태 점검은 최근 1시간 위치가 있어야 「정상」이다. 3시간 간격이면 사이 시간엔 「지연」으로 보인다.
