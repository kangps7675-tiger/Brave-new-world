import { describe, expect, it } from "vitest";
import {
  matchOfficialDocForNavalOverride,
  scanOfficialDocsForNavalOverrides,
  type NavalOfficialDocRow,
} from "./officialDocScan";
import { validateNavalPositionOverride } from "./validation";

const NOW = Date.parse("2026-12-23T03:00:00Z");

const GB_DOC: NavalOfficialDocRow = {
  id: "doc-gb-1",
  url: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-home",
  title: "HMS Queen Elizabeth arrives at Portsmouth",
  summary: "The aircraft carrier returned to its home base after exercises.",
  publishedAt: "2026-12-22",
};

describe("공식 문서 결정론 스캐너 — 정확 일치만 통과", () => {
  it("함명·좌표 사전·상태 낱말·날짜·URL 등급이 모두 맞으면 후보를 만든다", () => {
    const result = matchOfficialDocForNavalOverride(GB_DOC, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.candidate.shipId).toBe("gb-r08");
    expect(result.candidate.placeId).toBe("portsmouth");
    expect(result.candidate.draft).toMatchObject({
      shipId: "gb-r08",
      status: "home",
      lat: 50.8,
      lng: -1.103,
      locationKo: "포츠머스 해군기지",
      locationEn: "Portsmouth Naval Base",
      asOf: "2026-12-22",
      evidenceUrl: GB_DOC.url,
      sourceTier: "tier1_official",
      updatedBy: "official-doc-scan",
    });
    // 스캐너가 만든 초안은 오버라이드 검증기도 통과해야 한다
    const valid = validateNavalPositionOverride(result.candidate.draft, NOW);
    expect(valid.ok).toBe(true);
  });

  it("출항 표현은 deployed로 매핑한다(영국 gb-r09 · 포츠머스)", () => {
    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-gb-2",
        url: "https://www.gov.uk/government/news/hms-prince-of-wales-departs",
        title: "HMS Prince of Wales departs Portsmouth for NATO deployment",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.candidate.shipId).toBe("gb-r09");
    expect(result.candidate.draft.status).toBe("deployed");
    expect(result.candidate.draft.lat).toBe(50.8);
  });

  it("일본 방위성 문서의 JS Izumo · Yokosuka를 잡는다", () => {
    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-jp-1",
        url: "https://www.mod.go.jp/js/press/2026/12/izumo.html",
        title: "JS Izumo arrives at Yokosuka",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.candidate.shipId).toBe("jp-ddh-183");
    expect(result.candidate.placeId).toBe("yokosuka");
    expect(result.candidate.draft.status).toBe("home");
    expect(result.candidate.draft.sourceTier).toBe("tier1_official");
  });

  it("중국 함명은 정확 표기(CV-18·PLANS)만 잡고 성(省) 이름은 잡지 않는다", () => {
    const provinceOnly = matchOfficialDocForNavalOverride(
      {
        id: "doc-cn-0",
        url: "https://www.stripes.com/theaters/asia_pacific/2026-12-22/fujian-economy.html",
        title: "Fujian province reports record trade",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(provinceOnly.ok).toBe(false);
    if (!provinceOnly.ok) expect(provinceOnly.reason).toBe("no_ship_match");

    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-cn-1",
        url: "https://www.stripes.com/theaters/asia_pacific/2026-12-22/fujian-returns.html",
        title: "PLANS Fujian returns to Sanya",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.candidate.shipId).toBe("cn-cv-18");
    expect(result.candidate.placeId).toBe("sanya-yulin");
  });

  it("프랑스 Charles de Gaulle는 항모 맥락 낱말이 있을 때만 잡는다", () => {
    const airport = matchOfficialDocForNavalOverride(
      {
        id: "doc-fr-0",
        url: "https://www.defense.gouv.fr/actualites/charles-de-gaulle-airport",
        title: "Charles de Gaulle airport traffic rises at Toulon",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(airport.ok).toBe(false);
    if (!airport.ok) expect(airport.reason).toBe("missing_context");

    const carrier = matchOfficialDocForNavalOverride(
      {
        id: "doc-fr-1",
        url: "https://www.defense.gouv.fr/actualites/charles-de-gaulle-retour",
        title: "French aircraft carrier Charles de Gaulle returns to Toulon",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(carrier.ok).toBe(true);
    if (!carrier.ok) return;
    expect(carrier.candidate.shipId).toBe("fr-r91");
    expect(carrier.candidate.draft.status).toBe("home");
    expect(carrier.candidate.placeId).toBe("toulon");
  });

  it("문서에 함정이 두 척 이상 걸리면 ambiguous_ship으로 스킵한다", () => {
    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-amb-ship",
        url: "https://www.royalnavy.mod.uk/news/2026/december/23/fleet-update",
        title: "HMS Queen Elizabeth and HMS Prince of Wales arrive at Portsmouth",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("ambiguous_ship");
  });

  it("한 문맥 창에 항구가 둘 이상이면 ambiguous_place로 스킵한다", () => {
    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-amb-place",
        url: "https://www.stripes.com/theaters/asia_pacific/2026-12-22/fujian-move.html",
        title: "PLANS Fujian arrives at Sanya after drills near Qingdao",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("ambiguous_place");
  });

  it("항구 이름은 있지만 상태 낱말이 없으면 no_status_verb로 스킵한다", () => {
    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-noverb",
        url: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-photo",
        title: "HMS Queen Elizabeth · Portsmouth photo gallery",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("no_status_verb");
  });

  it("항구 이름이 문맥 창에 없으면 no_place_match로 스킵한다", () => {
    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-noplace",
        url: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-drills",
        title: "HMS Queen Elizabeth conducts drills in the Pacific",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("no_place_match");
  });

  it("입항과 정비 낱말이 한 창에 섞이면 conflicting_status로 스킵한다", () => {
    const result = matchOfficialDocForNavalOverride(
      {
        id: "doc-conflict",
        url: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-dock",
        title: "HMS Queen Elizabeth returned to Portsmouth and entered dry dock",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("conflicting_status");
  });

  it("계획·예정·부정 표현이 있는 창은 uncertain_wording으로 스킵한다", () => {
    const future = matchOfficialDocForNavalOverride(
      {
        id: "doc-future",
        url: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-plans",
        title: "HMS Queen Elizabeth will return to Portsmouth next year",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.reason).toBe("uncertain_wording");

    const homeported = matchOfficialDocForNavalOverride(
      {
        id: "doc-homeport",
        url: "https://www.royalnavy.mod.uk/news/2026/december/23/hms-qe-profile",
        title: "HMS Queen Elizabeth is homeported in Portsmouth",
        publishedAt: "2026-12-22",
      },
      NOW,
    );
    expect(homeported.ok).toBe(false);
    if (!homeported.ok) expect(homeported.reason).toBe("uncertain_wording");
  });

  it("미검증 호스트·http URL·날짜 누락 문서는 스킵한다", () => {
    const unverified = matchOfficialDocForNavalOverride(
      { ...GB_DOC, url: "https://example.com/2026/12/hms-qe" },
      NOW,
    );
    expect(unverified.ok).toBe(false);
    if (!unverified.ok) expect(unverified.reason).toBe("invalid_source");

    const http = matchOfficialDocForNavalOverride(
      { ...GB_DOC, url: "http://www.royalnavy.mod.uk/news/1" },
      NOW,
    );
    expect(http.ok).toBe(false);
    if (!http.ok) expect(http.reason).toBe("invalid_document");

    const noDate = matchOfficialDocForNavalOverride({ ...GB_DOC, publishedAt: "" }, NOW);
    expect(noDate.ok).toBe(false);
    if (!noDate.ok) expect(noDate.reason).toBe("invalid_document");
  });

  it("문서 목록을 훑어 후보와 스킵을 나눈다", () => {
    const result = scanOfficialDocsForNavalOverrides(
      [
        GB_DOC,
        { id: "doc-noship", url: "https://www.royalnavy.mod.uk/news/1", title: "Royal Navy news", publishedAt: "2026-12-22" },
        { id: "doc-nosh", url: "https://www.royalnavy.mod.uk/news/2", title: "HMS Queen Elizabeth visits Portsmouth", publishedAt: "2026-12-22" },
      ],
      NOW,
    );
    expect(result.candidates.map((c) => c.draft.shipId)).toEqual(["gb-r08"]);
    expect(result.skipped).toEqual([
      { docId: "doc-noship", reason: "no_ship_match" },
      { docId: "doc-nosh", reason: "no_status_verb" },
    ]);
  });
});
