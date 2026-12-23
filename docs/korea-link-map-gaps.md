# 한국 연결 지도 — 채워진 정도와 빈칸 (2026-12-06 조사)

한국이 다른 나라와 어떻게 엮여 있는지를 출처와 함께 적은 표(`src/data/koreaLinkMap/`)의 현황이다. 인사이트 카드는 이 표에 있고 확인된 값만 쓴다.

## 현황

여섯 갈래에 198개 항목을 넣었다. 공식 출처로 확인된 값 55건, 보도·연구기관·민간 조사기관을 거친 값 103건, 아직 못 찾아 비워 둔 값 40건이다.

| 갈래 | 전체 | 공식 확인 | 2차 출처 | 비어 있음 |
|---|---|---|---|---|
| 무역·공급망 | 41 | 25 | 13 | 3 |
| 제재·수출통제 | 28 | 14 | 11 | 3 |
| 안보 | 30 | 4 | 21 | 5 |
| 에너지·해운 | 40 | 6 | 23 | 11 |
| 외교·조약 | 32 | 15 | 12 | 5 |
| 산업 | 36 | 4 | 29 | 3 |

"공식 확인"이라고 해도 대부분 조사 때 도구가 준 저장본으로 열어 본 것이라, 같은 값이 여러 곳에서 대조된 것은 아니다. 카드에 쓸 때는 확인 등급을 그대로 보여 준다.

## 읽을 때 주의할 점

- 무역 갈래의 "공식 확인" 21건은 모두 산업통상부 2025년 연간 무역 보고서 한 건에서 나왔다. 상대국별 수입 비중은 조사자가 총수입액으로 직접 계산한 값이다.
- 북한 탄도미사일 발사 횟수는 사건 수로 센 계열과 미사일 수로 센 계열이 다르다. 섞어 쓰면 안 된다.
- 주한미군은 규정상 인가 규모(약 2만 8,500명)와 실제 현원(2만 2천여 명, 2026-09-30)이 다르다.
- 국방비는 정부 발표(2026년 65.9조 원)와 이후 기사에서 역산한 값(약 67.7조 원)이 맞지 않는다.
- 미국 관세는 대법원 판결 이후 조치가 여러 번 바뀌어 현재 세율과 발효일이 2차 출처뿐이다.
- 삼성·SK하이닉스 중국 공장의 미국 예외 승인(VEU)이 2025년 12월 말로 끝나는 규칙은 관보로 확인됐지만, 2026년 연도별 허가의 현재 상태는 공식 문서로 확인하지 못했다.
- 두코바니 원전은 시공 컨소시엄과의 협상이 2026-10-29에 끝났고, KHNP는 11월 3일에 일정(2029년 착공)은 그대로라고 밝혔다. 새 시공사는 정해지지 않았다.

## 첫 카드(수출통제·제재 발표)를 막는 빈칸

첫 카드에 쓰려면 아래가 필요한데, 현재 상태는 이렇다.

- 미국 관세와 한미 무역합의의 현재 적용 내용: 2차 출처뿐, 발효일 불명확. 관보·USTR 원문 확인이 필요하다.
- 중국 공장 예외 승인의 2027년 허가 결과: 공식 문서 없음.
- 핵심광물 수입처별 비중: 기관과 연도를 밝힌 표가 없다. 한국광해광업공단이나 관세청 표가 필요하다.
- 반도체 장비·소재 수입처별 비중: 값 없음.
- 칩스법 조건: 10년 증설 제한·전액 환수는 NIST 문서로 확인했으나 증설 허용 한도 비율(5%/10%)은 못 찾았다.
- 핵심광물: 산업부 인용 보도(2023년 추정: 흑연 79.3·리튬 59.3·마그네슘 80.5·희토류 61.2)와 뉴스1 보도(98/81/80)가 충돌한다. 기관 표를 열기 전에는 카드에 쓰지 않는다.
- 중국 공장 2026·2027년 허가: BIS 문서 없음, 보도(2026-11-04)만 있다.
- 중국의 유예 두 건이 곧 끝난다(희토류 2027-01-10, 갈륨·게르마늄 등 2027-01-27). 1월 초에 다시 확인한다.
- 외교·조약(2026-12-06 재조사 반영): RCEP 발효·WTO/OECD/APEC/G20 가입·수교국 194·공관 수는 채웠다. FTA 발효일 대부분은 위키 표 기반(보도 등급)이고 UAE는 합의된 예정일이다. 아직 비어 있는 것은 FTA 교역 비중, IPEF·쿼드·AUKUS 입장, 대중 무역조치, 한일 현안, 한미일호 협의체다. 외교부 사이트는 여전히 조회가 막혀 e-나라지표로 대신했다.

## 다음에 채우는 방법

- 비어 있는 갈래는 외교부·WTO·OECD·유엔 사이트를 직접 열어 확인한다(조회 도구로는 막혀 있었다).
- 통계 값은 KOSIS·관세청 K-stat·UN Comtrade를 원문으로 대조한다.
- 값을 바꿀 때는 `asOf`와 `sources.retrievedAt`을 새로 확인한 날로 고친다. 확인 주기(`refreshDays`)가 지나면 낡은 값으로 표시된다.

