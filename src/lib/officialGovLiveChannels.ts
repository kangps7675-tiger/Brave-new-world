/**
 * 정부·국가기관·국제기구 공식 YouTube 라이브 채널 카탈로그 (2026-12-27 검증).
 *
 * 필성 지시(2026-12-27): 「한국·일본 정부 발표도 유튜브 라이브로 보여주나」→「중국도 마찬가지」→
 * 「유럽연합까지」→「러시아도?」→「거기까지면 될 듯. 러시아는 공식 정부영상위주라..」
 *
 * 지키는 것
 *  - 채널 ID는 추측하지 않는다. 2026-12-27 KST에 채널 페이지 canonical(externalId)·RSS `<name>`·
 *    최신 영상 oEmbed `author_name`·`/channel/<id>/live` 페이지를 직접 열어 확인한 ID만 `verified`다.
 *    전체 검증 표와 근거 URL: docs/third-party/official-gov-live.md
 *  - 평소 UI 숨김: 자동 등장은 `VERIFIED_GOV_LIVE_CHANNELS`만 대상으로 한다. 이 배열에는
 *    `status === "verified"` 이면서 `alwaysOnLive === false`인 채널만 들어간다. 평소에는 어디에도 안 뜨고,
 *    `/live` 페이지에서 실제 LIVE가 확인될 때만 버튼·배너가 나타난다.
 *  - 24/7 상시 라이브(CGTN 「Watch CGTN LIVE 24/7」·UN 「UNTV 24/7」)는 채널은 검증됐지만 상시 채널이라
 *    `ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS`로 따로 뺀다. 자동 등장 목록에 넣으면 하루 종일 떠 있게 된다.
 *  - 없음·차단은 억지로 채우지 않는다: 중국 외교부·국방부는 공식 YouTube가 없고, 러시아 국방부 본채널은
 *    2022-04-30 이후 업로드가 끊겼으며, RT·Sputnik 같은 제재 국영 매체는 YouTube가 차단·삭제해 우회하지 않는다.
 *
 * 기존 `traderLiveTv.ts`(트레이더 창 8채널 + 중앙은행 5곳)와 독립 모듈이다. 연결할 때는 그쪽의
 * `/live` HTML 판별(`parseYoutubeChannelLiveHtml`)과 oEmbed 이름 대조(`oEmbedAuthorMatchesChannel`)를
 * 그대로 쓰면 된다 — `VERIFIED_GOV_LIVE_CHANNELS`만 폴링해 `live`로 확인된 채널만 노출.
 */

/** 검증 기준일(KST). 이 날짜에 위 근거 페이지를 직접 확인했다. */
export const GOV_LIVE_CHANNELS_VERIFIED_ON = "2026-12-27";

/** 국가·기구 코드 */
export type GovLiveOrgCode = "KR" | "US" | "JP" | "CN" | "EU" | "UN" | "NATO" | "RU";

/** 채널 성격 */
export type GovLiveChannelRole = "head-of-state" | "foreign" | "defense" | "government" | "intl";

/** verified = 채널 신원을 공식 근거로 확인. unavailable_or_blocked = 확인 불가·사실상 중단·검증 보류 */
export type GovLiveChannelStatus = "verified" | "unavailable_or_blocked";

export type GovLiveChannel = {
  /** 앱 안에서 쓰는 짧은 id */
  id: string;
  /** 국가/기구 코드 (KR·US·JP·CN·EU·UN·NATO·RU) */
  orgCode: GovLiveOrgCode;
  labelKo: string;
  labelEn: string;
  role: GovLiveChannelRole;
  /** YouTube 채널 ID (UC… 24자) */
  youtubeChannelId: string;
  /** 공식 핸들 (@…) */
  handle: string;
  /** YouTube에 실제로 표시되는 채널 이름 (RSS <name>·oEmbed author_name과 일치 — oEmbed 이름 대조용) */
  youtubeTitle: string;
  /** 실측 확인한 채널 주소 (https://www.youtube.com/channel/<id>) */
  verifiedUrl: string;
  /** 이 채널이 언제 LIVE로 뜨는지 + 2026-12-27 확인 상태 */
  liveCheckNote: string;
  status: GovLiveChannelStatus;
  /** true = 24/7 상시 라이브. 「실제 LIVE일 때만 자동 등장」 목록에서 제외한다 */
  alwaysOnLive: boolean;
};

