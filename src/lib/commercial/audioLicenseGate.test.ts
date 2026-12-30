import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AUDIO_MANIFEST } from "@/data/audioManifest";
import { FREESOUND_ATTRIBUTIONS } from "@/lib/audioAttribution";
import {
  NON_COMMERCIAL_AUDIO_EVENTS,
  NON_COMMERCIAL_AUDIO_EVENT_IDS,
  isCommercialAudioAllowed,
  isCommercialAudioLicenseAllowed,
  isNonCommercialAudioEvent,
  isNonCommercialAudioLicenseOk,
  isNonCommercialFreesoundLicense,
  missingNonCommercialAudioEventIds,
} from "@/lib/commercial/audioLicenseGate";

const ROOT = process.cwd();

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("audioLicenseGate — CC BY-NC 음원 5개 목록", () => {
  it("목록은 정확히 5개이고 모두 오디오 매니페스트에 있는 eventId 다", () => {
    expect(NON_COMMERCIAL_AUDIO_EVENTS).toHaveLength(5);
    expect(new Set(NON_COMMERCIAL_AUDIO_EVENT_IDS).size).toBe(5);
    expect(missingNonCommercialAudioEventIds()).toEqual([]);
    for (const id of NON_COMMERCIAL_AUDIO_EVENT_IDS) {
      expect(id in AUDIO_MANIFEST).toBe(true);
    }
  });

  it("audioAttribution 의 CC-BY-NC 항목과 1:1 로 일치한다 (목록이 낡지 않는다)", () => {
    const creditNc = FREESOUND_ATTRIBUTIONS.filter((c) => c.license === "CC-BY-NC").flatMap(
      (c) => c.eventIds,
    );
    expect([...creditNc].sort()).toEqual([...NON_COMMERCIAL_AUDIO_EVENT_IDS].sort());
    // 매니페스트 note 에도 BY-NC 로 적힌 항목이 이 5개뿐이다
    const manifestNc = (Object.values(AUDIO_MANIFEST) as Array<{ eventId: string; note?: string }>)
      .filter((d) => /BY-NC|BY-NC 4\.0|CC-BY-NC/.test(d.note ?? ""))
      .map((d) => d.eventId)
      .sort();
    expect(manifestNc).toEqual([...NON_COMMERCIAL_AUDIO_EVENT_IDS].sort());
  });

  it("목록의 freesoundId·저작자가 audioAttribution 과 일치한다", () => {
    for (const entry of NON_COMMERCIAL_AUDIO_EVENTS) {
      const credit = FREESOUND_ATTRIBUTIONS.find((c) => c.eventIds.includes(entry.eventId));
      expect(credit, `${entry.eventId} 저작물 명시가 없다`).toBeTruthy();
      expect(credit!.freesoundId).toBe(entry.freesoundId);
      expect(credit!.author).toBe(entry.author);
      expect(credit!.license).toBe("CC-BY-NC");
    }
  });
});