## 부록: 조사자가 남긴 갈래별 빈칸 메모(원문, 영어)

# Diplomacy channel gaps (retrieved 2026-12-06)

Unverified entries (value null) and what was missing:

- FTA entry-into-force dates, trade coverage share: MOTIR portal page lists 23 in-force entries but no dates or shares. Need the portal's per-FTA pages or a MOTIR press release.
- RCEP status: no source opened. Check rcepsec.org or MOTIR.
- G20/OECD/APEC/WTO membership: WTO and OECD pages returned no member dates. Try WTO country page via search, OECD "Korea" country page, APEC member economies page.
- ASEAN+3: only a headline seen. Open the Korea Center article or ASEAN+3 summit statement.
- IPEF, Quad, AUKUS Pillar II: only 2024 reporting seen. Need MOFA/Presidential Office 2026 statements.
- Korea-China trade measures: none verified. Need MOFCOM/MOTIR statements; check Hallyu-ban status.
- Korea-Japan open issues: official pages named none. Check MOFA ROK Jan 2026 Nara summit text.
- Korea-Russia trade, direct flights, shipping: only Russian MFA remarks via press. Need Korean MOFA/MOLIT/Customs data.
- Inter-Korean channels (hotline, liaison office): not found. Check Ministry of Unification briefings.
- Diplomatic relations count, embassies: MOFA pages blocked by robots.txt or lacked figures.
- Korea-China-Japan trilateral summit, Korea-US-Japan-Australia: not researched/opened. Korea-US-Japan Manila FM meeting (2026-07-22) seen in search only.

Source-quality notes:
- Many fetches returned stored copies summarized by the fetch tool; retrieval timestamps varied (some unknown). Entries are labeled with document dates.
- "secondary" entries rely on news coverage (Korea Times, Asia Economy, Seoul Shinmun, Money Today).
- MOFA ROK and some UN/WTO/OECD pages were unreachable (robots.txt or client errors).
- Later Korea-US contacts (July 2026, other dates) appeared in search results but were not opened; "latest summit" is limited to what was opened.
# Energy channel gaps (retrieved 2026-12-06)

Method note: the fetch tool returned stored copies of pages (copy dates ranged 2026-10 to 2026-12) and often extracted summaries, not full tables. Most hard numbers come from news reports citing KNOC/KOGAS/MOTIE, hence "secondary".

## Unverified (value null)
- Official overall energy import dependence and per-fuel dependence (oil, LNG, coal, uranium): the MOTIE/KEEI release opened had no such table. Only self-sufficiency 22.1% (IEA/KEEI via news) found. Needed: KEEI Energy Statistics Yearbook or MOTIE "에너지수급 동향" table.
- Full-year 2025 crude by country (Iraq, Kuwait, UAE, US percentages): only ranking and 2026 Jan-Aug figures found. Needed: KNOC Petronet annual origin table.
- LNG origin for US, Malaysia, Oman and others 2025; Hormuz share of LNG: MEES page truncated. Needed: KOGAS or Korea Customs Service HS 271111 by origin.
- Uranium conversion/enrichment dependence, Russia share: no figures; KNS PDF unreadable. Needed: KHNP/KEPCO NF or NEI/WNA data.
- Seaborne share of trade by volume/value (official): not found. Needed: MOF "해운 통계" / KITA logistics page / UNCTAD maritime profile for Korea (search hit, not opened).
- Korean share of chokepoint traffic; Korean-owned fleet size/flag share: not found. Needed: EIA chokepoints page, UNCTAD RMT 2025, MOF fleet statistics.
- Generation mix: coal/LNG 2024 conflict (MOTIE release shows identical coal and gas values; indicators page shows coal 35.3%); 2025 mix not found. Needed: KPX EPSIS or MOTIE statistical annex.

## Cross-checks to do
- Hormuz crude share ">70%" is a Defense Ministry statement via a newspaper, not a dataset.
- Reserve days 120/206 (KNOC via Newsis) versus ~90 (Asan op-ed): definitions differ.
- Cheonghae expansion bill outcome after 2026-11-05 not confirmed.
# Industry channel gaps (retrieved 2026-12-06)

Missing or unverified:
- SIPRI 2021-25 rank and share for Korea: press release did not state them; fact sheet PDF (sipri.org/sites/default/files/2026-03/fs_2603_at_2025.pdf) not opened. Only 2020-24 (10th, 2.2%) recorded.
- DAPA primary release for 2025 defense exports; all defense figures come from newspapers. No 2026 actual defense exports (only a $27bn forecast). FA-50 Poland, Gulf contract dates and values not verified.
- Egypt El Dabaa and Poland nuclear: no reliable source opened. Barakah contract date/value not verified.
- Westinghouse settlement terms are confidential; reported figures come from one secondary outlet.
- Korea share of global memory wafer production: no source found. HBM Q3 2026 share and TrendForce 3Q26 foundry ranking not retrieved.
- Petroleum products export value and shares of total for each item (shares are my arithmetic).
- LNG carrier order share for Jan-Nov 2026 and LNG-specific backlog; only Jan-Sep 18 2026 found.
- Company filings (DART/FSS) and MOTIE original releases were not opened; no entry is based on a primary filing except the Hyundai newsroom and SIPRI pages.
- Per-company US pledges for LG, SK Group, Samsung (dates), Korea Zinc not found.
- Samsung SDI global (Jan-Sep 2026) share not in source.
# Sanctions channel: unverified / gaps (2026-12-06)

