# 팔란티어 2·3단계 실시간 레이어 — 비용 $0 설계 메모

작성: 2027-01-02 · `feat/palantir-realtime-gpu-audio`

## 1. 1초 실시간 감은 클라이언트 Dead-Reckoning으로 끝낸다 (비용 $0)

Cloudflare 계정이 비용 경고($11.55) 상태라 **Durable Objects · 유료 WebSocket 서버는 배포하지 않는다.**
대신 마지막으로 실제 수신한 AIS/ADS-B 좌표·속도·침로·시각만으로 경과 시간만큼 대권(great-circle)
이동한 추정 위치를 클라이언트에서 1초마다 다시 계산한다.

- 순수 계산: `src/lib/realtime/deadReckoning.ts`
- 훅: `src/hooks/useDeadReckonedPositions.ts` (MapLibre GeoJSON source 경량 `setData`, React state 0회)
- 꼬리선·속도 벡터: 독립 소스 `palantir-dr-motion-source` + line 레이어 2개
  (`palantir-dr-trails`, `palantir-dr-vectors`) — GlobeFx(`globe-fx-*`)와 겹치지 않는다.
- 게이트: `ultraLite` · `prefers-reduced-motion` · `document.hidden` → 자동 정지, 정지 시 수신 좌표로 복원.
- 정직 표시: 보간 feature에 `isExtrapolated: true` · `extrapolatedSec` · `reportedLat/Lng`,
  지도 컨테이너에 `data-palantir-dr-active` · `data-palantir-dr-extrapolated` · `data-palantir-dr-note`.

### 클램프

| 항목 | 값 | 처리 |
|---|---|---|
| 최대 외삽 시간 | 10분 | 넘으면 10분으로 자름 (`max-extrapolation`) |
| 선박 속도 상한 | 60 kn | 넘으면 클램프 (`speed-clamped`) |
| 항공기 속도 상한 | 1500 kn | 넘으면 클램프 (`speed-clamped`) |
| 정지 표적 | 선박 < 1 kn · 항공기 < 2 kn | 움직이지 않음 (`not-moving`) |
| 침로 없음 | COG·track·heading 없음 | 방향을 지어내지 않음 (`no-course`) |
| 수신 시각 없음/미래 | timestamp 없음 · 미래 시각 | 외삽하지 않음 (`no-fix-time` · `future-fix`) |

ADS-B는 `timestamp`가 없으면 `seen`(마지막 위치 메시지로부터 흐른 초)으로 수신 시각을 복원한다.

## 2. 향후 Delta WebSocket 연동 계약 — 기본 OFF

`src/lib/realtime/deltaStream.ts`가 증분 프레임 타입과 기본 OFF 스위치만 들고 있다.

- 스위치: `NEXT_PUBLIC_PALANTIR_DELTA_WS="on"` **그리고** `NEXT_PUBLIC_PALANTIR_DELTA_WS_URL="wss://…"`가
  둘 다 있을 때만 `enabled: true`. 기본값은 꺼짐(`DELTA_STREAM_DEFAULT_ENABLED = false`).
- 현재 이 모듈을 부르는 곳은 **0곳** — 소켓을 여는 코드도 없다(비용 발생 0).
- 붙일 때의 계약: `DeltaBatchFrame { seq, sentAtMs, frames: DeltaPositionFrame[] }`를
  `useDeadReckonedPositions`의 보간 위에 덮어쓰는 보정 입력으로 넣는다(대체가 아님).
- 서버(Cloudflare Durable Objects 등) 배포는 별도 비용 승인 뒤에만 한다.

## 3. 카메라 자동 디렉팅

`src/lib/motion/cameraDirector.ts` + `src/components/globe/CameraDirectorLayer.tsx`

| 등급 | 판정 | zoom | pitch | bearing | duration | minIdle |
|---|---|---|---|---|---|---|
| routine | 좌표 있는 지정학 `breaking` 속보 | 3.0 | 36° | -22° | 1.5s | 8s |
| engagement | 실제 교전·타격·도시 함락 낱말 또는 strike/front/ballistic_icbm/closure | 3.9 | 46° | -30° | 2.1s | 4s |
| convergence_flash | 전선 수렴 경보(독립 축 ≥ 3 · category convergence) | 4.8 | 55° | -36° | 2.6s | 2.5s |

- 사용자 포인터·휠·터치·키 입력 또는 지도 `dragstart` → 즉시 `map.stop()` 및 25초 재개 금지.
- 모션 줄이기 · ultraLite · 숨은 탭 · 모달/사건창 열림 · 직전 자동 이동 18초 쿨다운(상위 등급은 5초 뒤 예외).
- 이미 더 가까이 보고 있으면 줌아웃하지 않는다(`Math.max(현재 줌, 등급 줌)`).

## 4. 등급별 사운드 큐 (Web Audio 합성, 외부 음원 0건)

`src/lib/audio/tacticalSoundCue.ts` + `src/components/globe/TacticalCueLayer.tsx`

| 큐 | 소리 | 언제 |
|---|---|---|
| radar_ping | 사인 1320→1170Hz 130ms + 옅은 메아리 (최대 gain 0.035) | 신규 수렴 경보 |
| update_tick | 트라이앵글 880→760Hz 24ms (gain 0.04) | 그 밖의 지정학 속보 |
| low_drop | 사인 150→62Hz 250ms (gain 0.075) | 초긴급 고등급 경보 |

- 외부 mp3·라이브러리 0건 → 0KB 다운로드, 라이선스 걱정 0건.
- 모바일 무음 · 첫 진입 30초 유예 · 랜딩 보류 · `cv-sound-enabled` OFF · AudioContext 잠김은 모두 조용히 false.
- 사용자가 음소거하면 `silenceTacticalCues()`가 울리던 큐까지 즉시 끊는다.
- 쿨다운: radar_ping 18s · update_tick 6s · low_drop 25s · 서로 다른 큐 최소 간격 1.2s.