/**
 * 전체 감사 목록 — 검증된 채널 + 확인 불가/중단/보류 채널.
 * UI는 이 배열이 아니라 아래 `VERIFIED_GOV_LIVE_CHANNELS`만 쓴다.
 */
export const ALL_GOV_LIVE_CHANNEL_AUDIT: readonly GovLiveChannel[] = [
  /* ── 한국 (KR) ─────────────────────────────────────────── */
  {
    id: "kr-ktv",
    orgCode: "KR",
    labelKo: "KTV 국민방송",
    labelEn: "KTV (Korea Policy Broadcasting)",
    youtubeTitle: "KTV 국민방송",
    role: "government",
    youtubeChannelId: "UCIMOytYIzaUpoAM2bpT4JZQ",
    handle: "@KTV_korea",
    verifiedUrl: "https://www.youtube.com/channel/UCIMOytYIzaUpoAM2bpT4JZQ",
    liveCheckNote:
      "한국정책방송원(KTV) 공식 채널(ktv.go.kr 연혁에 2012-01-25 유튜브 채널 개설, 2026-11-25 보도자료가 @KTV_korea 링크). 국무회의·정부 브리핑·국가행사 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "kr-mnd",
    orgCode: "KR",
    labelKo: "대한민국 국방부",
    labelEn: "ROK Ministry of National Defense",
    youtubeTitle: "국방부 - ROK Ministry of National Defense",
    role: "defense",
    youtubeChannelId: "UCoreZRRtVpu521wZNJWfUqQ",
    handle: "@ROK_MND",
    verifiedUrl: "https://www.youtube.com/channel/UCoreZRRtVpu521wZNJWfUqQ",
    liveCheckNote:
      "국방부 공식 유튜브(정부24 기관정보에 유튜브 링크, 채널 소개 '대한민국 국방부 유튜브 공식 채널입니다'). 장관·대변인 브리핑과 행사 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "kr-mofa",
    orgCode: "KR",
    labelKo: "대한민국 외교부",
    labelEn: "Ministry of Foreign Affairs, Republic of Korea",
    youtubeTitle: "외교부 Ministry of Foreign Affairs, Korea",
    role: "foreign",
    youtubeChannelId: "UCwRFj9gC3meixU8fqKJdgxA",
    handle: "@MOFAKorea",
    verifiedUrl: "https://www.youtube.com/channel/UCwRFj9gC3meixU8fqKJdgxA",
    liveCheckNote:
      "외교부 공식 채널(외교부 공식 링크 모음 litt.ly/mofa_kr에서 같은 채널 주소 확인). 브리핑·장관 발표 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },

  /* ── 미국 (US) ─────────────────────────────────────────── */
  {
    id: "us-whitehouse",
    orgCode: "US",
    labelKo: "미국 백악관",
    labelEn: "The White House",
    youtubeTitle: "The White House",
    role: "head-of-state",
    youtubeChannelId: "UCYxRlFDqcWM4y7FfpiAN3KQ",
    handle: "@WhiteHouse",
    verifiedUrl: "https://www.youtube.com/channel/UCYxRlFDqcWM4y7FfpiAN3KQ",
    liveCheckNote:
      "백악관 공식 채널('Official White House YouTube channel'). 대통령 발표·기자회견 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "us-state",
    orgCode: "US",
    labelKo: "미국 국무부",
    labelEn: "U.S. Department of State",
    youtubeTitle: "U.S. Department of State",
    role: "foreign",
    youtubeChannelId: "UC6ZhpmNnLxlOYipqh8wbM3A",
    handle: "@StateDept",
    verifiedUrl: "https://www.youtube.com/channel/UC6ZhpmNnLxlOYipqh8wbM3A",
    liveCheckNote:
      "국무부 공식 채널(state.gov/social/ 공식 소셜 목록에 YouTube 등재). 장관 발언·브리핑 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "us-dow",
    orgCode: "US",
    labelKo: "미국 전쟁부(구 국방부)",
    labelEn: "U.S. Department of War",
    youtubeTitle: "Department of War",
    role: "defense",
    youtubeChannelId: "UCpuofAxlrUAgnu7QEwKQwxw",
    handle: "@DeptofWar",
    verifiedUrl: "https://www.youtube.com/channel/UCpuofAxlrUAgnu7QEwKQwxw",
    liveCheckNote:
      "2025년 국방부→전쟁부 개명 뒤 공식 채널은 @DeptofWar(war.gov). 구 @DeptofDefense는 404 — 기자회견·행사 생중계 때만 LIVE, 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },

  /* ── 일본 (JP) ─────────────────────────────────────────── */
  {
    id: "jp-kantei",
    orgCode: "JP",
    labelKo: "일본 내각총리대신 관저(간테이)",
    labelEn: "Prime Minister's Office of Japan (Kantei)",
    youtubeTitle: "首相官邸",
    role: "head-of-state",
    youtubeChannelId: "UCogK43-0HpBQXPahOswXJ0g",
    handle: "@kanteijp",
    verifiedUrl: "https://www.youtube.com/channel/UCogK43-0HpBQXPahOswXJ0g",
    liveCheckNote:
      "首相官邸 공식 채널(kantei.go.jp SNS 목록의 YouTube 링크 youtube.com/user/kanteijp → 같은 채널 ID). 총리 메시지·기자회견 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "jp-mod",
    orgCode: "JP",
    labelKo: "일본 방위성·자위대",
    labelEn: "Japan Ministry of Defense / JSDF (modchannel)",
    youtubeTitle: "防衛省・自衛隊公式動画チャンネル【modchannel】",
    role: "defense",
    youtubeChannelId: "UCNkXIXWbjb6EzW-XK6gL6dQ",
    handle: "@modchannel",
    verifiedUrl: "https://www.youtube.com/channel/UCNkXIXWbjb6EzW-XK6gL6dQ",
    liveCheckNote:
      "방위성 공식 동영상 채널(mod.go.jp 공식 SNS 목록에 modchannel). 방위대신 기자회견(최근 2026-12-25) 등 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "jp-mofa",
    orgCode: "JP",
    labelKo: "일본 외무성",
    labelEn: "Ministry of Foreign Affairs of Japan",
    youtubeTitle: "外務省 / MOFA",
    role: "foreign",
    youtubeChannelId: "UCooFm-JPL0IcKDk1g3B2Zow",
    handle: "@mofachannel",
    verifiedUrl: "https://www.youtube.com/channel/UCooFm-JPL0IcKDk1g3B2Zow",
    liveCheckNote:
      "외무성 공식 채널(mofa.go.jp 공식 SNS 목록의 '外務省 / MOFA'). 외무대신 기자회견·발표 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },

  /* ── 유럽연합 (EU) ─────────────────────────────────────── */
  {
    id: "eu-commission",
    orgCode: "EU",
    labelKo: "유럽연합 집행위원회",
    labelEn: "European Commission",
    youtubeTitle: "European Commission",
    role: "government",
    youtubeChannelId: "UCMPaviJxybo1RTdzvYcU91A",
    handle: "@EuropeanCommission",
    verifiedUrl: "https://www.youtube.com/channel/UCMPaviJxybo1RTdzvYcU91A",
    liveCheckNote:
      "집행위 공식 채널(채널 소개에 'This is the official channel of the European Commission - commission.europa.eu'). 기자회견·정책 발표 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "eu-council",
    orgCode: "EU",
    labelKo: "유럽연합 이사회(유럽이사회 포함)",
    labelEn: "Council of the EU (and European Council)",
    youtubeTitle: "Council of the EU",
    role: "government",
    youtubeChannelId: "UCLPG_xkgSWeWnOhBsi-jxCA",
    handle: "@eucouncil",
    verifiedUrl: "https://www.youtube.com/channel/UCLPG_xkgSWeWnOhBsi-jxCA",
    liveCheckNote:
      "Consilium(consilium.europa.eu)의 이사회·유럽이사회 공용 공식 채널('We are the YouTube channel of the European Council and the Council of the EU'). 정상회의·이사회 발표 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },

  /* ── 국제기구 ───────────────────────────────────────────── */
  {
    id: "nato",
    orgCode: "NATO",
    labelKo: "나토(북대서양조약기구)",
    labelEn: "NATO (North Atlantic Treaty Organization)",
    youtubeTitle: "NATO",
    role: "intl",
    youtubeChannelId: "UCHlEaKbepQ_S9iIoZPKVQew",
    handle: "@NATO",
    verifiedUrl: "https://www.youtube.com/channel/UCHlEaKbepQ_S9iIoZPKVQew",
    liveCheckNote:
      "나토 공식 채널('This is the official YouTube channel of NATO'). 정상회의·장관회의·기자회견 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "un",
    orgCode: "UN",
    labelKo: "유엔(국제연합)",
    labelEn: "United Nations",
    youtubeTitle: "United Nations",
    role: "intl",
    youtubeChannelId: "UC5O114-PQNYkurlTg6hekZw",
    handle: "@unitednations",
    verifiedUrl: "https://www.youtube.com/channel/UC5O114-PQNYkurlTg6hekZw",
    liveCheckNote:
      "유엔 공식 글로벌 채널의 UNTV 24/7 상시 라이브(「United Nations - LIVE」, 2025-08-26 시작). 상시 채널이라 평소 자동 등장 목록에서 제외 — 2026-12-27 확인 시 LIVE.",
    status: "verified",
    alwaysOnLive: true,
  },

  /* ── 중국 (CN) ─────────────────────────────────────────── */
  {
    id: "cn-cgtn",
    orgCode: "CN",
    labelKo: "CGTN (중국 국영 국제방송)",
    labelEn: "CGTN (China Global Television Network)",
    youtubeTitle: "CGTN",
    role: "government",
    youtubeChannelId: "UCgrNz-aDmcr2uuto8_DL2jg",
    handle: "@cgtn",
    verifiedUrl: "https://www.youtube.com/channel/UCgrNz-aDmcr2uuto8_DL2jg",
    liveCheckNote:
      "중국미디어그룹(CMG) 국영 방송 — 정부 기관 채널이 아니고 「Watch CGTN LIVE 24/7」(2026-08-13 시작) 상시 라이브라 평소 자동 등장 목록에서 제외 — 2026-12-27 확인 시 LIVE.",
    status: "verified",
    alwaysOnLive: true,
  },
  {
    id: "cn-mil-bugle",
    orgCode: "CN",
    labelKo: "중국군 공식 보도 계정 中国军号",
    labelEn: "China Military Bugle (official PLA press account)",
    youtubeTitle: "China Military Bugle",
    role: "defense",
    youtubeChannelId: "UCezGO8Hbsdfk8cW1jRbLrYg",
    handle: "@ChinaMilBugle",
    verifiedUrl: "https://www.youtube.com/channel/UCezGO8Hbsdfk8cW1jRbLrYg",
    liveCheckNote:
      "중국군 공식 대외 보도 계정(中国军号·해방군신문전파중심, 2024-09 개설 뒤 YouTube로 확대 — 국방부 자체 유튜브는 없음). 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "cn-mfa-spokesperson",
    orgCode: "CN",
    labelKo: "중국 외교부 대변인실(미확인)",
    labelEn: "CHINA MFA Spokesperson (unconfirmed)",
    youtubeTitle: "CHINA MFA Spokesperson 中国外交部发言人",
    role: "foreign",
    youtubeChannelId: "UCZflnMvKRR0P_7jV9cYbxbg",
    handle: "@spokespersonchn2231",
    verifiedUrl: "https://www.youtube.com/channel/UCZflnMvKRR0P_7jV9cYbxbg",
    liveCheckNote:
      "2020-02-16 개설 — 같은 달 2020-02-20 'SpokespersonCHN 发言人办公室' 개설 보도와 시기가 맞지만, 외교부 공식 '外交新媒体' 목록에 YouTube가 없어 검증 보류. 자동 등장 목록에서 제외.",
    status: "unavailable_or_blocked",
    alwaysOnLive: false,
  },

  /* ── 러시아 (RU) ───────────────────────────────────────── */
  {
    id: "ru-kremlin",
    orgCode: "RU",
    labelKo: "러시아 대통령실(크렘린)",
    labelEn: "President of Russia / Kremlin",
    youtubeTitle: "kremlin",
    role: "head-of-state",
    youtubeChannelId: "UCZkiUDyOBtkaTWGRfGnKaHw",
    handle: "@kremlin",
    verifiedUrl: "https://www.youtube.com/channel/UCZkiUDyOBtkaTWGRfGnKaHw",
    liveCheckNote:
      "크렘린 공식 채널(kremlin.ru가 youtube.com/user/kremlin을 공식 채널로 링크 → 같은 채널 ID). 연설·회의 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "ru-mfa",
    orgCode: "RU",
    labelKo: "러시아 외무부",
    labelEn: "Ministry of Foreign Affairs of Russia",
    youtubeTitle: "Ministry of Foreign Affairs of Russia",
    role: "foreign",
    youtubeChannelId: "UCrVo0BXjIUlZ-YylYF8oNxg",
    handle: "@midrftube",
    verifiedUrl: "https://www.youtube.com/channel/UCrVo0BXjIUlZ-YylYF8oNxg",
    liveCheckNote:
      "러시아 외무부 공식 채널(채널 소개가 mid.ru 소셜 계정 안내를 가리킴). 라브로프 발언·브리핑(최근 2026-12-25) 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "ru-gov",
    orgCode: "RU",
    labelKo: "러시아 정부",
    labelEn: "Government of Russia",
    youtubeTitle: "Правительство России",
    role: "government",
    youtubeChannelId: "UCYU2x_Ou168vbWcgH0c8t-g",
    handle: "@pravitelstvoRF",
    verifiedUrl: "https://www.youtube.com/channel/UCYU2x_Ou168vbWcgH0c8t-g",
    liveCheckNote:
      "러시아 정부 공식 채널(government.ru가 youtube.com/user/pravitelstvoRF를 링크 → 같은 채널 ID). 회의·발표 생중계 때만 LIVE — 2026-12-27 확인 시 오프라인.",
    status: "verified",
    alwaysOnLive: false,
  },
  {
    id: "ru-mod",
    orgCode: "RU",
    labelKo: "러시아 국방부",
    labelEn: "Ministry of Defence of the Russian Federation",
    youtubeTitle: "Минобороны России",
    role: "defense",
    youtubeChannelId: "UCQGqX5Ndpm4snE0NTjyOJnA",
    handle: "@МинобороныРоссии-с5п",
    verifiedUrl: "https://www.youtube.com/channel/UCQGqX5Ndpm4snE0NTjyOJnA",
    liveCheckNote:
      "공식 채널이지만 마지막 업로드가 2022-04-30(「Остаемся всегда на связи!」) — 2022년 4월 이후 업로드가 없어 사실상 휴면. 라이브 확인 대상에서 제외.",
    status: "unavailable_or_blocked",
    alwaysOnLive: false,
  },
  {
    id: "ru-mod-en",
    orgCode: "RU",
    labelKo: "러시아 국방부 영문(미확인)",
    labelEn: "Ministry of Defense of Russia (EN, unconfirmed)",
    youtubeTitle: "Ministry of Defense of Russia",
    role: "defense",
    youtubeChannelId: "UChU7L1z1hlJFRQ0KEcDpcSw",
    handle: "@MinistryofDefenseofRussia",
    verifiedUrl: "https://www.youtube.com/channel/UChU7L1z1hlJFRQ0KEcDpcSw",
    liveCheckNote:
      "영문 채널(구독 510명·영상 144개, 2013-03-25 개설, 최근 업로드 2026-11-24) — 공식 사이트·공식 명단에서 연결을 확인하지 못해 검증 보류. 자동 등장 목록에서 제외.",
    status: "unavailable_or_blocked",
    alwaysOnLive: false,
  },
];

/** 「실제 LIVE일 때만 자동 등장」할 채널 — status=verified 이고 alwaysOnLive=false 인 것만. */
export const VERIFIED_GOV_LIVE_CHANNELS: readonly GovLiveChannel[] = ALL_GOV_LIVE_CHANNEL_AUDIT.filter(
  (channel) => channel.status === "verified" && !channel.alwaysOnLive,
);

/** 검증됐지만 24/7 상시 라이브라 자동 등장에서 빼는 채널 (CGTN·UN). 사용자가 직접 켤 때만 쓴다. */
export const ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS: readonly GovLiveChannel[] = ALL_GOV_LIVE_CHANNEL_AUDIT.filter(
  (channel) => channel.status === "verified" && channel.alwaysOnLive,
);

export function govLiveChannelById(id: string | null | undefined): GovLiveChannel | null {
  if (!id) return null;
  return ALL_GOV_LIVE_CHANNEL_AUDIT.find((channel) => channel.id === id) ?? null;
}

export function govLiveChannelsByOrg(orgCode: GovLiveOrgCode): readonly GovLiveChannel[] {
  return ALL_GOV_LIVE_CHANNEL_AUDIT.filter((channel) => channel.orgCode === orgCode);
}

/** 라이브 여부를 확인할 페이지 — `/live`에 지금 라이브가 떠 있을 때만 그 videoId를 임베드한다. */
export function govLiveChannelPageUrl(channel: Pick<GovLiveChannel, "youtubeChannelId">): string {
  return `https://www.youtube.com/channel/${encodeURIComponent(channel.youtubeChannelId)}/live`;
}

/** 자동 등장 대상인가 (검증됨 + 상시 라이브 아님) */
export function isAutoLiveGovChannel(channel: Pick<GovLiveChannel, "status" | "alwaysOnLive">): boolean {
  return channel.status === "verified" && !channel.alwaysOnLive;
}
