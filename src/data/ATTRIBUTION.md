# 영상 자산 출처 (`src/data/intelVideos.ts`)

상황실・첩보전 카드에 붙는 퍼블릭 도메인・CC 클립과 공식 기관 YouTube 목록. `public/sounds/ATTRIBUTION.md`와 같은 형식의 출처 대장이다.

2026-12-20에 주소・라이선스・응답을 직접 확인한 영상만 싣는다. `docs/copyright-checklist.md`와 같은 취지의 출처 대장이다.

## 원칙

- **퍼블릭 도메인・CC 클립만** Wikimedia Commons에서 고른다. 원본은 미 국방부 DVIDS・미 해군・러시아 국방부・중국신문사・미 백악관 등이 공개한 자료다. 일반 언론사 영상 핫링크・다운로드는 없다.
- 클립은 Wikimedia Commons의 **480p VP9 WebM 트랜스코드**를 `curl -sI`로 확인해 **HTTP 200 + `video/webm`** 인 항목만 등록했다. 포스터(`thumb.wikimedia.org` JPG)와 파일 문서 페이지도 200을 확인했다.
- 클립 재생은 **클릭 뒤 모달에서만** `<video controls preload="none" playsinline>`으로 연다. 자동재생 없음, 서버 재호스팅 없음, 페이지 로드 시 바이트 0.
- **공식 기관 YouTube**(United Nations・IAEA・NATO・Department of War)는 oEmbed `author_name`으로 채널을 확인한 영상 ID만 등록했고, 썸네일 `i.ytimg.com` 200・임베드 `youtube-nocookie.com` 200을 확인했다. 클릭 전에는 포스터와 재생 버튼만 두고, 버튼을 누른 뒤에만 임베드를 불러온다. 임베드가 막히면 원본 YouTube 링크로 연다.
- 카드에는 라이선스・저작자・원문 링크를 함께 표시한다(`VideoPreviewModal.tsx`).

## 퍼블릭 도메인・CC 클립 (Wikimedia Commons)

