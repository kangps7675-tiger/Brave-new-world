import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FREESOUND_CC0_LINK_REQUESTS,
  formatFreesoundLinkRequestCredit,
} from "./audioAttribution";

describe("Freesound CC0 링크 표기 — 「출처 ▸」 모달", () => {
  it("군용 비상경보 음원의 업로더 요청 출처·링크를 담는다", () => {
    const entry = FREESOUND_CC0_LINK_REQUESTS.find((c) => c.url.includes("/qubodup/sounds/184357/"));
    expect(entry).toBeDefined();
    expect(entry!.title).toBe("Military Alarm & Noise");
    expect(entry!.author).toBe("qubodup");
    expect(entry!.license).toBe("Freesound · CC0 / US Government Public Domain");
    expect(entry!.licenseUrl).toBe("https://creativecommons.org/publicdomain/zero/1.0/");
    expect(entry!.url).toBe("https://freesound.org/people/qubodup/sounds/184357/");
    expect(formatFreesoundLinkRequestCredit(entry!)).toBe(
      "Military Alarm & Noise — qubodup (Freesound · CC0 / US Government Public Domain) — https://freesound.org/people/qubodup/sounds/184357/",
    );
  });

  it("「출처 ▸」 모달이 CC0 링크 요청 목록을 렌더한다", () => {
    const panel = readFileSync(join(process.cwd(), "src/components/MethodologySourcesPanel.tsx"), "utf8");
    expect(panel).toContain("FREESOUND_CC0_LINK_REQUESTS");
    expect(panel).toContain("formatFreesoundLinkRequestCredit");
  });

  it("바닥 출처 띠(OpenFreeMap · OSM · Liveuamap · VIINA)는 건드리지 않는다", () => {
    const bar = readFileSync(join(process.cwd(), "src/components/MapAttributionBar.tsx"), "utf8");
    expect(bar).not.toContain("military-alarm");
    expect(bar).not.toContain("qubodup");
    expect(bar).not.toContain("Military Alarm");
  });
});
