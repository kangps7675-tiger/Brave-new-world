## 무엇을 했나

`/leadership` 인물 칸을 실무 보고서처럼 읽히게 고쳤습니다. 카드를 누르면 이제 맨 위에 네 칸이 먼저 옵니다.

1. **핵심 요약 · 미확인** — 최근 인사, 최근 30일 언급 건수, 물리 움직임을 2~3줄로 묶고, 확인되지 않은 것은 따로 모았습니다.
2. **말과 행동 대조** — 왼쪽에 이 사람이 나온 공식문서·보도(최근 30일, 최대 3건), 오른쪽에 같은 기간 그 나라의 군사·해상 움직임(군용기·훈련·해상 피격·야간 공습)을 나란히 놓고 겹침/엇갈림을 판정 문장으로 적습니다.
3. **직전 인사 대비** — 전임자 이름·퇴임일·사유, 취임일, 보고 라인, 역할 변동, 전임자가 아직 조직도에 있으면 그 자리를 표로 정리했습니다. 성향 비교는 공개 발언이 쌓여야 한다고 명시했습니다.
4. **연결 인물** — 같은 나라 동료와 상대국 카운터파트를 `/leadership?leader=...` 링크로 붙였습니다.

하단 뉴스 창의 「인물 동향」 탭에서는 각 속보 줄에 「정밀 보고서 ↗」 링크를 달아 같은 곳으로 들어가게 했습니다(PR #554 기능은 그대로).

## 원칙

- **지어내지 않습니다.** 문장은 전부 `src/lib/leadership/dossier.ts`의 규칙 조립으로만 만듭니다. 없는 자료는 비우고 「미확인」에 이유를 적습니다.
- **새 수집기를 만들지 않았습니다.** 물리 움직임은 사이트가 이미 쓰는 주소 네 곳에서만 받습니다: `/api/adsb-mil`, `/api/military-exercises`, `/api/strikes`(UKMTO), `/api/drone-attacks`(mapa.ua). 인물 칸을 열 때만 부르고 5분 캐시합니다.
- 판정은 해석이 아니라 시점 대조입니다. "사흘 안에 겹침 / 말만 있음 / 움직임만 있음 / 둘 다 없음" 네 가지로만 적고, 방향이 맞는지는 원문을 보라고 남겼습니다.
- 엠대시 없이, 두괄식 짧은 문장으로 썼습니다. 영어 화면에는 한글이 새지 않습니다(테스트로 막음).

## 손댄 파일

- `src/lib/leadership/signals.ts` (신규) — 나라별 영공 상자·훈련 행위자·해상 구역 매칭, 캐시된 fetch
- `src/lib/leadership/useCountrySignals.ts` (신규) — 칸이 열릴 때 한 번 받는 훅
- `src/lib/leadership/dossier.ts` (신규) — 요약·대조·인사·연결 조립, 상대국 표, 동료/카운터파트 고르기
- `src/components/leadership/PersonPanel.tsx` — 네 칸 렌더, 중복되던 「최근 변동」 블록 제거
- `src/components/leadership/LeadershipDirectory.tsx` — 칸에 언급 색인 전달
- `src/components/leadership/LeadershipTrendsPanel.tsx` — 「정밀 보고서」 링크와 안내 문구
- `src/components/leadership/LeadershipDirectory.module.css` — 새 칸 스타일(종이 톤 유지)
- 테스트: `signals.test.ts`(11), `dossier.test.ts`(11), 기존 leadership 테스트 전부 통과

## 확인

- `vitest run` 전체: 394/395 파일 통과, 3541 테스트 통과. `chromeSearch.test.ts` 1건은 이 작업과 무관한 로컬 `fuse.js` 설치 손상(공유 node_modules) 때문에 실패했습니다.
- `tsc --noEmit`: leadership 쪽 신규 오류 0건(저장소에 원래 있던 오류 156건은 그대로).
- `verify:ui-tokens`, `verify:product-spec`, `verify:security`, `verify:maplibre` 통과, `next lint` 경고·오류 없음.

머지는 하지 않았습니다.
