import { describe, expect, it } from "vitest";
import {
  buildStraitWatch,
  coordLabel,
  hasStraitContent,
  renderStraitWatchSection,
  straitRegionAt,
  type StraitIncidentRow,
} from "./straitWatch";

/**
 * 「오늘의 주요 해협」 칸 — 세 해역만 고르는지, 상세를 빠뜨리지 않는지, 0건인 날에도 빈칸이 없는지 본다.
 */

const NOW = Date.parse("2026-12-08T07:00:00Z");
const iso = (hoursAgo: number) => new Date(NOW - hoursAgo * 3_600_000).toISOString();
const WINDOW = { startMs: NOW - 86_400_000, endMs: NOW };

const ukmto = (o: Partial<StraitIncidentRow> = {}): StraitIncidentRow => ({
  id: "u1",
  incidentNumber: 125,
  incidentTypeName: "Attack",
  place: "Strait of Hormuz",
  region: "Persian Gulf",
  vesselName: "MV SEA JASMINE",
  vesselType: "tanker",
  underPirateControl: false,
  crewHeld: null,
  detail: "Vessel struck by an unidentified projectile. Fire broke out in the engine room.",
  occurredAt: iso(3),
  firstSeenAt: iso(2),
  lat: 26.57,
  lng: 56.25,
  ...o,
});

const quote = (o: Record<string, unknown> = {}) => ({
  region: "hormuz",
  ratePct: 0.7,
  rateHighPct: null as number | null,
  ratePrevPct: 0.5 as number | null,
  direction: "up",
  outlet: "gCaptain",
  headline: "War-risk premiums rise",
  url: "https://news.test/quote",
  publishedAt: iso(5),
  ...o,
});

const build = (input: Partial<Parameters<typeof buildStraitWatch>[0]> = {}) =>
  buildStraitWatch({ ukmto: [], nga: [], quotes: [], window: WINDOW, now: NOW, ...input });

