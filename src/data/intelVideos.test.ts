import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  INTEL_VIDEOS,
  INTEL_VIDEO_COUNT,
  INTEL_VIDEO_LABEL,
  INTEL_VIDEO_VERIFIED_AT,
  countVideosForEspionageCard,
  countVideosForSituationCard,
  espionageRoomVideos,
  findIntelVideo,
  intelVideosForEspionageCard,
  intelVideosForIds,
  intelVideosForSituationCard,
  situationRoomVideos,
  youtubeEmbedUrl,
} from "./intelVideos";
import { CRINK_DIPLOMACY_CARDS, CRINK_WATCH_CARDS } from "./crinkWatch";
import { ESPIONAGE_CARDS } from "./espionageBlocs";

const OFFICIAL_YT = new Set([
  "United Nations",
  "IAEAvideo",
  "NATO",
  "NATO News",
  "Department of War",
  "Council of the EU",
  "European Parliament",
  "European Commission",
]);

describe("intelVideos — 상황실・첩보전 영상 SSOT (2026-12-20)", () => {
  it("영상 id 는 겹치지 않고 클립 14건 + YouTube 33건이 있다", () => {
    const ids = INTEL_VIDEOS.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(INTEL_VIDEO_COUNT).toBe(INTEL_VIDEOS.length);
    expect(INTEL_VIDEOS.filter((v) => v.kind === "clip")).toHaveLength(14);
    expect(INTEL_VIDEOS.filter((v) => v.kind === "youtube")).toHaveLength(33);
    expect(INTEL_VIDEO_VERIFIED_AT).toBe("2026-12-20");
    expect(INTEL_VIDEO_LABEL.ko).toContain("🎬 영상");
  });

  it("클립은 Wikimedia Commons 480p WebM 과 퍼블릭 도메인·CC 라이선스만 쓴다", () => {
    for (const v of INTEL_VIDEOS.filter((x) => x.kind === "clip")) {
      expect(v.videoUrl, v.id).toMatch(
        /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/transcoded\/.+\.480p\.vp9\.webm$/,
      );
      expect(v.posterUrl, v.id).toMatch(/^https:\/\/thumb\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\.jpg$/);
      expect(v.sourceUrl, v.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(v.license, v.id).toMatch(/^(Public domain|CC BY|CC BY-SA|CC0)/);
      expect(v.credit.length, v.id).toBeGreaterThan(2);
      expect(v.durationSec, v.id).toBeGreaterThan(0);
      expect(v.youtubeId, v.id).toBeUndefined();
    }
  });

  it("YouTube 는 공식 기관 채널(UN·IAEA·NATO·NATO News·미 전쟁부·EU 이사회·유럽의회·집행위)만 쓴다", () => {
    for (const v of INTEL_VIDEOS.filter((x) => x.kind === "youtube")) {
      expect(OFFICIAL_YT.has(v.org), `${v.id} → ${v.org}`).toBe(true);
      expect(v.date, v.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(v.youtubeId, v.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(v.sourceUrl, v.id).toBe(`https://www.youtube.com/watch?v=${v.youtubeId}`);
      expect(v.posterUrl, v.id).toBe(`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`);
      expect(v.license, v.id).toBe("Official YouTube channel");
      expect(v.videoUrl, v.id).toBeUndefined();
    }
  });

  it("언론사 영상 핫링크가 없다 — 모든 영상 주소는 위키미디어·유튜브만 가리킨다", () => {
    for (const v of INTEL_VIDEOS) {
      const urls = [v.sourceUrl, v.posterUrl, v.videoUrl].filter(Boolean) as string[];
      for (const u of urls) {
        expect(
          /^https:\/\/(commons\.wikimedia\.org|upload\.wikimedia\.org|thumb\.wikimedia\.org|www\.youtube\.com|i\.ytimg\.com)\//.test(u),
          `${v.id}: ${u}`,
        ).toBe(true);
      }
    }
  });

  it("모든 영상은 상황실 또는 첩보전 카드에 실제로 붙어 있다", () => {
    const sitIds = new Set([...CRINK_WATCH_CARDS.map((c) => c.id), ...CRINK_DIPLOMACY_CARDS.map((c) => c.id)]);
    const espIds = new Set(ESPIONAGE_CARDS.map((c) => c.id));
    for (const v of INTEL_VIDEOS) {
      expect(v.situationCards.length + v.espionageCards.length, v.id).toBeGreaterThan(0);
      for (const id of v.situationCards) expect(sitIds.has(id), `${v.id} → ${id}`).toBe(true);
      for (const id of v.espionageCards) expect(espIds.has(id), `${v.id} → ${id}`).toBe(true);
    }
  });

  it("카드별 조회가 동작하고 중복 없이 돌려준다", () => {
    expect(intelVideosForSituationCard("ir-hormuz").map((v) => v.id)).toEqual(
      expect.arrayContaining(["clip-ir-hormuz-sirocco", "clip-ir-hormuz-niovi", "clip-ir-hormuz-mine-drone"]),
    );
    expect(intelVideosForSituationCard("ir-natanz").map((v) => v.id)).toContain("clip-ir-natanz-mop");
    expect(intelVideosForSituationCard("west-chips-asml").map((v) => v.id)).toContain("yt-nato-semiconductors");
    expect(intelVideosForEspionageCard("vienna-iaea").map((v) => v.id)).toEqual(
      expect.arrayContaining(["yt-iaea-safeguards-inspection", "yt-iaea-grossi-presser", "yt-iaea-iran-statement"]),
    );
    expect(intelVideosForEspionageCard("ru-gru-leipzig").map((v) => v.id)).toContain("yt-nato-drones-warfare");
    expect(intelVideosForSituationCard("nope")).toEqual([]);
    expect(intelVideosForEspionageCard("nope")).toEqual([]);
    expect(countVideosForSituationCard("ir-hormuz")).toBe(intelVideosForSituationCard("ir-hormuz").length);
    expect(countVideosForEspionageCard("vienna-iaea")).toBe(intelVideosForEspionageCard("vienna-iaea").length);
    expect(findIntelVideo("clip-ir-hormuz-niovi")?.kind).toBe("clip");
    expect(findIntelVideo("nope")).toBeNull();
    expect(intelVideosForIds(["clip-ir-hormuz-niovi", "nope"])).toHaveLength(1);
    expect(situationRoomVideos().length).toBeGreaterThan(0);
    expect(espionageRoomVideos().length).toBeGreaterThan(0);
    for (const v of situationRoomVideos()) expect(v.situationCards.length).toBeGreaterThan(0);
    for (const v of espionageRoomVideos()) expect(v.espionageCards.length).toBeGreaterThan(0);
  });

  it("유럽 정치 격동·각자도생 카드에도 2026년 10~12월 공식 영상이 붙는다", () => {
    const forCards = (id: string) => intelVideosForSituationCard(id).map((v) => v.id);
    expect(forCards("eu-mff-defence-split")).toEqual(
      expect.arrayContaining(["yt-ep-european-council-dec2026", "yt-ec-g20-vonderleyen-ukraine-2026"]),
    );
    expect(forCards("eu-nato-defence-2026")).toEqual(
      expect.arrayContaining(["yt-nato-fm-dec2026", "yt-nato-europe-stepping-up"]),
    );
    expect(forCards("eu-hu-sk-ukraine")).toEqual(
      expect.arrayContaining(["yt-nato-ukraine-council-dec2026", "yt-council-energy-independence-2026"]),
    );
    expect(forCards("eu-it-ukraine-aid")).toContain("yt-nato-udcg-nov2026");
    expect(forCards("eu-de-afd-govt")).toContain("yt-nato-merz-nov2026");
    const added = INTEL_VIDEOS.filter((v) => v.id.startsWith("yt-nato-fm-") || v.id.startsWith("yt-nato-europe-") || v.id.startsWith("yt-nato-ukraine-council-") || v.id.startsWith("yt-nato-merz-") || v.id.startsWith("yt-nato-udcg-") || v.id.startsWith("yt-council-") || v.id.startsWith("yt-ep-") || v.id.startsWith("yt-ec-"));
    expect(added).toHaveLength(11);
    for (const v of added) {
      expect(v.kind, v.id).toBe("youtube");
      expect(Date.parse(v.date ?? ""), v.id).toBeGreaterThanOrEqual(Date.parse("2026-10-01"));
      expect(v.situationCards.length, v.id).toBeGreaterThan(0);
    }
  });

  it("YouTube 임베드는 youtube-nocookie.com 이고 autoplay 는 클릭 시에만 붙는다", () => {
    expect(youtubeEmbedUrl("dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1",
    );
    expect(youtubeEmbedUrl("dQw4w9WgXcQ", true)).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&autoplay=1",
    );
    expect(youtubeEmbedUrl("dQw4w9WgXcQ")).not.toContain("youtube.com/embed");
  });

  it("출처 대장(ATTRIBUTION.md)에 모든 영상 id와 클립 재생 주소가 적혀 있다", () => {
    const doc = readFileSync(new URL("./ATTRIBUTION.md", import.meta.url), "utf8");
    for (const v of INTEL_VIDEOS) {
      expect(doc, v.id).toContain(`\`${v.id}\``);
      expect(doc, v.id).toContain(v.sourceUrl);
      if (v.videoUrl) expect(doc, v.id).toContain(v.videoUrl);
    }
  });

  it("한국어 제목·설명에 AI 상투어가 없다", () => {
    const all = INTEL_VIDEOS.map((v) => [v.title.ko, v.note.ko].join(" ")).join(" ");
    for (const banned of ["혁신적", "압도적", "완벽한", "차세대", "강력한", "~를 통해", "를 통해", "첫째", "둘째"]) {
      expect(all, banned).not.toContain(banned);
    }
  });
});