- VEU/license status after 2026-10-15: no BIS or Commerce primary document found; 2027 license outcome for Samsung and SK hynix unknown. The 2026 annual license is from Reuters via Tom's Hardware only.
- CHIPS Act guardrail terms (China expansion limits, profit sharing) and any later Samsung/SK hynix award change or equity demand: not verified.
- Korea autonomous DPRK sanctions: no cumulative count, no counts per round, nothing after 2025-04-10; MOFA list not opened.
- Korea export control law text (Foreign Trade Act articles), Wassenaar join year, July 2024 decree date: not opened in primary form.
- EU packages / OFAC actions naming Korean companies (only a 2023 individual found): unverified; EUR-Lex not searched.
- China Dec 2024 gallium/germanium ban original text, unreliable entity list, Korea-specific impact: not found. Status of Hanwha countermeasure suspension and Ga/Ge suspension after Nov 2026: unverified.
- BIS 50% affiliates rule, HBM controls (Dec 2024), Korea's VEU-like arrangements for other firms: not searched.
- Korean-language government pages (MOTIE, MOFA Korean sites) not used.
# Security channel gaps (2026-12-06)

- sma.renegotiation.2026: no verified 2026 renegotiation news. Search MOFA/MND and Korea Times for 2026 SMA/US cost demands.
- sma.12th.signed: ratification and entry-into-force status not verified.
- gsomia.status: no 2026 source; need MND/MOFA statement or Japan MOD.
- trilateral: official White House/MND texts for Camp David and TSCF not opened; only Asia Economy summaries.
- nkru.arms: MSMT first report PDF not opened; no arms quantities.
- nkru.treaty: Kremlin/KCNA text and entry-into-force date missing.
- nk.missiles.*: JCS, CSIS Missile Defense Project database and Japan MOD yearly counts not obtained; event-count vs missile-count series conflict. Japan MOD CSV cells ambiguous.
- nk.nuclear.test: no source confirming status through Dec 2026.
- usfk: DMDC primary data and any Nov-Dec 2026 announcements not opened; Pentagon statement not read.
- opcon: FOC verification status unknown; 2026 SCM outcome pending.
- kr.defense.budget: MND vs 2027-article implied 2026 base mismatch (65.9tn vs ~67.7tn); SIPRI not checked; 2027 GDP share missing.
- cn.adiz: not researched; also no JCS data on Chinese/Russian ADIZ entries.
- cn.yellowsea: MOFA primary release not opened.
# trade channel: unverified items (2026-12-06)

- Full-year 2025 Russia and Hong Kong figures: the MOTIR release only gives Jan 1-Dec 25. Entries are labeled ytd.
- Import shares by partner: the release gives values, not shares. Shares were computed by the collector against 631.7bn total imports.
- 2024 export shares by partner: not found. Only 2024 import values, 2024 balances and 2024 Russia/HK exports are included.
- Semiconductor destination shares: official release table covers Jan 1-Dec 25 only and omits Taiwan and Hong Kong. Shares come from news reports of KITA/MOTIE/BOK data (secondary).
- Semiconductor export total differs by source (173.4bn MOTIE vs 175.3bn in one news article).
- Semiconductor import top source country: reports conflict (Taiwan vs China). Unresolved.
- Semiconductor equipment imports by source country (Japan/US/Netherlands): not found.
- Official dependency ratios for specific materials (HF, photoresist, etc.): not found. The ~20% equipment localization figure has no named source.
- Critical minerals (lithium, nickel, cobalt, graphite, rare earths, magnesium): no KOMIR/KITA/customs table was opened. Only news-quoted China shares (graphite 98, manganese 84, lithium 81, rare earths 80) with no source agency or year. Nickel, cobalt and magnesium have no figure.
- Rare-earth magnets: 94.7% (KITA via POSRI, year unknown) and 87.9% (2023 article, probably 2022 data). Not reconciled.
- US tariffs on Korean autos/steel under Section 232 as of Dec 2026: no opened source states the current rate. The Jan 2026 threat to raise autos to 25% has no confirmed outcome.
- Effective dates of the 2025 deal tariff cut and of the Special Act: not in opened sources. The Nov 2026 overcapacity Section 301 tariff date (Jan 2027) is only "expected".
- FTA coverage as a share of trade: no official figure found. Only 85% of world GDP and 23 FTAs (Jan 2025).
- Nov 2026 data comes from a news report, not the official release.
- Not reached: KOSIS, K-stat, UN Comtrade, BOK, USTR, Commerce pages directly. The CRS report was blocked (robots).
