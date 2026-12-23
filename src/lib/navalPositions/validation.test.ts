import { describe, expect, it } from "vitest";
import { validateNavalPositionOverride } from "./validation";

/** 2026-12-23 12:00 KST — 시드 기준일(2026-12-22 이하)보다 뒤인 고정 시각 */
const NOW = Date.parse("2026-12-23T03:00:00Z");

const VALID = {
  shipId: "gb-r08",
  status: "deployed",
  lat: 50.75,
  lng: -1.05,
  locationKo: "포츠머스 인근 해역",
  locationEn: "Off Portsmouth",
  statusLabelKo: "작전·배치(공개 확인)",
  statusLabelEn: "Deployed (public confirmation)",
  asOf: "2026-12-23",
  evidenceUrl: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-departs",
  sourceTier: "tier1_official",
};

describe("해군 위치 오버라이드 검증 — 3요소(HTTPS URL · asOf · 좌표)", () => {
  it("3요소와 출처 등급이 모두 맞으면 통과하고 값을 정규화한다", () => {
    const result = validateNavalPositionOverride(VALID, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      shipId: "gb-r08",
      status: "deployed",
      lat: 50.75,
      lng: -1.05,
      locationKo: "포츠머스 인근 해역",
      locationEn: "Off Portsmouth",
      asOf: "2026-12-23",
      evidenceUrl: VALID.evidenceUrl,
      sourceTier: "tier1_official",
      updatedBy: "",
    });
  });

  it("표 컬럼 이름 그대로(snake_case) 보내도 통과한다", () => {
    const snake = {
      ship_id: "gb-r08",
      status: "deployed",
      lat: 50.75,
      lng: -1.05,
      location_ko: "포츠머스 인근 해역",
      location_en: "Off Portsmouth",
      status_label_ko: "작전·배치(공개 확인)",
      status_label_en: "Deployed (public confirmation)",
      as_of: "2026-12-23",
      evidence_url: VALID.evidenceUrl,
      source_tier: "tier1_official",
      updated_by: "daily-watch",
    };
    const result = validateNavalPositionOverride(snake, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.shipId).toBe("gb-r08");
    expect(result.value.updatedBy).toBe("daily-watch");
  });

  it("출처 URL이 http·누락이면 거부한다 (HTTPS만)", () => {
    const http = validateNavalPositionOverride(
      { ...VALID, evidenceUrl: "http://www.royalnavy.mod.uk/news/1" },
      NOW,
    );
    expect(http.ok).toBe(false);
    if (!http.ok) expect(http.reasons).toContain("evidence_url_not_https");

    const missing = validateNavalPositionOverride({ ...VALID, evidenceUrl: "" }, NOW);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reasons).toContain("evidence_url_not_https");
  });

  it("미검증(unverified) 호스트 URL은 거부한다", () => {
    const result = validateNavalPositionOverride(
      { ...VALID, evidenceUrl: "https://example.com/news/hms-queen-elizabeth" },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reasons).toContain("unverified_source");
  });

  it("출처 등급은 tier1·tier2·tier3만 — 신고값이 실제 분류와 다르면 거부한다", () => {
    // tier2 URL(해군 전문 매체)
    const tier2 = validateNavalPositionOverride(
      {
        ...VALID,
        evidenceUrl: "https://www.navalnews.com/naval-news/2026/12/hms-qe-test/",
        sourceTier: "tier2_verified_media",
      },
      NOW,
    );
    expect(tier2.ok).toBe(true);
    if (tier2.ok) expect(tier2.value.sourceTier).toBe("tier2_verified_media");

    // tier1 URL인데 tier2라고 적으면 거부
    const mismatch = validateNavalPositionOverride(
      { ...VALID, sourceTier: "tier2_verified_media" },
      NOW,
    );
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.reasons).toContain("source_tier_mismatch");

    // unverified라고 적으면 거부
    const unverifiedClaim = validateNavalPositionOverride(
      { ...VALID, sourceTier: "unverified" },
      NOW,
    );
    expect(unverifiedClaim.ok).toBe(false);
    if (!unverifiedClaim.ok) expect(unverifiedClaim.reasons).toContain("source_tier_mismatch");
  });

  it("tier3(위성 OSINT) URL도 통과한다 — 기존 등급표 기준", () => {
    const result = validateNavalPositionOverride(
      {
        ...VALID,
        shipId: "cn-cv-18",
        lat: 18.228,
        lng: 109.545,
        locationKo: "싼야 위린 해군기지",
        locationEn: "Yulin Naval Base, Sanya",
        asOf: "2026-12-22",
        evidenceUrl:
          "https://deer.social/profile/did:plc:w6smyrrawj273o6erurcp5jk/post/3n4il2poi422r",
        sourceTier: "tier3_osint_sat",
      },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.sourceTier).toBe("tier3_osint_sat");
  });

  it("asOf가 달력에 없는 날짜·미래·누락이면 거부한다", () => {
    const badDate = validateNavalPositionOverride({ ...VALID, asOf: "2026-02-31" }, NOW);
    expect(badDate.ok).toBe(false);
    if (!badDate.ok) expect(badDate.reasons).toContain("invalid_as_of");

    const future = validateNavalPositionOverride({ ...VALID, asOf: "2026-12-24" }, NOW);
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.reasons).toContain("invalid_as_of");

    const missing = validateNavalPositionOverride({ ...VALID, asOf: "" }, NOW);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reasons).toContain("invalid_as_of");
  });

  it("좌표 (0,0)·범위 밖·숫자가 아니면 거부한다", () => {
    const nullIsland = validateNavalPositionOverride({ ...VALID, lat: 0, lng: 0 }, NOW);
    expect(nullIsland.ok).toBe(false);
    if (!nullIsland.ok) expect(nullIsland.reasons).toContain("invalid_coordinates");

    const outOfRange = validateNavalPositionOverride({ ...VALID, lat: 91 }, NOW);
    expect(outOfRange.ok).toBe(false);
    if (!outOfRange.ok) expect(outOfRange.reasons).toContain("invalid_coordinates");

    const stringCoord = validateNavalPositionOverride(
      { ...VALID, lat: "50.75" as unknown as number },
      NOW,
    );
    expect(stringCoord.ok).toBe(false);
    if (!stringCoord.ok) expect(stringCoord.reasons).toContain("invalid_coordinates");
  });

  it("모르는 ship_id·잘못된 status는 거부한다", () => {
    const unknown = validateNavalPositionOverride({ ...VALID, shipId: "us-cvn-99" }, NOW);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.reasons).toEqual(["unknown_ship"]);

    const badStatus = validateNavalPositionOverride({ ...VALID, status: "sunk" }, NOW);
    expect(badStatus.ok).toBe(false);
    if (!badStatus.ok) expect(badStatus.reasons).toContain("invalid_status");
  });

  it("시드 기준일보다 오래된 asOf는 시드를 되돌리므로 거부한다", () => {
    // gb-r08 시드 asOf = 2026-12-11
    const older = validateNavalPositionOverride({ ...VALID, asOf: "2026-12-10" }, NOW);
    expect(older.ok).toBe(false);
    if (!older.ok) expect(older.reasons).toContain("older_than_seed");
  });

  it("표시 문구가 비었거나 너무 길거나 제어문자가 있으면 거부한다", () => {
    const noLocation = validateNavalPositionOverride({ ...VALID, locationKo: "" }, NOW);
    expect(noLocation.ok).toBe(false);
    if (!noLocation.ok) expect(noLocation.reasons).toContain("missing_location");

    const noLabel = validateNavalPositionOverride({ ...VALID, statusLabelEn: "" }, NOW);
    expect(noLabel.ok).toBe(false);
    if (!noLabel.ok) expect(noLabel.reasons).toContain("missing_status_label");

    const tooLong = validateNavalPositionOverride(
      { ...VALID, locationKo: "가".repeat(201) },
      NOW,
    );
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.reasons).toContain("invalid_text");

    const control = validateNavalPositionOverride(
      { ...VALID, statusLabelKo: "배치\n숨김" },
      NOW,
    );
    expect(control.ok).toBe(false);
    if (!control.ok) expect(control.reasons).toContain("invalid_text");
  });
});
