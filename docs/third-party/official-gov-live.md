# 정부·국가기관·국제기구 공식 YouTube 라이브 — 채널 검증 (2026-12-27)

> 요청(2026-12-27, 필성): 「한국이나 일본 정부 발표도 보여주나」→「유튜브 라이브 말야. 중국도 마찬가지」→「유럽연합까지」→「러시아도?」→「거기까지면 될 듯. 러시아는 공식 정부영상위주라..」
> 상태: **채널 카탈로그·검증까지.** 코드는 `src/lib/officialGovLiveChannels.ts`(독립 모듈). UI 연결은 머지 뒤 이 목록을 트레이더 창 LIVE 폴러에 붙이면 된다.

## 원칙

- **채널 ID는 추측하지 않는다.** 2026-12-27 19:11~19:22 KST에 아래 네 가지를 직접 열어 확인한 ID만 `verified`로 둔다.
  1. 채널 페이지 `<link rel="canonical">` · `externalId` (`https://www.youtube.com/channel/UC…`)
  2. RSS `https://www.youtube.com/feeds/videos.xml?channel_id=UC…`의 `<name>`
  3. 최신 영상 `oembed`의 `author_name` (채널 이름과 일치하는지)
  4. `https://www.youtube.com/channel/UC…/live` 페이지의 라이브 상태(「watching now」 + `"isLive":true`)
- **평소 UI 숨김.** `VERIFIED_GOV_LIVE_CHANNELS`(16개)만 폴링·자동 등장 대상이다. 평소에는 버튼·배너가 없고, `/live`에서 실제 LIVE가 확인될 때만 등장한다.
- **24/7 상시 라이브는 자동 등장에서 뺀다.** CGTN·UN은 채널은 검증됐지만 하루 종일 LIVE라 `ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS`로 분리한다.
- **없음·차단·중단은 억지로 채우지 않는다.** 중국 외교부·국방부는 공식 YouTube가 없고, 러시아 국방부 본채널은 2022-04-30 이후 업로드가 끊겼다. RT·Sputnik 같은 제재 국영 매체는 YouTube가 차단·삭제했으며 우회 채널을 만들지 않는다.

## 1. 검증 완료 — LIVE일 때만 자동 등장 (`VERIFIED_GOV_LIVE_CHANNELS`, 16개)