| id | 제목 | 출처・저작자 | 라이선스 | 길이 | 날짜 | 상황실 카드 | 첩보전 카드 |
|---|---|---|---|---|---|---|---|
| `clip-kp-icbm-bombers` | [북한 ICBM 발사 뒤 미·일 폭격기 연합비행 (2017-07-31)](https://commons.wikimedia.org/wiki/File:U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm) | Wikimedia Commons · DVIDS 540921 · Pacific Air Forces Public Affairs | Public domain | 59.5초 | 2017-07-31 | `kp-sohae`, `kp-sunan-hwasong` | — |
| `clip-kp-parade-2013` | [2013년 전승절 열병식의 북한 탄도미사일](https://commons.wikimedia.org/wiki/File:North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv) | Wikimedia Commons · Stefan Krasowski · Stefan Krasowski | CC BY 2.0 | 15.7초 | 2013-09-02 | `kp-pyongyang-parade` | — |
| `clip-kp-show-of-force-2017` | [미·한 연합 무력시위 — B-1B 폭격기 비행 (2017-07-07)](https://commons.wikimedia.org/wiki/File:US-ROK_show_of_force_to_DPRK,_July_2017.webm) | Wikimedia Commons · DVIDS 537065 · Senior Airman Daniel Robles, U.S. Air Force | Public domain | 26.0초 | 2017-07-07 | `kp-sunan-hwasong` | — |
| `clip-cn-taiwan-transit` | [대만해협 통과 중 미·중 해군 근접 장면 (2023-06-05)](https://commons.wikimedia.org/wiki/File:Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm) | Wikimedia Commons · U.S. Pacific Fleet · Commander, U.S. Pacific Fleet | Public domain | 30.8초 | 2023-06-05 | `cn-taiwan-strait` | — |
| `clip-cn-taiwan-exercises-2023` | [중국 동부전구, 대만 주변 전투준비 순찰·군사훈련 (2023-04-08)](https://commons.wikimedia.org/wiki/File:2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol,_military_exercises_around_Taiwan_Island.webm) | Wikimedia Commons · China News Service · China News Service (中国新闻网) | CC BY 4.0 | 67.3초 | — | `cn-taiwan-strait` | — |
| `clip-cn-jiuquan-fengyun` | [주취안에서 발사된 창정 4B·풍운 3호 07호 (2023-04-16)](https://commons.wikimedia.org/wiki/File:2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm) | Wikimedia Commons · China News Service · China News Service (中国新闻网) | CC BY 4.0 | 43.4초 | 2023-04-16 | `cn-jiuquan` | — |
| `clip-ru-plesetsk-yars` | [플레세츠크에서 발사된 RS-24 야르스 대륙간탄도미사일](https://commons.wikimedia.org/wiki/File:RS-24_Yars.webm) | Wikimedia Commons · Russian Ministry of Defence · Ministry of Defence of the Russian Federation | CC BY 4.0 | 59.5초 | 2022-10-26 | `ru-plesetsk` | — |
| `clip-ru-plesetsk-angara` | [플레세츠크에서 발사된 앙가라 1.2 (2025-03-16)](https://commons.wikimedia.org/wiki/File:Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_(2025-03-16).webm) | Wikimedia Commons · Russian Ministry of Defence · Ministry of Defence of the Russian Federation | CC BY 4.0 | 21.0초 | 2025-03-16 | `ru-plesetsk` | — |
| `clip-ir-natanz-mop` | [포르도·나탄즈·이스파한에 쓰인 벙커버스터 폭격 시험 영상 (2025-06-21)](https://commons.wikimedia.org/wiki/File:US_Bunker_Buster_bombs_used_in_Fordow.webm) | Wikimedia Commons · White House / U.S. Air Force · White House social media; original footage Juan Femath, Air Force Television Pentagon (SAF/PAI) | Public domain | 63.5초 | 2025-06-21 | `ir-natanz` | — |
| `clip-ir-hormuz-sirocco` | [호르무즈 해협에서 미 함정에 접근한 이란 혁명수비대 고속정 (2022-06-20)](https://commons.wikimedia.org/wiki/File:Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm) | Wikimedia Commons · U.S. Navy · U.S. Navy | Public domain | 22.6초 | 2022-06-20 | `ir-hormuz` | — |
| `clip-ir-hormuz-niovi` | [이란 혁명수비대에 나포된 유조선 니오비 (2023-05-03)](https://commons.wikimedia.org/wiki/File:Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm) | Wikimedia Commons · DVIDS 881959 · NAVCENT Public Affairs | Public domain | 59.4초 | 2023-05-03 | `ir-hormuz` | — |
| `clip-ir-kharg-strike` | [하르그섬 대규모 정밀 타격 — 미군 (2026-03-13)](https://commons.wikimedia.org/wiki/File:U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island,_Iran_(999553).webm) | Wikimedia Commons · DVIDS 999553 · U.S. Department of Defense (DVIDS 999553) | Public domain | 60.5초 | — | `ir-kharg` | — |
| `clip-ir-hormuz-mine-drone` | [호르무즈 해협에서 파괴된 이란 기뢰 부설 해상 드론 (2026-12-03)](https://commons.wikimedia.org/wiki/File:CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_(1031804).webm) | Wikimedia Commons · DVIDS 1031804 · U.S. Department of Defense (DVIDS 1031804) | Public domain | 16.1초 | — | `ir-hormuz` | — |
| `clip-ir-kharg-lexie` | [하르그섬으로 향하던 화물선 차단 — 미 중부사령부 (2026-06-02)](https://commons.wikimedia.org/wiki/File:CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_(1008989).webm) | Wikimedia Commons · DVIDS 1008989 · U.S. Department of Defense (DVIDS 1008989) | Public domain | 20.1초 | — | `ir-kharg` | — |

### 클립 재생 주소 (480p VP9 WebM, HEAD 200 · `video/webm`)

- `clip-kp-icbm-bombers`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b5/U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm/U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm.480p.vp9.webm>
- `clip-kp-parade-2013`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/0/08/North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv/North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv.480p.vp9.webm>
- `clip-kp-show-of-force-2017`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/4/42/US-ROK_show_of_force_to_DPRK%2C_July_2017.webm/US-ROK_show_of_force_to_DPRK%2C_July_2017.webm.480p.vp9.webm>
- `clip-cn-taiwan-transit`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/0/06/Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm/Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm.480p.vp9.webm>
- `clip-cn-taiwan-exercises-2023`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c7/2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol%2C_military_exercises_around_Taiwan_Island.webm/2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol%2C_military_exercises_around_Taiwan_Island.webm.480p.vp9.webm>
- `clip-cn-jiuquan-fengyun`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/2/25/2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm/2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm.480p.vp9.webm>
- `clip-ru-plesetsk-yars`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/4/43/RS-24_Yars.webm/RS-24_Yars.webm.480p.vp9.webm>
- `clip-ru-plesetsk-angara`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f7/Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_%282025-03-16%29.webm/Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_%282025-03-16%29.webm.480p.vp9.webm>
- `clip-ir-natanz-mop`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b6/US_Bunker_Buster_bombs_used_in_Fordow.webm/US_Bunker_Buster_bombs_used_in_Fordow.webm.480p.vp9.webm>
- `clip-ir-hormuz-sirocco`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/1/18/Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm/Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm.480p.vp9.webm>
- `clip-ir-hormuz-niovi`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1b/Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm/Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm.480p.vp9.webm>
- `clip-ir-kharg-strike`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island%2C_Iran_%28999553%29.webm/U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island%2C_Iran_%28999553%29.webm.480p.vp9.webm>
- `clip-ir-hormuz-mine-drone`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/0/07/CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_%281031804%29.webm/CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_%281031804%29.webm.480p.vp9.webm>
- `clip-ir-kharg-lexie`: <https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2a/CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_%281008989%29.webm/CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_%281008989%29.webm.480p.vp9.webm>

## 공식 기관 YouTube (oEmbed 채널 확인)

| id | 제목 | 채널 | 영상 ID | 상황실 카드 | 첩보전 카드 |
|---|---|---|---|---|---|
| `yt-un-iran-nuclear-bombing` | [유엔 사무총장 "미국의 이란 핵시설 폭격은 위험한 전환점"](https://www.youtube.com/watch?v=-ps3Eg8qIWE) | United Nations | `-ps3Eg8qIWE` | `ir-natanz`, `ir-bushehr`, `dip-israel-iran` | `vienna-iaea` |
| `yt-un-iran-stakeout` | [미·이스라엘·이란 충돌과 중동 영향 — 유엔 사무총장 성명](https://www.youtube.com/watch?v=QI3TdvhVhzY) | United Nations | `QI3TdvhVhzY` | `dip-israel-iran` | — |
| `yt-un-gaza-ceasefire` | [가자 휴전 합의 — 유엔 사무총장 성명](https://www.youtube.com/watch?v=GmkO1F6mz3k) | United Nations | `GmkO1F6mz3k` | — | `qatar-gaza` |
| `yt-un-ukraine-briefing` | [우크라이나: "거의 1500일의 죽음과 파괴, 절망" — 유엔 브리핑](https://www.youtube.com/watch?v=48KHgbXqo3k) | United Nations | `48KHgbXqo3k` | — | `uae-swap` |
| `yt-un-istanbul-grain` | [이스탄불에서 열린 우크라이나 곡물 협상 — 유엔 사무총장](https://www.youtube.com/watch?v=EsZJ8VpsbLQ) | United Nations | `EsZJ8VpsbLQ` | — | `turkey-istanbul` |
| `yt-un-cyber-igf` | [인터넷 거버넌스 포럼 2026 — 분쟁·위기·AI 사이버 공격 대응](https://www.youtube.com/watch?v=_s-Q9PGx_t8) | United Nations | `_s-Q9PGx_t8` | — | `west-covert-networks`, `kp-rgb-it` |
| `yt-un-cyber-chief` | [진화하는 사이버 위협 — 유엔 사무총장 안보리 브리핑](https://www.youtube.com/watch?v=l-zPSSFNcEo) | United Nations | `l-zPSSFNcEo` | — | `west-covert-networks` |
| `yt-iaea-safeguards-inspection` | [IAEA 안전조치 현장 사찰에서는 무슨 일이 일어날까](https://www.youtube.com/watch?v=QoVHru46GzQ) | IAEAvideo | `QoVHru46GzQ` | — | `vienna-iaea` |
| `yt-iaea-grossi-presser` | [IAEA 사무총장 라파엘 그로시 2026-11-18 기자회견](https://www.youtube.com/watch?v=j2FlRqtF9aU) | IAEAvideo | `j2FlRqtF9aU` | — | `vienna-iaea` |
| `yt-iaea-iran-statement` | [IAEA 사무총장, 이란 정세에 관한 성명](https://www.youtube.com/watch?v=pZdUD3dlKrY) | IAEAvideo | `pZdUD3dlKrY` | `ir-natanz`, `ir-bushehr` | `vienna-iaea` |
| `yt-nato-undersea-cables` | [NATO '새 위협 대응' 3편 — 해저 케이블](https://www.youtube.com/watch?v=CpBYYYpCl3Y) | NATO | `CpBYYYpCl3Y` | `ru-baltic-sabotage`, `cn-matsu-cable` | — |
| `yt-nato-cyber` | [NATO, 사이버 공간 24시간 대비](https://www.youtube.com/watch?v=4yvCoadrihg) | NATO | `4yvCoadrihg` | — | `west-covert-networks` |
| `yt-nato-drones-warfare` | [드론이 전쟁을 바꾸는 방식](https://www.youtube.com/watch?v=Zxv_8-1jZR0) | NATO | `Zxv_8-1jZR0` | — | `ru-gru-leipzig` |
| `yt-nato-drone-incidents` | [NATO는 드론 사건에 어떻게 대응하는가](https://www.youtube.com/watch?v=5wdkrgatAd8) | NATO | `5wdkrgatAd8` | — | `ru-gru-leipzig` |
| `yt-nato-semiconductors` | [NATO '새 위협 대응' 4편 — 반도체 공급망](https://www.youtube.com/watch?v=2GQpQDiDSgc) | NATO | `2GQpQDiDSgc` | `west-chips-asml` | — |
| `yt-nato-energy-grids` | [NATO '새 위협 대응' 5편 — 전력망](https://www.youtube.com/watch?v=q5RQAJQcst4) | NATO | `q5RQAJQcst4` | — | `west-covert-networks` |
| `yt-nato-arctic` | [NATO '새 위협 대응' 1편 — 북극과 고북방](https://www.youtube.com/watch?v=0p0Y0tXynhk) | NATO | `0p0Y0tXynhk` | `ru-severodvinsk`, `dip-cn-ru-friction` | — |
| `yt-nato-asw` | [NATO 대잠전 — 보이기 전에 이미 늦을 수 있다](https://www.youtube.com/watch?v=mbuE3aQLPc0) | NATO | `mbuE3aQLPc0` | `ru-severodvinsk` | — |
| `yt-dow-nuclear-weapon` | [미 전쟁부 "이란은 핵무기를 갖지 못할 것"](https://www.youtube.com/watch?v=fItW4qtSGjo) | Department of War | `fItW4qtSGjo` | `ir-natanz`, `ir-bushehr`, `dip-israel-iran` | — |
| `yt-dow-kharg-90` | [미군, 하르그섬의 이란 군사 표적 90여 곳 타격](https://www.youtube.com/watch?v=JQPvcUaHhxk) | Department of War | `JQPvcUaHhxk` | `ir-kharg` | — |
| `yt-dow-cargo-ship` | [미군, 아라비아해에서 이란 국적 화물선 차단](https://www.youtube.com/watch?v=a8DKw94siQs) | Department of War | `a8DKw94siQs` | `ir-hormuz`, `dip-cn-ir` | — |
| `yt-dow-confucius` | [미 전쟁부, 공자학원을 국가안보 위협으로 지정](https://www.youtube.com/watch?v=InXHkjbMVFc) | Department of War | `InXHkjbMVFc` | — | `cn-mss-isf` |
| `yt-nato-fm-dec2026` | [NATO 사무총장, 외교장관회의 기자회견 (2026-12-02)](https://www.youtube.com/watch?v=k_Y19poReEY) | NATO News | `k_Y19poReEY` | `eu-mff-defence-split`, `eu-nato-defence-2026` | — |
| `yt-nato-europe-stepping-up` | [유럽 동맹국과 캐나다, 국방 투자를 늘린다 — 미국과 함께 (2026-12-02)](https://www.youtube.com/watch?v=mNkN0KIXwNU) | NATO News | `mNkN0KIXwNU` | `eu-nato-defence-2026` | — |
| `yt-nato-ukraine-council-dec2026` | [NATO-우크라이나 이사회 회의 (2026-12-02)](https://www.youtube.com/watch?v=9-W9m4aWTro) | NATO News | `9-W9m4aWTro` | `eu-hu-sk-ukraine`, `eu-it-ukraine-aid`, `eu-nato-defence-2026` | — |
| `yt-nato-merz-nov2026` | [NATO 사무총장, 메르츠 독일 총리 회담 (2026-11-23)](https://www.youtube.com/watch?v=iqylsyMxCDg) | NATO News | `iqylsyMxCDg` | `eu-de-afd-govt`, `eu-nato-defence-2026` | — |
| `yt-nato-udcg-nov2026` | [우크라이나 방위접촉그룹 회의 뒤 공동 기자회견 (2026-11-17)](https://www.youtube.com/watch?v=QZngBN5ezpM) | NATO News | `QZngBN5ezpM` | `eu-it-ukraine-aid`, `eu-hu-sk-ukraine` | — |
| `yt-council-ukraine-support-2026` | [우크라이나 지원이 EU를 더 강하게 하는 이유 (EU 이사회, 2026-10-19)](https://www.youtube.com/watch?v=RST34daJXNk) | Council of the EU | `RST34daJXNk` | `eu-hu-sk-ukraine`, `eu-it-ukraine-aid` | — |
| `yt-council-energy-independence-2026` | [EU가 에너지 의존을 끊는 방법 (EU 이사회, 2026-12-11)](https://www.youtube.com/watch?v=V1_iqVAt78g) | Council of the EU | `V1_iqVAt78g` | `eu-de-afd-govt`, `eu-hu-sk-ukraine` | — |
| `yt-ep-european-council-dec2026` | [유럽의회, 유럽이사회 정상회의 준비 (유럽의회, 2026-12-16)](https://www.youtube.com/watch?v=CqdsUcS4vgU) | European Parliament | `CqdsUcS4vgU` | `eu-mff-defence-split` | — |
| `yt-ep-energy-security-2026` | [EU의 다음 에너지 안보 과제 (유럽의회, 2026-12-16)](https://www.youtube.com/watch?v=LSDLbRHs1dM) | European Parliament | `LSDLbRHs1dM` | `eu-hu-sk-ukraine`, `eu-de-afd-govt` | — |
| `yt-ec-g20-vonderleyen-ukraine-2026` | [G20: 폰데어라이엔 집행위원장, 푸틴에 우크라이나 전쟁 종식 촉구 (2026-12-15)](https://www.youtube.com/watch?v=AKthlYwMvAI) | European Commission | `AKthlYwMvAI` | `eu-mff-defence-split` | — |
| `yt-ec-european-leaders-ukraine-g20` | [유럽 정상들, G20에서 푸틴에 맞서 우크라이나를 지지 (2026-12-15)](https://www.youtube.com/watch?v=8yJi58IW6h8) | European Commission | `8yJi58IW6h8` | `eu-mff-defence-split` | — |

## 확인 기록

- 클립 14건: `curl -sI` → 영상 200 `video/webm`, 포스터 200 `image/jpeg`, Commons 문서 200.
- YouTube 33건: `youtube.com/oembed` → `author_name`이 United Nations / IAEAvideo / NATO / NATO News / Department of War / Council of the EU / European Parliament / European Commission, 썸네일 `i.ytimg.com/vi/<id>/hqdefault.jpg` 200, `youtube-nocookie.com/embed/<id>` 200. 2026-12-20에 각 영상 페이지의 `dateText` 공개일을 확인해 `date`를 채웠다(유럽 정치 격동 카드용 11건은 2026-10~12 공개분).
- 다시 확인할 때: `curl -sI`로 각 주소를 훑고, 실패한 항목은 데이터에서 뺀 뒤 이 문서를 갱신한다.