describe("오늘의 주요 해협 · 선박 피격", () => {
  it("좌표로 세 해역만 가른다 — 다른 바다·범위 밖은 들어오지 않는다", () => {
    expect(straitRegionAt(26.57, 56.25)).toBe("hormuz");
    expect(straitRegionAt(12.6, 43.4)).toBe("red-sea");
    expect(straitRegionAt(44.5, 33.5)).toBe("black-sea");
    // 남중국해·지중해·대만해협은 이 칸의 대상이 아니다
    expect(straitRegionAt(10.0, 110.0)).toBeNull();
    expect(straitRegionAt(35.0, 18.0)).toBeNull();
    expect(straitRegionAt(24.0, 119.5)).toBeNull();
  });

  it("경보 번호·원문 상세·좌표·선박 정보를 그대로 싣는다", () => {
    const watch = build({
      ukmto: [
        ukmto({
          incidentTypeName: "Hijack",
          vesselType: "bulk carrier",
          vesselName: "MV ATLANTIC STAR",
          underPirateControl: true,
          crewHeld: 18,
        }),
      ],
    });
    expect(watch.incidentCount).toBe(1);
    const section = renderStraitWatchSection(watch, { lang: "ko", publicBase: "https://site.test" });

    expect(section.text).toContain("납치 · 벌크선 · MV ATLANTIC STAR");
    expect(section.text).toContain("UKMTO 0125");
    expect(section.text).toContain("26.57°N 56.25°E");
    expect(section.text).toContain("호르무즈 해협");
    // 원문 상세는 영어 그대로 옮긴다 — 지명만 한국어 표기로 바꾼다
    expect(section.text).toContain("Fire broke out in the engine room.");
    expect(section.text).toContain("선박 피랍·통제 중");
    expect(section.text).toContain("선원 18명 억류");
    expect(section.text).toContain("https://site.test/chokepoints/strait-of-hormuz");
    expect(section.html).toContain("https://site.test/chokepoints/strait-of-hormuz");
  });

  it("원문 상세는 길이를 잘라 메일 크기를 지킨다", () => {
    const watch = build({ ukmto: [ukmto({ detail: "A".repeat(2_000) })] });
    const section = renderStraitWatchSection(watch, { lang: "en", publicBase: "https://site.test" });
    const detail = watch.regions[0]!.incidents[0]!.detail!;
    expect(detail.length).toBeLessThanOrEqual(421);
    expect(detail.endsWith("…")).toBe(true);
    expect(section.html.length).toBeLessThan(6_000);
  });

  it("새 사건이 0건이어도 현황 한 줄과 해역별 보험료가 나간다(빈칸 없음)", () => {
    const watch = build({ quotes: [quote()] });
    expect(watch.incidentCount).toBe(0);
    const section = renderStraitWatchSection(watch, { lang: "ko", publicBase: "https://site.test" });

    expect(section.text).toContain("세 해역 새 피격 0건");
    expect(section.text).toContain("전쟁위험 보험료 0.5% → 0.7%");
    // 세 해역은 언제나 이름을 걸고 나온다
    expect(section.text).toContain("호르무즈 해협");
    expect(section.text).toContain("바브엘만데브 · 홍해");
    expect(section.text).toContain("흑해");
    expect(section.text).toContain("새 피격 없음.");
    expect(section.html).toContain("0.7%");
  });

  it("보험료 보도가 아예 없으면 없다고 적는다", () => {
    const section = renderStraitWatchSection(build(), { lang: "ko", publicBase: "https://site.test" });
    expect(section.text).toContain("보험료 보도 없음");
    expect(section.text).toContain("세 해역 새 피격 0건");
  });

  it("해역별 보험료는 가장 최근 보도 한 건만 쓴다", () => {
    const watch = build({
      quotes: [
        quote({ ratePct: 0.9, publishedAt: iso(1) }),
        quote({ ratePct: 0.4, publishedAt: iso(30) }),
      ],
    });
    const premium = watch.regions[0]!.premium;
    expect(premium?.ratePct).toBe(0.9);
  });

  it("창 밖 사건·Advisory·다른 해역은 싣지 않는다", () => {
    const watch = build({
      ukmto: [
        ukmto({ id: "old", occurredAt: iso(60), firstSeenAt: iso(50) }),
        ukmto({ id: "advisory", incidentTypeName: "Advisory", lat: 26.6, lng: 56.3 }),
        ukmto({ id: "south-china", lat: 10, lng: 110 }),
      ],
    });
    expect(watch.incidentCount).toBe(0);
    expect(hasStraitContent(watch)).toBe(false);
  });

  it("같은 사건을 NGA가 비슷한 자리에서 한 번 더 올려도 두 번 싣지 않는다", () => {
    const watch = build({
      ukmto: [ukmto()],
      nga: [
        {
          id: "nga-1",
          description: "SECURITY INCIDENT. MV SEA JASMINE reported an attack in the Strait of Hormuz.",
          warningDate: iso(2),
          lat: 26.6,
          lng: 56.3,
        },
      ],
    });
    expect(watch.incidentCount).toBe(1);
    expect(watch.regions[0]!.incidents[0]!.source).toBe("UKMTO");
  });

  it("해역마다 사건은 세 건까지만 싣는다", () => {
    const many = [0, 1, 2, 3, 4].map((i) =>
      ukmto({ id: `h${i}`, incidentNumber: 200 + i, occurredAt: iso(i + 1), firstSeenAt: iso(i + 0.5) }),
    );
    const watch = build({ ukmto: many });
    expect(watch.regions[0]!.incidents).toHaveLength(3);
  });

  it("좌표는 지도에서 바로 찾을 수 있는 표기로 적는다", () => {
    expect(coordLabel(26.5712, 56.2531)).toBe("26.57°N 56.25°E");
    expect(coordLabel(-33.9, -18.4)).toBe("33.90°S 18.40°W");
  });

  it("영어 메일에는 영어 라벨로 같은 값을 적는다", () => {
    const watch = build({ ukmto: [ukmto()], quotes: [quote()] });
    const en = renderStraitWatchSection(watch, { lang: "en", publicBase: "https://site.test" });
    expect(en.text).toContain("Chokepoints today · Ship attacks");
    expect(en.text).toContain("1 new attack");
    expect(en.text).toContain("War-risk premium 0.5% → 0.7%");
    expect(en.html).toContain("Strait of Hormuz");
  });
});
