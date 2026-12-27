# 인프라·자원 정적 포인트 데이터 (평화·에너지·광물·IXP)

> 상태: **2026-12-27** 빌드. 전 세계 대상, 상업 이용 가능 라이선스(CC BY 4.0 · 미국 정부 퍼블릭 도메인)만.
> 빌드 스크립트: `scripts/build-infra-static-datasets.py`
> 결과: `public/data/lite/<file>.json` + `.json.gz`, 매니페스트 `public/data/lite/infra-static-datasets.manifest.json`
> 카탈로그: `src/lib/infraStaticDatasets.ts` · 계약 테스트: `src/lib/infraStaticDatasets.test.ts`

## 만든 것 (lite 프로필)

| 데이터 | 파일 | kind | 행 | 나라 | 원본 릴리스 | 라이선스 |
|---|---|---|---:|---:|---|---|
| 인터넷 교환점 (IXP) | `internet-exchanges.json` | `internet-exchange` | 876 | 150 | World Bank, Internet Exchange Points (2020) | CC BY 4.0 |
| LNG 터미널 | `lng-terminals.json` | `lng-terminal` | 477 | 99 | GEM GGIT LNG terminals, 2026-10 | CC BY 4.0 |
| 정유공장 | `oil-refineries.json` | `oil-refinery` | 728 | 110 | Climate TRACE v6 oil-and-gas-refining | CC BY 4.0 |
| 대형 댐 | `dams.json` | `dam` | 1,403 | 113 | Global Dam Watch database v1.0 (2024) | CC BY 4.0 |
| 원자력 발전소 | `nuclear-sites.json` | `nuclear-site` | 300 | 51 | GEM Nuclear Power Tracker, 2026-08 | CC BY 4.0 |
| 핵심광물 매장지 | `resources.json` | `resource` | 2,121 | 116 | USGS Professional Paper 1802 (2017) | Public domain |
| GEM 트래커 15종 | `gem-*.json` | `gem-*` | 80–250씩 | 12–53 | 아래 표 | CC BY 4.0 |

GEM 트래커 15종은 **기존에는 레이어와 토글만 있고 파일이 없던** 것들이다(로컬·CI 에서 빈 레이어였다).
깃발 표본(지리 층화 캡)이라 전수가 아니며, `public/data/lite/gem-sampling-manifest.json` 에 `total / shipped` 가 남는다.

| 레이어 | GEM 릴리스 | 전수 대비 실은 수 |
|---|---|---:|
| `gem-coal-plants` (석탄 발전) | Integrated Power Tracker 2026-09 중 coal | 220 / 7,483 |
| `gem-coal-mines` | Coal Mine Tracker 2026-08 | 180 / 3,742 |
| `gem-coal-terminals` | Coal Terminals Tracker 2024-12 | 80 / 372 |
| `gem-nuclear` (유닛) | Nuclear Power Tracker 2026-08 | 160 / 646 |
| `gem-solar` | Solar Power Tracker 2026-02 | 250 / 74,761 |
| `gem-wind` | Wind Power Tracker 2026-02 | 220 / 26,161 |
| `gem-hydro` | Hydropower Tracker 2026-03 | 180 / 5,695 |
| `gem-geothermal` | Geothermal Power Tracker 2026-03 | 80 / 678 |
| `gem-bioenergy` | Bioenergy Power Tracker 2026-09 | 120 / 4,403 |
| `gem-oil-gas-plants` | Oil and Gas Plant Tracker 2026-08 | 220 / 11,502 |
| `gem-oil-gas-extraction` (유전·가스전) | Oil and Gas Extraction Tracker 2026-03 | 200 / 6,055 |
| `gem-iron-ore` | Iron Ore Mines Tracker 2026-09 | 120 / 701 |
| `gem-cement` | Cement and Concrete Tracker 2026-07 | 160 / 3,515 |
| `gem-steel` | Iron and Steel Tracker 2026-09 | 160 / 1,027 |
| `gem-chemicals` | Chemicals Tracker 2026-11 | 140 / 1,047 |

선별 규칙은 기존 `scripts/build-gem-trackers.js` 와 같다: 가동·건설(operating / construction, pre-construction 포함)만 →
상태 순위 → 설비용량 순 정렬 → `capArrayGeographic` 권역 라운드로빈 캡. 좌표·이름·상태·용량·국가는 원본 값 그대로다.

## 원본과 라이선스

### 1. World Bank — Internet Exchange Points (CC BY 4.0)

