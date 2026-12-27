import { describe, expect, it } from "vitest";
import {
  ALL_GOV_LIVE_CHANNEL_AUDIT,
  ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS,
  GOV_LIVE_CHANNELS_VERIFIED_ON,
  VERIFIED_GOV_LIVE_CHANNELS,
  govLiveChannelById,
  govLiveChannelPageUrl,
  govLiveChannelsByOrg,
  isAutoLiveGovChannel,
  type GovLiveChannel,
} from "@/lib/officialGovLiveChannels";

const ROLES = ["head-of-state", "foreign", "defense", "government", "intl"] as const;
const ORG_CODES = ["KR", "US", "JP", "CN", "EU", "UN", "NATO", "RU"] as const;

function autoListed(channel: GovLiveChannel): boolean {
  return VERIFIED_GOV_LIVE_CHANNELS.includes(channel);
}

describe("정부·국가기관 공식 LIVE 채널 카탈로그", () => {
  it("검증 기준일이 YYYY-MM-DD 형식이다", () => {
    expect(GOV_LIVE_CHANNELS_VERIFIED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("모든 채널 ID가 YouTube 채널 ID 형식(UC + 22자)이다", () => {
    for (const channel of ALL_GOV_LIVE_CHANNEL_AUDIT) {
      expect(channel.youtubeChannelId, channel.id).toMatch(/^UC[A-Za-z0-9_-]{22}$/);
    }
  });

  it("id·channelId·handle·youtubeTitle 중복이 0건이다", () => {
    const ids = ALL_GOV_LIVE_CHANNEL_AUDIT.map((c) => c.id);
    const channelIds = ALL_GOV_LIVE_CHANNEL_AUDIT.map((c) => c.youtubeChannelId);
    const handles = ALL_GOV_LIVE_CHANNEL_AUDIT.map((c) => c.handle.toLowerCase());
    const titles = ALL_GOV_LIVE_CHANNEL_AUDIT.map((c) => c.youtubeTitle);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(channelIds).size).toBe(channelIds.length);
    expect(new Set(handles).size).toBe(handles.length);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("verifiedUrl은 https이고 채널 ID와 정확히 맞는다", () => {
    for (const channel of ALL_GOV_LIVE_CHANNEL_AUDIT) {
      expect(channel.verifiedUrl, channel.id).toBe(
        `https://www.youtube.com/channel/${channel.youtubeChannelId}`,
      );
      expect(channel.verifiedUrl.startsWith("https://")).toBe(true);
      expect(channel.verifiedUrl).not.toMatch(/^http:\/\//);
    }
  });

  it("핸들·이름·설명·역할·코드에 빈 값이나 누락이 없다", () => {
    for (const channel of ALL_GOV_LIVE_CHANNEL_AUDIT) {
      for (const key of ["id", "labelKo", "labelEn", "youtubeTitle", "liveCheckNote"] as const) {
        expect(channel[key].trim().length, `${channel.id}.${key}`).toBeGreaterThan(0);
      }
      expect(channel.handle.startsWith("@"), channel.id).toBe(true);
      expect(channel.handle.length, channel.id).toBeGreaterThan(1);
      expect(channel.handle, channel.id).not.toMatch(/\s/);
      expect(ROLES).toContain(channel.role);
      expect(ORG_CODES).toContain(channel.orgCode);
      expect(["verified", "unavailable_or_blocked"]).toContain(channel.status);
      expect(typeof channel.alwaysOnLive).toBe("boolean");
    }
  });

  it("VERIFIED_GOV_LIVE_CHANNELS에는 verified이면서 상시 라이브가 아닌 채널만 들어간다", () => {
    expect(VERIFIED_GOV_LIVE_CHANNELS.length).toBeGreaterThan(0);
    for (const channel of VERIFIED_GOV_LIVE_CHANNELS) {
      expect(channel.status, channel.id).toBe("verified");
      expect(channel.alwaysOnLive, channel.id).toBe(false);
    }
    const expected = ALL_GOV_LIVE_CHANNEL_AUDIT.filter(
      (c) => c.status === "verified" && !c.alwaysOnLive,
    ).map((c) => c.id);
    expect(VERIFIED_GOV_LIVE_CHANNELS.map((c) => c.id)).toEqual(expected);
  });

  it("24/7 상시 라이브(CGTN·UN)는 자동 등장 목록이 아니라 ALWAYS_ON 쪽에만 있다", () => {
    const alwaysOn = ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS.map((c) => c.id).sort();
    expect(alwaysOn).toEqual(["cn-cgtn", "un"]);
    for (const channel of ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS) {
      expect(channel.status, channel.id).toBe("verified");
      expect(channel.alwaysOnLive, channel.id).toBe(true);
      expect(autoListed(channel), channel.id).toBe(false);
    }
    expect(VERIFIED_GOV_LIVE_CHANNELS.some((c) => c.alwaysOnLive)).toBe(false);
  });

  it("unavailable_or_blocked 채널은 자동 등장 목록에 없다", () => {
    const blocked = ALL_GOV_LIVE_CHANNEL_AUDIT.filter((c) => c.status === "unavailable_or_blocked");
    expect(blocked.map((c) => c.id).sort()).toEqual([
      "cn-mfa-spokesperson",
      "ru-mod",
      "ru-mod-en",
    ]);
    for (const channel of blocked) {
      expect(autoListed(channel), channel.id).toBe(false);
      expect(ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS.includes(channel), channel.id).toBe(false);
    }
  });

  it("감사 목록의 모든 채널은 자동 등장·상시·사용 안 함 중 하나로 정확히 나뉜다", () => {
    for (const channel of ALL_GOV_LIVE_CHANNEL_AUDIT) {
      const buckets = [
        autoListed(channel),
        ALWAYS_ON_VERIFIED_GOV_LIVE_CHANNELS.includes(channel),
        channel.status === "unavailable_or_blocked",
      ].filter(Boolean).length;
      expect(buckets, channel.id).toBe(1);
    }
  });

  it("국가별 핵심 공식 채널 ID를 고정한다 (회귀 방지)", () => {
    expect(govLiveChannelById("kr-ktv")).toMatchObject({
      orgCode: "KR",
      role: "government",
      youtubeChannelId: "UCIMOytYIzaUpoAM2bpT4JZQ",
      handle: "@KTV_korea",
      status: "verified",
    });
    expect(govLiveChannelById("kr-mnd")).toMatchObject({
      role: "defense",
      youtubeChannelId: "UCoreZRRtVpu521wZNJWfUqQ",
      handle: "@ROK_MND",
    });
    expect(govLiveChannelById("kr-mofa")).toMatchObject({
      role: "foreign",
      youtubeChannelId: "UCwRFj9gC3meixU8fqKJdgxA",
      handle: "@MOFAKorea",
    });
    expect(govLiveChannelById("us-whitehouse")).toMatchObject({
      orgCode: "US",
      role: "head-of-state",
      youtubeChannelId: "UCYxRlFDqcWM4y7FfpiAN3KQ",
      handle: "@WhiteHouse",
    });
    expect(govLiveChannelById("us-state")).toMatchObject({
      role: "foreign",
      youtubeChannelId: "UC6ZhpmNnLxlOYipqh8wbM3A",
      handle: "@StateDept",
    });
    expect(govLiveChannelById("us-dow")).toMatchObject({
      role: "defense",
      youtubeChannelId: "UCpuofAxlrUAgnu7QEwKQwxw",
      handle: "@DeptofWar",
    });
    expect(govLiveChannelById("jp-kantei")).toMatchObject({
      orgCode: "JP",
      role: "head-of-state",
      youtubeChannelId: "UCogK43-0HpBQXPahOswXJ0g",
      handle: "@kanteijp",
    });
    expect(govLiveChannelById("jp-mod")).toMatchObject({
      role: "defense",
      youtubeChannelId: "UCNkXIXWbjb6EzW-XK6gL6dQ",
      handle: "@modchannel",
    });
    expect(govLiveChannelById("jp-mofa")).toMatchObject({
      role: "foreign",
      youtubeChannelId: "UCooFm-JPL0IcKDk1g3B2Zow",
      handle: "@mofachannel",
    });
    expect(govLiveChannelById("eu-commission")).toMatchObject({
      orgCode: "EU",
      youtubeChannelId: "UCMPaviJxybo1RTdzvYcU91A",
      handle: "@EuropeanCommission",
    });
    expect(govLiveChannelById("eu-council")).toMatchObject({
      orgCode: "EU",
      youtubeChannelId: "UCLPG_xkgSWeWnOhBsi-jxCA",
      handle: "@eucouncil",
    });
    expect(govLiveChannelById("nato")).toMatchObject({
      orgCode: "NATO",
      role: "intl",
      youtubeChannelId: "UCHlEaKbepQ_S9iIoZPKVQew",
      handle: "@NATO",
    });
    expect(govLiveChannelById("un")).toMatchObject({
      orgCode: "UN",
      role: "intl",
      youtubeChannelId: "UC5O114-PQNYkurlTg6hekZw",
      handle: "@unitednations",
      alwaysOnLive: true,
    });
    expect(govLiveChannelById("cn-cgtn")).toMatchObject({
      orgCode: "CN",
      youtubeChannelId: "UCgrNz-aDmcr2uuto8_DL2jg",
      handle: "@cgtn",
      alwaysOnLive: true,
    });
    expect(govLiveChannelById("cn-mil-bugle")).toMatchObject({
      orgCode: "CN",
      role: "defense",
      youtubeChannelId: "UCezGO8Hbsdfk8cW1jRbLrYg",
      handle: "@ChinaMilBugle",
      status: "verified",
    });
    expect(govLiveChannelById("ru-kremlin")).toMatchObject({
      orgCode: "RU",
      role: "head-of-state",
      youtubeChannelId: "UCZkiUDyOBtkaTWGRfGnKaHw",
      handle: "@kremlin",
    });
    expect(govLiveChannelById("ru-mfa")).toMatchObject({
      role: "foreign",
      youtubeChannelId: "UCrVo0BXjIUlZ-YylYF8oNxg",
      handle: "@midrftube",
    });
    expect(govLiveChannelById("ru-gov")).toMatchObject({
      role: "government",
      youtubeChannelId: "UCYU2x_Ou168vbWcgH0c8t-g",
      handle: "@pravitelstvoRF",
    });
    expect(govLiveChannelById("ru-mod")?.status).toBe("unavailable_or_blocked");
    expect(govLiveChannelById("ru-mod-en")?.status).toBe("unavailable_or_blocked");
    expect(govLiveChannelById("cn-mfa-spokesperson")?.status).toBe("unavailable_or_blocked");
    expect(govLiveChannelById("nope")).toBeNull();
    expect(govLiveChannelById(null)).toBeNull();
    expect(govLiveChannelById("")).toBeNull();
  });

  it("미국 국방부는 개명 뒤 @DeptofWar 하나만 쓰고 구 @DeptofDefense는 넣지 않는다", () => {
    const usDefense = govLiveChannelsByOrg("US").filter((c) => c.role === "defense");
    expect(usDefense.map((c) => c.id)).toEqual(["us-dow"]);
    expect(usDefense[0]?.handle).toBe("@DeptofWar");
    expect(ALL_GOV_LIVE_CHANNEL_AUDIT.some((c) => /deptofdefense/i.test(c.handle))).toBe(false);
  });

  it("자동 등장 목록에 한국·미국·일본·EU·나토·중국군·러시아 검증 채널이 모두 있다", () => {
    const ids = VERIFIED_GOV_LIVE_CHANNELS.map((c) => c.id);
    for (const id of [
      "kr-ktv",
      "kr-mnd",
      "kr-mofa",
      "us-whitehouse",
      "us-state",
      "us-dow",
      "jp-kantei",
      "jp-mod",
      "jp-mofa",
      "eu-commission",
      "eu-council",
      "nato",
      "cn-mil-bugle",
      "ru-kremlin",
      "ru-mfa",
      "ru-gov",
    ]) {
      expect(ids, id).toContain(id);
    }
    expect(VERIFIED_GOV_LIVE_CHANNELS).toHaveLength(16);
    expect(govLiveChannelsByOrg("KR")).toHaveLength(3);
    expect(govLiveChannelsByOrg("US")).toHaveLength(3);
    expect(govLiveChannelsByOrg("JP")).toHaveLength(3);
    expect(govLiveChannelsByOrg("EU")).toHaveLength(2);
    expect(govLiveChannelsByOrg("UN")).toHaveLength(1);
    expect(govLiveChannelsByOrg("NATO")).toHaveLength(1);
  });

  it("라이브 확인 페이지 주소와 자동 등장 판정 함수가 맞다", () => {
    expect(govLiveChannelPageUrl({ youtubeChannelId: "UCIMOytYIzaUpoAM2bpT4JZQ" })).toBe(
      "https://www.youtube.com/channel/UCIMOytYIzaUpoAM2bpT4JZQ/live",
    );
    expect(isAutoLiveGovChannel({ status: "verified", alwaysOnLive: false })).toBe(true);
    expect(isAutoLiveGovChannel({ status: "verified", alwaysOnLive: true })).toBe(false);
    expect(isAutoLiveGovChannel({ status: "unavailable_or_blocked", alwaysOnLive: false })).toBe(false);
    for (const channel of ALL_GOV_LIVE_CHANNEL_AUDIT) {
      expect(isAutoLiveGovChannel(channel), channel.id).toBe(autoListed(channel));
    }
  });
});