describe("audioLicenseGate — 판정", () => {
  it("무료 티어에서는 5개 모두 허용", () => {
    expect(isCommercialAudioLicenseAllowed({})).toBe(true);
    for (const id of NON_COMMERCIAL_AUDIO_EVENT_IDS) {
      expect(isCommercialAudioAllowed(id, {})).toBe(true);
    }
  });

  it("상업 티어 + 허가 스위치 없음 → CC BY-NC 5개만 막고 나머지는 허용", () => {
    const paid = { COMMERCIAL_TIER_ENABLED: "true" };
    expect(isCommercialAudioLicenseAllowed(paid)).toBe(false);
    for (const id of NON_COMMERCIAL_AUDIO_EVENT_IDS) {
      expect(isNonCommercialAudioEvent(id)).toBe(true);
      expect(isCommercialAudioAllowed(id, paid)).toBe(false);
    }
    // 다른 음원(예: CC0 / CC-BY)은 상업 티어에서도 그대로
    expect(isNonCommercialAudioEvent("neptun-impact")).toBe(false);
    expect(isCommercialAudioAllowed("neptun-impact", paid)).toBe(true);
    expect(isCommercialAudioAllowed("globe-global-thunder", paid)).toBe(true);
    // NEXT_PUBLIC_ 만 켜진 상업 빌드도 막는다
    expect(isCommercialAudioAllowed("frontline-bombing", { NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED: "true" })).toBe(false);
  });

  it("상업 티어라도 FREESOUND_NC_COMMERCIAL_LICENSE_OK=true 면 허용한다", () => {
    const licensed = { COMMERCIAL_TIER_ENABLED: "true", FREESOUND_NC_COMMERCIAL_LICENSE_OK: "true" };
    expect(isNonCommercialAudioLicenseOk(licensed)).toBe(true);
    expect(isCommercialAudioAllowed("frontline-bombing", licensed)).toBe(true);
    expect(isCommercialAudioLicenseAllowed(licensed)).toBe(true);
    // "1"·"true " 등은 허가 아님
    expect(isNonCommercialAudioLicenseOk({ FREESOUND_NC_COMMERCIAL_LICENSE_OK: "1" })).toBe(false);
    expect(isCommercialAudioAllowed("coal-mining", { COMMERCIAL_TIER_ENABLED: "true", FREESOUND_NC_COMMERCIAL_LICENSE_OK: "1" })).toBe(false);
  });

  it("Freesound 라이선스 URL 판별 — CC BY-NC 만 비상업으로 본다", () => {
    expect(isNonCommercialFreesoundLicense("http://creativecommons.org/licenses/by-nc/4.0/")).toBe(true);
    expect(isNonCommercialFreesoundLicense("http://creativecommons.org/licenses/by-nc-sa/3.0/")).toBe(true);
    expect(isNonCommercialFreesoundLicense("https://creativecommons.org/licenses/by/4.0/")).toBe(false);
    expect(isNonCommercialFreesoundLicense("http://creativecommons.org/publicdomain/zero/1.0/")).toBe(false);
    expect(isNonCommercialFreesoundLicense("")).toBe(false);
    expect(isNonCommercialFreesoundLicense(undefined)).toBe(false);
  });
});

describe("audioLicenseGate — 배선 회귀", () => {
  const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

  it("sound-stream 라우트 · useSoundStream · 출처 패널 · freesound 가 가드를 탄다", () => {
    const route = read("src/app/api/sound-stream/route.ts");
    expect(route).toContain("isCommercialAudioAllowed");
    expect(route).toContain('reason: "license_required"');

    const hook = read("src/hooks/useSoundStream.ts");
    expect(hook).toContain("isCommercialAudioAllowed(eventId)");

    const panel = read("src/components/MethodologySourcesPanel.tsx");
    expect(panel).toContain("isCommercialAudioLicenseAllowed");
    expect(panel).toMatch(/credit\.license !== "CC-BY-NC"/);

    const freesound = read("src/lib/freesound.ts");
    expect(freesound).toContain("isNonCommercialFreesoundLicense");
    expect(freesound).toContain("isCommercialAudioAllowed(eventId)");
  });
});

describe("sound-stream 라우트 — 상업 티어 403", () => {
  it("상업 티어 + 허가 없음: CC BY-NC eventId 는 403 license_required", async () => {
    vi.stubEnv("COMMERCIAL_TIER_ENABLED", "true");
    vi.stubEnv("FREESOUND_NC_COMMERCIAL_LICENSE_OK", "");
    vi.resetModules();
    const { NextRequest } = await import("next/server");
    const { GET } = await import("@/app/api/sound-stream/route");
    const res = await GET(
      new NextRequest("http://localhost/api/sound-stream?eventId=frontline-bombing"),
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { reason?: string; error?: string };
    expect(body.reason).toBe("license_required");
  });
});