- 페이지: https://datacatalog.worldbank.org/search/dataset/0037932/internet-exchange-points
- 내려받은 파일: `https://datacatalogfiles.worldbank.org/ddh-published/0037932/1/DR0046008/ixps_global_geocoded.csv` (2026-12-27 스냅샷)
- 라이선스: **CC BY 4.0** (세계은행 데이터 카탈로그 명시). 출처 표기: `World Bank, Internet Exchange Points (CC BY 4.0)`
- 원 데이터 성격: "Global IXPs were extracted from the PCH/Peering database and geocoded using geonames.org" — 세계은행이 CC BY 4.0 으로 공개한 목록을 그대로 쓴다.
- **좌표 정밀도는 도시**다(GeoNames 도시 좌표, `m.coordPrecision = "city"`). IXP 건물 좌표가 아니다.

> ⚠️ **PeeringDB 원본은 쓰지 않는다.** PeeringDB AUP(https://www.peeringdb.com/aup)는
> "상업적 용도(마케팅 목록·인구통계 지도 등)"와 "벌크 재배포"를 금지한다.
> CrossCheckGlobe 는 Pro 유료 구독을 계획하므로 PeeringDB 데이터를 직접 쓰면 라이선스 위반이 된다.
> `src/data/sourceCatalog.ts` 의 예전 "PeeringDB — CC BY 4.0" 표기는 잘못된 것이어서 이번에 고쳤다.
> `scripts/fetch-peeringdb-ix.js` 는 중단 안내만 남겼다.

### 2. Global Energy Monitor — CC BY 4.0 (미러 경유)

- 원 기관: https://globalenergymonitor.org/ — 트래커 데이터는 CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
- GEM 은 워크북을 등록 폼 뒤에 둔다(무인 빌드로는 받을 수 없음). 그래서 같은 CC BY 4.0 데이터를
  형식만 바꿔 배포하는 **Portolan Mirrors 미러**(https://source.coop/portolan-mirrors/global-energy-monitor-catalog)의
  GeoParquet 를 읽는다. 미러는 "값을 바꾸지 않고 컬럼명만 snake_case 로 바꿨다"고 밝힌다.
- 파일 주소 예: `https://data.source.coop/portolan-mirrors/global-energy-monitor-catalog/oil-and-gas/lng-terminals/lng-terminals.parquet`
- 출처 표기: `Global Energy Monitor, <트래커 이름>, <릴리스> (CC BY 4.0)`
- **LNG 터미널**: 2026-10 릴리스 유닛 1,273개 → 터미널(`projectid`) 단위 477곳으로 묶었다(유닛 773개, operating 255 · construction 67 · proposed 155).
  cancelled 340 · shelved 97 · retired 30 · idled 18 · mothballed 15 유닛은 뺐다.
  `m.capacityMtpa` 는 그 터미널 유닛 용량 합, `m.units` 는 유닛 수. 같은 터미널 유닛의 좌표가 조금씩 다르면 평균을 쓴다(6곳).
- **원자력 발전소(`nuclear-sites`)**: 2026-08 릴리스 유닛 1,825개 → 발전소(`gem_location_id`) 단위 300곳.
  `m.capacityMw` 는 가동·건설 유닛만 합산.
- **제외한 행**: `solar` 컬렉션에서 `transitionzero_sourced = true`(TransitionZero Solar Asset Mapper, **CC BY-NC 4.0**)와
  `wikisolar_sourced = true`(독점) 행 22,339건은 비상업·독점 출처이므로 버렸다. 남은 행에만 GEM/통합 전력 트래커 데이터를 쓴다.
- 전력 트래커(`power-plants.parquet`)은 2026-09 기준이며, 석탄 발전소(`gem-coal-plants`)만 그 안에서 `type = 'coal'` 로 뽑았다.

### 3. Climate TRACE v6 — oil and gas refining assets (CC BY 4.0)

- 페이지: https://climatetrace.org/data · 데이터 API: `https://api.climatetrace.org/v6/assets?subsectors=oil-and-gas-refining&limit=1000` (2026-12-27 스냅샷)
- 라이선스: **CC BY 4.0**. 출처 표기: `Climate TRACE (CC BY 4.0)`
- 728개 정유 자산(110개국). `m.capacityBpd` 는 정유 처리능력(BBL/일, Climate TRACE 원본 값), `m.assetType`(Deep Conversion 등), `m.owner`(운영사 첫 항목).
- 정렬: 처리능력 50만 BBL/일 이상 19곳(1순위) · 10만 이상(2순위) · 나머지(3순위).

**검토 후 버린 소스**

- **NETL GOGI(미 에너지부) Refineries FeatureServer** — 공개·퍼블릭 도메인. 쿼리해 보니 2,272건이지만 `status` 가 1,947건 공백이고
  `type` 에 파일경로(`Raffineries dans le monde.kmz/...`)·"Former Oil Refinery" 가 섞여 있어 그대로 "가동 정유소"라 부를 수 없었다.
  Climate TRACE 가 더 깨끗해 단독 소스로 쓴다.
- **PCH IXP Directory** — CC BY-NC-SA 3.0 → 비상업. 제외.
- **OpenStreetMap `telecom=internet_exchange`** — 전 세계 25건뿐. 제외.
- **Wikidata IXP(Q1433061 + P625)** — 좌표 있는 항목 13건뿐(CC0 이긴 함). 제외.
- **WRI Global Power Plant Database** — 쓰지 않았다. 발전소는 GEM 트래커(15종)가 이미 레이어·파일 구조와 맞고,
  미러로 받을 수 있어 같은 표기(CC BY 4.0)로 덮는다.

### 4. USGS Professional Paper 1802 — 핵심광물 매장지 (Public domain)

- 페이지: https://www.sciencebase.gov/catalog/item/594d3c8ee4b062508e39b332 · DOI 10.5066/F7GH9GQR
- 파일: `PP1802_CritMin_Shapefiles.zip` → `PP1802_CritMin_pts.shp` (2026-12-27 스냅샷)
- 라이선스: **미 연방정부 저작물 — 퍼블릭 도메인**. 출처 표기: `U.S. Geological Survey, ... (PP 1802, 2017)`
- 2,121개 매장·광산·광구(116개국, 22개 핵심광물 — 안티모니·중정석·베릴륨·코발트·형석·갈륨·게르마늄·흑연·하프늄·인듐·리튬·망간·니오븀·백금족·희토류·레늄·셀레늄·탄탈럼·텔루륨·주석·티타늄·바나듐·지르코늄).
- `m.mineralType` = USGS `CRITICAL_MINERAL` 원문(예: `Gallium`, `Rare-Earth Elements`, `Cobalt; Platinum-Group Elements`).
  지도 마커(`resource` kind)는 이 값을 색·모양으로 바꾼다.
- 좌표는 셰이프포인트 정점 = 레코드 `LATITUDE / LONGITUDE` 와 일치(검증함). (0,0) 0건.
- 이 파일이 `resources` 뷰포트 레이어(`showResources`)가 읽는 `resources.json` 이다.

### 5. Global Dam Watch v1.0 — 대형 댐 (CC BY 4.0)

- 페이지: https://doi.org/10.6084/m9.figshare.25988293 · 원문 논문: Lehner et al., *Scientific Data* (2024), doi:10.1038/s41597-024-03752-9
- 파일: `GDW_v1_0_shp.zip` → `GDW_barriers_v1_0.shp` (WGS84, 41,145개 장벽; 2026-12-27 스냅샷)
- 라이선스: **CC BY 4.0**. 출처 표기: `Global Dam Watch v1.0 (Lehner et al., 2024; CC BY 4.0)`
- 전 세계 장벽 41,145개 중 "대형"만 골랐다 — 저수용량 1,000 MCM↑ · 댐 높이 100 m↑ · 저수면적 100 km²↑ · 수력 100 MW↑ 중 하나라도 해당: **1,403곳 / 113개국** (이름이 없는 장벽 51곳은 제외 — 지도에서 식별 불가).
  정렬: 1순위(용량 10,000 MCM↑ 또는 높이 150 m↑ 또는 수력 1,000 MW↑) → 저수용량 순 → 이름.
- 속성: `m.heightM`·`capacityMcm`·`areaSkm`·`powerMw`·`year`·`river`·`damType`·`mainUse`·`country` (GDW 원본값 그대로).
- 수력 발전소는 이 파일이 아니라 GEM `gem-hydro`(이 PR 에서 같이 채움)가 맡는다.
- GRanD v1.4 단독은 라이선스가 “Free (non-commercial)” 라 쓰지 않았다(GDW 가 GRanD 를 포함하며 CC BY 4.0).

## 다시 빌드하기

```bash
pip install pyarrow pyshp
python3 scripts/build-infra-static-datasets.py                 # 전부 (public/data/lite)
python3 scripts/build-infra-static-datasets.py --only oil-refineries,lng-terminals
```

- 네트워크에서 원본을 다시 받는다(캐시 `.cache/infra-static/`).
- 같은 입력이면 `.json.gz` 는 `mtime=0` 이라 바이트가 같다.
- 빌드 뒤: `node scripts/verify-data-integrity.js`, `npx vitest run src/lib/infraStaticDatasets.test.ts`
- `scripts/build-static-extras.js` 는 이 파일들(`resources.json`, `internet-exchanges.json`, `nuclear-sites.json`)이
  이미 있으면 손목록 시드(20건 안팎)로 덮지 않는다.

## 기존 지상 레이어 감사 (2026-12-27, 바꾸지 않고 기록만)

| 파일 | lite | full | 비고 |
|---|---:|---:|---|
| `military-bases.json` | 560 | 1,192 | lite 는 캡 560 — 해외 미군 시드 62 · 전선 OSM/시드 377 · 미국 본토 CSV 121. full 은 CSV 753 을 더 넣어 1,192 |
| `military-base-areas.json` | 121 | 753 | CSV 에 폴리곤이 있는 기지만. 해외 시드·전선 OSM 점에는 면이 없다 |
| `sigint-military-bases.json` | 0 | 0 | **합성 5건이 그대로 남아 있었다**("military-bases site 0~4", 워싱턴·파리·도쿄·두바이·상파울루 시청 좌표). 어느 레이어도 이 파일을 읽지 않고, `verify-data-integrity` 주석은 "의도적으로 비움"이라 적혀 있어 비웠다 |
| `ports.json` | 150 | 1,499 | |
| `airports.json` | 120 | 1,200 | |
| `cable-landings.json.gz` | 120 | 없음 | `.json` 없이 `.gz` 만 있어 서버 `fs` 로더(`loadCloudStaticJson`)가 로컬에서 못 읽는다(기존 경고) |
| `oil-pipelines / gas-pipelines / submarine-cables / subsea-pipelines .json.gz` | 있음 | 없음 | 위와 같은 `.json` 없는 고아 gz |
| `missile-silos` · `strategic-missile-bases` · `missile-test-sites` · `refugee-camps` · `ucdp-events` | 파일 없음 | 파일 없음 | 각각 `/api/layers/strategic-missile` 등 별도 경로·시드로 채움 — 정적 파일 없음 |

**남은 구멍**

- 군사기지: lite(기본 프로필)에서 미국 본토 기지 753개 중 121개만 보인다(캡 560). 세계 다른 나라 기지는
  한국·일본·필리핀·대만·호주·동유럽 NATO 1선 + 미국 해외 시드가 사실상 전부다(전 세계 39개국).
  OSM 은 나라별 `military=*` 태깅이 들쭉날쭉해 전 세계를 한 번에 믿을 수 있는 대체 소스가 없다.
- `nuclear-sites` 예전 출처(IAEA/NTI) 표기는 라이선스 미확인(`commercialUse: unknown`)이었고 파일도 없었다.
  이번에 GEM(CC BY 4.0)으로 채우고 표기도 바꿨다. 연구용 원자로는 들어 있지 않다(발전소 중심).

## 이번 PR 에서 하지 않은 전략 레이어 4종 (소스 점검 결과)

사용자가 승인한 4개 레이어 중 **대형 댐(`dams`)은 이번 PR 에 넣었다**(위 5절). 나머지는 아래처럼 점검만 하고 큐에 남겼다 —
새 kind·토글·원본이 따로 필요해 두 번째 전략 레이어 PR 로 분리하는 편이 리뷰하기 낫다.

| 레이어 (제안 kind) | 계열·모양 | 상업 가능한 원본 후보 | 판단 |
|---|---|---|---|
| 반도체 팹·첨단 패키징 (`semiconductor-fab`) | TECH·NETWORK · 청록/민트 사각 | Wikidata Q4168959 (CC0) — 좌표 있는 항목 **42건**뿐. OSM `industrial=semiconductor` 도 나라별로 듬성듬성. 상용 데이터(유료) 제외 | 원본이 세계 규모를 못 덮는다 → 기업 공시·OSM·위키데이터를 손으로 대조하는 큐레이션 PR 로 분리 (추측 좌표를 넣지 않는다) |
| 전략 철도·물류 회랑/거점 | NETWORK · 가는 하늘색 점선 | 전 세계 철도망 OSM(ODbL)은 있지만 **전략 회랑**으로 골라내는 공개 목록이 없다. `public/data/railroads.json`(전체 철도, 뷰포트 레이어)은 이미 있음 | 기존 `railroads` 레이어로 충분한지 먼저 정하고, 회랑 목록은 별도 PR |
| 대형 댐·수력·전략 교량 | ENERGY·INFRA · 금색 삼각 | 댐·수력은 이번 PR 에서 채움(`dams` + `gem-hydro`). **교량**은 공개된 전략 교량 목록이 없다(OSM `bridge=*` 는 수십만 건) | 교량만 별도 큐레이션 PR (호르무즈·말라카·대만해협·흑해등 기동로의 다리를 취사선택하면 "우리 판단"이 되므로 작은 목록으로 따로) |
| 우주 발사장·위성 지상국 | MILITARY·SIGNALS · 주황/코랄 다이아몬드 | Wikidata CC0: spaceport Q194188 94건, launch pad Q1353183 175건, ground station Q1349167 104건 (좌표 포함). 이름·유형이 섞이고 중복(예: Kennedy Space Center 4중) | 위키데이터만으로는 “지상국”이 104건으로 얕고 정리가 필요 → 별도 PR |

