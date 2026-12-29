# DeepStateMap.live (third-party) — 우크라 점령 폴백 (LiveUA 우선)

> 상태: **점령면 본선은 LIVEUAMAP** (`docs/third-party/liveuamap.md`).
> DeepState는 LiveUA `fields`/`kmls`가 없을 때만 쓰는 폴백이다.
> `/api/deepstate/frontlines` → `resolveUkraineOccupied()` (LiveUA → DeepState).
> DeepState live 갱신 실패 시에도 LiveUA 스냅샷으로 폴백한다.
>
> 상업 API 승인(`https://api.deepstatemap.live/request`)은 아직 미완료 —
> 유료화 전에 승인하거나 LiveUA만으로 운영할 것. `sourceCatalog.ts`
> `deepstate-ukraine-occupied` 는 `commercialUse: "license-required"`.

## 저작권자 / 라이선스

- **저작권자:** DEEPSTATEUATECH LLC
- **문서:** DeepStateMap.live 이용약관 (사이트에 게시된 최신본이 항상 우선 — 저작권자가 일방적으로 개정 가능, 개정 즉시 효력)
- **성격:** 비독점 공개 제안(public offer) — 사이트/콘텐츠/코드/디자인/구조/API/텍스트·시각자료("객체")의 기능·자료를 사용하는 순간 동의 간주
- **계약 기간:** 2030-12-31까지, 저작권자가 달리 정하지 않는 한 매년 자동 갱신
- **관할:** 전세계 적용, 분쟁은 우크라이나 법 기준 (외국 기업도 대상)

## 두 갈래 이용 조건 — 절대 혼동 금지

VIINA(ODbL)와 달리 DeepStateMap은 **"재배포 자유" 라이선스가 아니라 관계 기반 허가제**다. 우리 코드베이스 관례(재배포 축 vs 상업성 축, `docs/commercial-licensing.md` 참고)에 대입하면:

| 트랙 | 조건 | 우리 프로젝트 적용 |
|------|------|-------------------|
| **① 로고/링크 임베드** (약관 3항) | DeepStateMap 로고·텍스트 참조·**객체로의 직접 링크**가 포함된 시각/텍스트 자료는 상업·비상업 모두 자유 이용 | 예: "출처: DeepStateMap.live [link]" 같은 attribution 배지, 스크린샷+링크 형태의 소개. **원본 GeoJSON/좌표 데이터 추출은 이 조항이 커버하지 않음** |
| **② API (전선 지오메트리 등 원본 데이터)** (약관 2항) | 무료: 자원봉사·자선단체 또는 **우크라이나 방어·주권·영토보전 활동** 목적 단체(요청 시 증빙 제출). **상업적 목적 단체는 사전 승인 필수** — https://api.deepstatemap.live/request 에 신청 | conflict-view는 유료 SaaS를 지향하므로 **상업 트랙**. API로 전선 폴리곤을 끌어와 지구본에 렌더링하는 순간 "상업적 목적으로 운영되는 단체"의 API 사용에 해당 → **사전 승인 없이는 사용 금지** |

**API 무단 배포/게시/프록시/제3자 전달 금지** — VIINA에 적용 중인 `viinaRenderGate`(렌더 전용, 원본 export 금지, 세션 게이트) 패턴을 그대로 이식해도 재배포 축은 해결되지만, **승인 축(②)은 렌더 전용 여부와 무관하게 별도로 필요**하다. `docs/commercial-licensing.md`의 "두 축을 혼동하지 말 것" 원칙과 동일 — 화면에 그리기만 해도 유료면 상업적 이용.

## 추가 리스크 (다른 소스 대비 특이점)

- **동일 저작물 제작 금지** (약관 5항): "본 저작물과 완전히 동일한 저작물을 제작하는 것은 금지" — VIINA 대체 목적으로 DeepStateMap 데이터를 가져다 쓸 경우, 지구본 UI/스타일이 DeepStateMap 자체 지도와 지나치게 흡사해지지 않도록 스타일링 차별화 필요 (렌더링 스타일은 우리 자체, 데이터만 좌표)
- **일방적 개정 + 접근 종료권** (6·8항): ODbL처럼 4.5(b) 같은 사용자 보호 조항이 없음. 저작권자가 언제든 조건을 바꾸거나 접근을 차단할 수 있음 — **단일 장애점**으로 취급, VIINA 폴백을 완전히 대체하지 말고 병행/폴백 관계 유지 권장
- **면책조항**: 정확성 보장 없음 — 우리 쪽 "정보 출처: OSINT, 정확성 미보증" 문구와 일관되게 노출 필요
- **기밀유지(7항)**: 저작권자는 상업 이용 계약 시 개인정보를 요구할 수 있음 — API 신청 시 제출 정보 최소화

## 액션 아이템 (유료화 전 필수)

- [ ] `https://api.deepstatemap.live/request` 에 상업 이용 승인 요청 제출 (SIPRI 문의와 동일 패턴 — `docs/copyright-checklist.md` "유료화 전 미해결 항목" 표에 추가함)
- [x] LIVEUAMAP 전 임시: 3일 좌표 스냅샷만 (`npm run deepstate:occupied`, cron `DEEPSTATE_SYNC_URL` → `/api/deepstate/sync`). 유저 요청마다 원본 API 호출 금지 **2026-12-29부터 기본 꺼짐(`DEEPSTATE_ENABLED=1` 필요), 저장소 사본 삭제.**
- [ ] 승인 회신에 "렌더 전용/재배포 금지" 등 부가조건이 붙는지 확인 → 붙으면 `viinaRenderGate`류 게이트를 DeepStateMap 전용으로 별도 구현
- [ ] 승인 전까지는 좌표 스냅샷을 임시로만 유지하고, LIVEUAMAP 영토 폴링이 붙으면 이 경로를 끈다
- [ ] 승인/거절 결과를 `src/data/sourceCatalog.ts`에 `commercialUse: "license-required"` → 승인 시 `"allowed"`로 갱신, `commercialNote`에 계약 조건 원문 인용
- [ ] VIINA 전선 렌더링을 DeepStateMap으로 "대체"할지, 아니면 "보강(교차검증)"할지 결정 — 대체 시 동일 저작물 금지 조항(위 리스크 참고) 검토

## 정리

DeepStateMap 자체는 프로젝트 목표(정확한 전선 렌더)에 잘 맞는 소스지만, **지금 이 텍스트를 그대로 "라이선스 계약서"로 프로젝트에 넣는 것 자체는 의미가 크지 않다.** 이 텍스트는 저작권자가 일방적으로 언제든 바꾸는 "그들의" 약관이므로, 우리가 프로젝트에 박아 넣어야 할 것은 원문 복사가 아니라:
1. 이 문서(정책 요약 + 액션 아이템), and
2. 실제 승인/계약이 체결되면 그 사실과 조건을 `sourceCatalog.ts` + `copyright-checklist.md`에 반영하는 것.

원문 자체는 이 파일에 요약·인용된 정도로 충분 — 전문 재게시는 우리 쪽 배포물에 넣지 않는다(상시 최신본은 저작권자 사이트가 정본이며, 우리가 구버전을 박제해두면 오히려 "최신 약관 준수" 원칙과 어긋난다).