| 코드 | 기관 (역할) | 채널 (핸들) | 채널 ID | 구독자 | 최근 업로드 (KST) | 12-27 19시 | 공식 근거 |
|---|---|---|---|---|---|---|---|
| KR | KTV 국민방송 (government) | KTV 국민방송 `@KTV_korea` | `UCIMOytYIzaUpoAM2bpT4JZQ` | 668K | 2026-12-27 19:00 | 오프라인 | [ktv.go.kr 연혁 — 2012-01-25 유튜브 채널 개설](https://www.ktv.go.kr/introduce/history), [2026-11-25 보도자료(@KTV_korea 링크)](https://www.ktv.go.kr/ktvnews/press/view?board_num=201759) |
| KR | 대한민국 국방부 (defense) | 국방부 - ROK Ministry of National Defense `@ROK_MND` | `UCoreZRRtVpu521wZNJWfUqQ` | 143K | 2026-12-24 18:31 | 오프라인 | [정부24 국방부 기관정보 — 유튜브 링크](https://www.gov.kr/portal/orgInfo/1290000), 채널 소개 "대한민국 국방부 유튜브 공식 채널입니다" |
| KR | 대한민국 외교부 (foreign) | 외교부 Ministry of Foreign Affairs, Korea `@MOFAKorea` | `UCwRFj9gC3meixU8fqKJdgxA` | 105K | 2026-12-24 18:52 | 오프라인 | [외교부 공식 링크 모음 litt.ly/mofa_kr](https://litt.ly/mofa_kr), [공공데이터포털 외교부 유튜브 채널 정보](https://www.data.go.kr/data/15141362/openapi.do) |
| US | 미국 백악관 (head-of-state) | The White House `@WhiteHouse` | `UCYxRlFDqcWM4y7FfpiAN3KQ` | 3.36M | 2026-12-27 02:45 | 오프라인 | [youtube.com/@WhiteHouse](https://www.youtube.com/@WhiteHouse) — 채널 소개 "Official White House YouTube channel." |
| US | 미국 국무부 (foreign) | U.S. Department of State `@StateDept` | `UC6ZhpmNnLxlOYipqh8wbM3A` | 519K | 2026-12-25 23:00 | 오프라인 | [state.gov/social/ — 공식 소셜 목록에 YouTube](https://www.state.gov/social/) |
| US | 미국 전쟁부·구 국방부 (defense) | Department of War `@DeptofWar` | `UCpuofAxlrUAgnu7QEwKQwxw` | 356K | 2026-12-19 03:35 | 오프라인 | [war.gov](https://war.gov/) — 2025년 국방부→전쟁부 개명 뒤 공식 채널은 `@DeptofWar`. 구 `@DeptofDefense`는 404 |
| JP | 일본 내각총리대신 관저 (head-of-state) | 首相官邸 `@kanteijp` | `UCogK43-0HpBQXPahOswXJ0g` | 235K | 2026-12-25 20:04 | 오프라인 | [首相官邸SNS一覧 → youtube.com/user/kanteijp](https://www.kantei.go.jp/jp/headline/kantei_sns.html) (같은 채널 ID로 연결 확인) |
| JP | 일본 방위성·자위대 (defense) | 防衛省・自衛隊公式動画チャンネル【modchannel】 `@modchannel` | `UCNkXIXWbjb6EzW-XK6gL6dQ` | 105K | 2026-12-26 00:36 | 오프라인 | [防衛省 公式SNS一覧 — modchannel](https://www.mod.go.jp/j/press/net/index.html), [防衛省動画チャンネル](https://www.mod.go.jp/j/press/movie/index.html) |
| JP | 일본 외무성 (foreign) | 外務省 / MOFA `@mofachannel` | `UCooFm-JPL0IcKDk1g3B2Zow` | 173K | 2026-12-25 12:47 | 오프라인 | [外務省 ソーシャルメディア一覧 — 「外務省 / MOFA」](https://www.mofa.go.jp/mofaj/annai/sns/list_jp.html) |
| EU | 유럽연합 집행위원회 (government) | European Commission `@EuropeanCommission` | `UCMPaviJxybo1RTdzvYcU91A` | 592K | 2026-12-23 22:15 | 오프라인 | 채널 소개 "This is the official channel of the European Commission - https://commission.europa.eu/index_en" |
| EU | 유럽연합 이사회·유럽이사회 (government) | Council of the EU `@eucouncil` | `UCLPG_xkgSWeWnOhBsi-jxCA` | 38.2K | 2026-12-23 22:00 | 오프라인 | [consilium.europa.eu](https://www.consilium.europa.eu/) — 채널 소개 "We are the YouTube channel of the European Council and the Council of the EU" |
| NATO | 나토·북대서양조약기구 (intl) | NATO `@NATO` | `UCHlEaKbepQ_S9iIoZPKVQew` | 549K | 2026-12-25 18:05 | 오프라인 | [nato.int](https://www.nato.int/) — 채널 소개 "This is the official YouTube channel of NATO" |
| CN | 중국군 공식 보도 계정 中国军号 (defense) | China Military Bugle `@ChinaMilBugle` | `UCezGO8Hbsdfk8cW1jRbLrYg` | 8.82K | 2026-12-26 00:28 | 오프라인 | [China Military(중국군 공식 사이트) 2025-11-17 — X 개설 후 Facebook·Instagram·YouTube로 확대](http://eng.chinamil.com.cn/2025xb/H_251454/L_251456/16422394.html), [China Daily 2025-12-08](https://cn.chinadaily.com.cn/a/202512/08/WS6936aa36a310942cc49959b9.html) |
| RU | 러시아 대통령실·크렘린 (head-of-state) | kremlin `@kremlin` | `UCZkiUDyOBtkaTWGRfGnKaHw` | 423K | 2026-12-25 22:27 | 오프라인 | [en.kremlin.ru/about — YouTube Channel(youtube.com/user/kremlin)](http://en.kremlin.ru/about) (같은 채널 ID로 연결 확인) |
| RU | 러시아 외무부 (foreign) | Ministry of Foreign Affairs of Russia `@midrftube` | `UCrVo0BXjIUlZ-YylYF8oNxg` | 455K | 2026-12-26 04:49 | 오프라인 | [mid.ru 소셜 계정 안내](https://www.mid.ru/ru/press_service/social_accounts/?lang-center=ru), 채널 소개 "official You Tube channel of the Russian Foreign Ministry" |
| RU | 러시아 정부 (government) | Правительство России `@pravitelstvoRF` | `UCYU2x_Ou168vbWcgH0c8t-g` | 50.4K | 2026-12-26 01:13 | 오프라인 | [government.ru 영상 페이지 — youtube.com/user/pravitelstvoRF](http://government.ru/videos/) (같은 채널 ID로 연결 확인) |

## 2. 검증 완료지만 24/7 상시 라이브 — 자동 등장 제외 (`ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS`, 2개)

| 코드 | 채널 (핸들) | 채널 ID | 구독자 | LIVE 내용 | 확인 결과 | 비고 |
|---|---|---|---|---|---|---|
| CN | CGTN `@cgtn` | `UCgrNz-aDmcr2uuto8_DL2jg` | 10.4M | 「🔴 Watch CGTN LIVE 24/7」 (2026-08-13 시작) | 12-27 19시 LIVE | 중국미디어그룹(CMG) 국영 방송 — **정부 기관 채널이 아니다.** 상시 채널이라 평소 자동 등장 목록에서 제외 |
| UN | United Nations `@unitednations` | `UC5O114-PQNYkurlTg6hekZw` | 3.4M | 「United Nations - LIVE」 UNTV 24/7 Channel (2025-08-26 시작) | 12-27 19시 LIVE | 유엔 공식 글로벌 채널. 상시 채널이라 평소 자동 등장 목록에서 제외 |

## 3. 없음 · 차단 · 보류 (코드 카탈로그에는 `unavailable_or_blocked` 또는 문서 기록만)

| 대상 | 결과 | 근거 · URL |
|---|---|---|
| 중국 외교부(정부 기관) 공식 YouTube | **없음** | [mfa.gov.cn 「外交新媒体」](https://www.mfa.gov.cn/web/xglj/wjxmt/) — 微信·微博·外交部发言人办公室 계열(微博·微信·抖音·快手·哔哩哔哩·小红书)만 있고 YouTube 없음 |
| 중국 국방부 공식 YouTube | **없음** | 「国防部发布」는 2024-08-29 抖音·快手만 개설([mod.gov.cn](http://www.mod.gov.cn/gfbw/qwfb/16334340.html)). 2025-12-08 국방부 공식 해외 계정은 X(`@MND_China`)뿐([eng.mod.gov.cn](http://eng.mod.gov.cn/2025xb/N/T/16426031.html)) |
| 중국 외교부 대변인 채널 `@spokespersonchn2231` (`UCZflnMvKRR0P_7jV9cYbxbg`) | **보류(미확인)** → `cn-mfa-spokesperson`, `unavailable_or_blocked` | 2020-02-16 개설. 같은 달 2020-02-20 대만 매체들의 「SpokespersonCHN 发言人办公室」 개설 보도와 시기가 맞지만([FTV](https://www.ftvnews.com.tw/news/detail/2020220W0078)), 외교부 공식 「外交新媒体」 목록에 YouTube가 없고 채널 소개도 비어 있어 검증 보류 |
| 중국 해군 `@China_Navy` (YouTube) | **미확인 · 404** | 2025-03-31 X·YouTube 개설 보도([China Daily](https://www.chinadaily.com.cn/a/202503/31/WS67eab97aa3101d4e4dc2be82.html)). 2026-12-27 `youtube.com/@China_Navy` 404. X 계정은 2026-10에도 활동([USNI News](https://news.usni.org/2026/10/09/usni-news-western-pacific-pulse-oct-9-2026)) — YouTube 채널은 찾지 못함 |
| 러시아 국방부 본채널 `@МинобороныРоссии-с5п` (`UCQGqX5Ndpm4snE0NTjyOJnA`) | **사실상 중단** → `ru-mod`, `unavailable_or_blocked` | 공식 채널(구독 1.12M·영상 5,264개)이지만 마지막 업로드가 **2022-04-30** 「Остаемся всегда на связи!」 — 이후 업로드 0 |
| 러시아 국방부 영문 `@MinistryofDefenseofRussia` (`UChU7L1z1hlJFRQ0KEcDpcSw`) | **보류(미확인)** → `ru-mod-en`, `unavailable_or_blocked` | 구독 510명·영상 144개, 2013-03-25 개설, 최근 업로드 2026-11-24. 소개에 mil.ru·t.me/mod_russia·rutube 공식 링크가 있지만 공식 사이트·공식 명단에서 연결을 확인하지 못함 |
| RT (Russia Today) | **차단 · 채널 없음** | `@RTnews`·`@RussiaToday`·`@RT_com`·`/user/RussiaToday`·`/user/RTnews` 모두 404. 2022년 침공 이후 YouTube가 RT·Sputnik 등 러시아 국영 매체 채널 차단([Internet Policy Review 2023](https://policyreview.info/articles/analysis/platform-policy-audit-of-actions-against-russias-state-media)); 2024년에도 RT 우회 채널 삭제·950여 채널/400만 영상 차단([RND 2024-03-07](https://www.rnd.de/politik/youtube-und-tiktok-sperren-weitere-accounts-russischer-staatsmedien-IHSHEIQWWVCQJOLAZO766N7HN4.html)). **우회 채널을 만들지 않는다** |
| Sputnik | **차단 · 채널 없음** | `@Sputnik` 404. `@SputnikNews`·`/user/SputnikNews`는 무관한 개인 채널(Семен Артеменко)로 바뀜. 위와 같은 이유로 우회하지 않는다 |

> `@RT`는 자동차 채널(Road & Track Videos), `@ChinaNavy`·`@ChineseNavy`는 개인·게임 채널 — 이름이 비슷한 무관 채널이니 절대 ID를 주워 쓰지 말 것.

## 4. 구현 메모 (`src/lib/officialGovLiveChannels.ts`)

- 필드: `{ id, orgCode, labelKo, labelEn, youtubeTitle, role, youtubeChannelId, handle, verifiedUrl, liveCheckNote, status, alwaysOnLive }`
  - `orgCode`: `KR | US | JP | CN | EU | UN | NATO | RU` · `role`: `head-of-state | foreign | defense | government | intl`
  - `youtubeTitle`: YouTube에 실제 표시되는 채널 이름(RSS `<name>`·oEmbed `author_name`과 일치) — oEmbed 이름 대조용
  - `alwaysOnLive`: 24/7 상시 라이브 여부. `true`면 자동 등장 목록에서 빠진다
- export: `VERIFIED_GOV_LIVE_CHANNELS`(16) · `ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS`(2) · `ALL_GOV_LIVE_CHANNEL_AUDIT`(21) · `govLiveChannelById()` · `govLiveChannelsByOrg()` · `govLiveChannelPageUrl(channel)` → `https://www.youtube.com/channel/<id>/live` · `isAutoLiveGovChannel(channel)`
- 머지 후 연결: `VERIFIED_GOV_LIVE_CHANNELS`만 기존 트레이더 창 LIVE 폴러와 같은 방식(5분 주기)으로 `/channel/<id>/live` HTML을 읽어, `parseYoutubeChannelLiveHtml`이 `live:true`를 돌려줄 때만 스위처 버튼/배너를 그린다. 오프라인이면 버튼 자체를 그리지 않는다(평소 숨김). `live:false`를 다른 영상으로 대체하지 말 것.
- 연결 완료(2026-12-27): `traderLiveTv.ts`의 `GOVERNMENT_LIVE_EVENT_CHANNELS`(16) → `OFFICIAL_LIVE_AUTO_CHANNELS`(중앙은행 5 + 정부기관 16 = 21) → `/api/trader-live?batch=official-live`(동시 6곳 · 8초 예산 · `s-maxage=300, stale-while-revalidate=120`) → `useTraderLiveTv`의 5분 폴링. LIVE 확인 채널만 `● KTV LIVE` 처럼 스위처에 나타나고 방송 ON이면 `shouldAutoExpandBroadcast`로 자동 확대한다. 24/7 상시(CGTN·UN)는 이 목록에 넣지 않는다.
- oEmbed 이름 대조: `oEmbedAuthorMatchesChannel(authorName, { authorName: channel.youtubeTitle })` (기존 `traderLiveTv.ts`의 정규화 비교가 그대로 맞는다 — 예: `국방부 - ROK Ministry of National Defense`, `外務省 / MOFA`).
- 임베드 URL은 기존 `liveTvEmbedUrl(videoId)`를 재사용한다(이 모듈은 데이터·URL만 제공).

## 5. 한계 · 확인 시 주의

- 라이브 판정은 호출 시점의 `/live` HTML 구조에 의존한다(「watching now」 + `"isLive":true` + `videoPrimaryInfoRenderer`). YouTube가 구조를 바꾸면 「확인 불가」로 두고 임베드하지 말 것.
- 구독자·최근 업로드 시각은 2026-12-27 19시 KST 실측값이다(시간이 지나면 변한다).
- 미국 국방부는 2025년 개명 뒤 `@DeptofDefense`가 404이고 `@DeptofWar`(같은 채널 ID `UCpuofAxlrUAgnu7QEwKQwxw`, 2007-09-06 개설)가 공식이다. 옛 핸들을 다시 넣지 말 것.
- 중국은 정부 기관(외교부·국방부)의 공식 YouTube 자체가 없다. YouTube에 있는 것은 국영 방송(CGTN, 24/7)과 중국군 공식 보도 계정(中国军号)뿐이다 — 「중국 정부 공식 라이브」로 표기하지 않는다.
- 러시아는 정부·크렘린·외무부 채널이 살아 있으나, 국방부 본채널은 2022-04부터 휴면이고 국영 매체(RT·Sputnik)는 차단 상태다.
- 공식 근거 링크들은 확인일(2026-12-27) 기준이며, 정부 기관 페이지 개편으로 주소가 바뀔 수 있다.
