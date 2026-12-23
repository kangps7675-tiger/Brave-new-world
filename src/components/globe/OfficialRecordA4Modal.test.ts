import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { A4FactBlock, OfficialRecordA4Modal, a4FactOpenReducer, shouldShowA4Summary, resolveAgencyDirectBadge, resolveDirectAgencyKind, safeHttpUrl, splitTranslationChunks } from "./OfficialRecordA4Modal";
import { buildA4FactBlock } from "@/lib/officialRecordA4Fact";
import type { OfficialRecord } from "@/lib/officialRecords";

function record(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "ofac:OFAC-20261217",
    docNumber: "OFAC-20261217",
    agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
    source: "U.S. Treasury OFAC",
    sourceId: "ofac",
    publishedAt: "2026-12-17T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Venezuela-related Designation Removal",
    summary: "OFAC removed one person from the SDN List.",
    excerpt: "The following deletions have been made to OFAC's SDN List: CABELLO CONTRERAS (Venezuela).",
    sourceUrl: "https://ofac.treasury.gov/recent-actions/20261217",
    countries: ["VE"],
    matchedKeywords: ["sanctions", "ofac", "sdn list"],
    ...over,
  };
}

function render(en: boolean, records: OfficialRecord[], initialIndex = 0): string {
  return renderToStaticMarkup(
    createElement(OfficialRecordA4Modal, { en, records, initialIndex, onClose: () => {} }),
  );
}

describe("A4 공식 원문 전보 창", () => {
  it("한국어 화면에 전보 머리말·스탬프·문서 정보·출처 링크를 모두 찍는다", () => {
    const html = render(false, [record()]);
    expect(html).toContain("data-official-record-a4");
    expect(html).toContain("OFFICIAL DISPATCH // PRIMARY RECORD");
    expect(html).toContain("PRIMARY RECORD · VERIFIED OSINT");
    expect(html).toContain("1차 공식 원문 · 검증 출처");
    expect(html).toContain("data-primary-record-badge");
    expect(html).toContain("data-primary-record-link=\"true\"");
    expect(html).toContain("공개 원문");
    expect(html).toContain("data-a4-stamp");
    expect(html).toContain("FROM:");
    expect(html).toContain("U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)");
    expect(html).toContain("SOURCE:");
    expect(html).toContain("U.S. Treasury OFAC");
    expect(html).toContain("DOC NO:");
    expect(html).toContain("OFAC-20261217");
    expect(html).toContain("DATE:");
    expect(html).toContain("2026-12-17 00:00 UTC");
    expect(html).toContain("CLASS: TIER-1");
    expect(html).toContain("1등급");
    expect(html).toContain("Venezuela-related Designation Removal");
    expect(html).toContain("CABELLO CONTRERAS");
    expect(html).toContain("원문 출처 열기");
    expect(html).toContain('href="https://ofac.treasury.gov/recent-actions/20261217"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("CLASSIFIED");
    expect(html).toContain("aspect-[1/1.414]");
  });

  it("영어 화면에는 한국어가 새지 않는다", () => {
    const html = render(true, [record()]);
    expect(html).toContain("OFFICIAL DISPATCH // PRIMARY RECORD");
    expect(html).toContain("SOURCE OF RECORD");
    expect(html).toContain("OPEN OFFICIAL SOURCE ↗");
    expect(html).toContain("U.S. Treasury OFAC");
    expect(html).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("매칭 문서가 없으면 아무것도 그리지 않는다", () => {
    expect(render(false, [])).toBe("");
  });

  it("문서가 여러 건이면 이전·다음 안내를 붙인다", () => {
    const html = render(false, [record(), record({ id: "fr:2026-25813", docNumber: "2026-25813", source: "Federal Register" })]);
    expect(html).toContain("data-a4-pager");
    expect(html).toContain("1 / 2");
  });

  it("한국어 화면에 기관별 직통 출처 배지를 텍스트로 찍는다", () => {
    const ofac = render(false, [record()]);
    expect(ofac).toContain('data-agency-direct="ofac"');
    expect(ofac).toContain("미 재무부(OFAC) 직통");
    expect(ofac).toContain("#1b4d3e");

    const dod = render(false, [
      record({
        id: "dod:2026-1",
        sourceId: "dod",
        source: "U.S. DoD",
        agency: "U.S. Department of War (DoD)",
        sourceUrl: "https://www.war.gov/News/2026/1",
      }),
    ]);
    expect(dod).toContain('data-agency-direct="dod"');
    expect(dod).toContain("미 국방부(DoD) 직통");
    expect(dod).toContain("#1b365d");

    const federalRegister = render(false, [
      record({
        id: "fr:2026-25813",
        docNumber: "2026-25813",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "Federal Register",
      }),
    ]);
    expect(federalRegister).toContain('data-agency-direct="federal-register"');
    expect(federalRegister).toContain("미 연방관보 직통");
    expect(federalRegister).toContain("#6b1d2f");

    const generic = render(false, [
      record({
        id: "other:1",
        sourceId: "other" as never,
        source: "Some Agency Wire",
        agency: "",
      }),
    ]);
    expect(generic).toContain('data-agency-direct="generic"');
    expect(generic).toContain("공식 원문 직통");
  });

  it("영어 화면에는 직통 출처 배지를 영문으로만 찍는다", () => {
    const ofac = render(true, [record()]);
    expect(ofac).toContain('data-agency-direct="ofac"');
    expect(ofac).toContain("U.S. TREASURY (OFAC) DIRECT");

    const dod = render(true, [
      record({ id: "dod:2026-1", sourceId: "dod", source: "U.S. DoD", agency: "U.S. Department of War (DoD)" }),
    ]);
    expect(dod).toContain('data-agency-direct="dod"');
    expect(dod).toContain("U.S. DOD DIRECT");

    const federalRegister = render(true, [
      record({ id: "fr:1", sourceId: "federal-register", source: "Federal Register", agency: "Federal Register" }),
    ]);
    expect(federalRegister).toContain('data-agency-direct="federal-register"');
    expect(federalRegister).toContain("FEDERAL REGISTER DIRECT");

    const generic = render(true, [
      record({ id: "other:1", sourceId: "other" as never, source: "Some Agency Wire", agency: "" }),
    ]);
    expect(generic).toContain('data-agency-direct="generic"');
    expect(generic).toContain("OFFICIAL PUBLIC RECORD");
  });

  it("연방관보에 실렸어도 문서를 낸 당사자 기관을 직통 배지로 쓴다", () => {
    const state = render(false, [
      record({
        id: "fr:state-1",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "Department of State",
      }),
    ]);
    expect(state).toContain('data-agency-direct="state"');
    expect(state).toContain("미 국무부 직통");
    expect(state).not.toContain("미 연방관보 직통");

    const stateEn = render(true, [
      record({
        id: "fr:state-1",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "Department of State",
      }),
    ]);
    expect(stateEn).toContain("U.S. DEPT. OF STATE DIRECT");
    expect(stateEn).not.toContain("FEDERAL REGISTER DIRECT");
  });

  it("주요 발행 기관을 한국어·영문 직통 배지로 매핑한다", () => {
    const ko = (agency: string) => resolveAgencyDirectBadge({ agency }).ko;
    const en = (agency: string) => resolveAgencyDirectBadge({ agency }).en;

    expect(ko("Department of State")).toBe("미 국무부 직통");
    expect(en("Department of State")).toBe("U.S. DEPT. OF STATE DIRECT");
    expect(ko("U.S. Department of War (DoD)")).toBe("미 국방부(DoD) 직통");
    expect(ko("U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)")).toBe("미 재무부(OFAC) 직통");
    expect(ko("Department of the Treasury")).toBe("미 재무부 직통");
    expect(en("Department of the Treasury")).toBe("U.S. TREASURY DIRECT");
    expect(ko("Department of Commerce")).toBe("미 상무부 직통");
    expect(ko("Bureau of Industry and Security")).toBe("미 상무부(BIS) 직통");
    expect(en("Bureau of Industry and Security")).toBe("U.S. DEPT. OF COMMERCE (BIS) DIRECT");
    expect(ko("Commerce Department · Industry and Security Bureau")).toBe("미 상무부(BIS) 직통");
    expect(ko("industry-and-security-bureau")).toBe("미 상무부(BIS) 직통");
    expect(ko("BIS")).toBe("미 상무부(BIS) 직통");
    expect(ko("Department of Energy")).toBe("미 에너지부 직통");
    expect(ko("Executive Office of the President")).toBe("미 백악관 직통");
    expect(ko("White House")).toBe("미 백악관 직통");
    expect(en("White House")).toBe("U.S. WHITE HOUSE DIRECT");
    expect(ko("Federal Reserve")).toBe("미 연준(Fed) 직통");
    expect(en("Federal Reserve")).toBe("U.S. FEDERAL RESERVE DIRECT");
  });

  it("BIS 수출통제 문서는 A4 머리말에 BIS 직통 배지와 수출통제 표시를 함께 단다", () => {
    const html = render(false, [
      record({
        id: "federal-register:2026-23999",
        docNumber: "2026-23999",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "Commerce Department · Industry and Security Bureau",
        title: "Additions to the Entity List",
        sourceUrl: "https://www.federalregister.gov/documents/2026/11/25/2026-23999/additions-to-the-entity-list",
        bisExportControl: { matched: true, entityList: true, topics: ["entity-list", "ear"], score: 7 },
      }),
    ]);
    expect(html).toContain('data-agency-direct="bis"');
    expect(html).toContain("미 상무부(BIS) 직통");
    expect(html).toContain("data-bis-export-control-badge=\"entity-list\"");
    expect(html).toContain("BIS 수출통제 · Entity List");

    const en = render(true, [
      record({
        id: "federal-register:2026-23999",
        docNumber: "2026-23999",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "Commerce Department · Industry and Security Bureau",
        bisExportControl: { matched: true, entityList: false, topics: ["semiconductor"], score: 3 },
      }),
    ]);
    expect(en).toContain("U.S. DEPT. OF COMMERCE (BIS) DIRECT");
    expect(en).toContain("BIS EXPORT CONTROL");
    expect(en).not.toContain("BIS 수출통제");
  });

  it("매핑에 없는 기관명은 기관 원문 그대로 직통 배지를 만든다", () => {
    const ita = render(false, [
      record({
        id: "fr:ita-1",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "International Trade Administration",
      }),
    ]);
    expect(ita).toContain('data-agency-direct="agency"');
    expect(ita).toContain("International Trade Administration 직통");
    expect(ita).not.toContain("연방관보");

    const coastGuard = resolveAgencyDirectBadge({ agency: "Coast Guard" });
    expect(coastGuard.ko).toBe("Coast Guard 직통");
    expect(coastGuard.en).toBe("COAST GUARD DIRECT");
  });

  it("당사자 기관이 비었을 때만 sourceId 기준으로 직통 배지를 떨어뜨린다", () => {
    expect(resolveAgencyDirectBadge({ sourceId: "federal-register", agency: "" }).ko).toBe("미 연방관보 직통");
    expect(resolveAgencyDirectBadge({ sourceId: "federal-register", agency: "   " }).en).toBe("FEDERAL REGISTER DIRECT");
    expect(resolveAgencyDirectBadge({ sourceId: "dod", agency: null }).ko).toBe("미 국방부(DoD) 직통");
    expect(resolveAgencyDirectBadge({ sourceId: "ofac", agency: null }).ko).toBe("미 재무부(OFAC) 직통");
    expect(resolveAgencyDirectBadge({ sourceId: "ofac", agency: null }).en).toBe("U.S. TREASURY (OFAC) DIRECT");
    expect(resolveAgencyDirectBadge({ sourceId: "other" as never, agency: null }).ko).toBe("공식 원문 직통");
  });

  it("기관 인장 그림 없이 텍스트 배지와 타자기 헤더만 남긴다", () => {
    const html = render(false, [record()]);
    expect(html).not.toContain("data-agency-seal");
    expect(html).not.toContain("<svg");
    expect(html).toContain("OFFICIAL DISPATCH // PRIMARY RECORD");
  });

  it("sourceId가 없어도 출처·기관 문자열로 직통 배지를 고른다", () => {
    expect(resolveDirectAgencyKind({ source: "war.gov", agency: "U.S. Department of War" })).toBe("dod");
    expect(resolveDirectAgencyKind({ agency: "U.S. Department of Defense" })).toBe("dod");
    expect(resolveDirectAgencyKind({ source: "U.S. Treasury OFAC" })).toBe("ofac");
    expect(resolveDirectAgencyKind({ agency: "Office of Foreign Assets Control" })).toBe("ofac");
    expect(resolveDirectAgencyKind({ source: "Federal Register" })).toBe("federal-register");
    expect(resolveDirectAgencyKind({ source: "Unknown Wire" })).toBe("generic");
  });

  it("머리말 직통 배지 옆에 원문 바로가기 버튼을 단다", () => {
    const ko = render(false, [record()]);
    expect(ko).toContain("data-a4-head-source-link");
    expect(ko).toContain("원문 열기 ↗");
    expect(ko).toMatch(/<a[^>]*href="https:\/\/ofac\.treasury\.gov\/recent-actions\/20261217"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*data-a4-head-source-link/);
    expect(ko).not.toContain(">https://ofac.treasury.gov/recent-actions/20261217<");

    const en = render(true, [record()]);
    expect(en).toContain("data-a4-head-source-link");
    expect(en).toContain("OPEN ORIGINAL ↗");
  });

  it("국방부 조달·UN 안보리·IAEA 직통 배지를 더 단다", () => {
    const contracts = resolveAgencyDirectBadge({ agency: "U.S. Department of Defense · Contracts" });
    expect(contracts).toMatchObject({ kind: "dod-contracts", ko: "미 국방부 조달 직통", en: "U.S. DOD CONTRACTS DIRECT" });
    const unsc = resolveAgencyDirectBadge({ agency: "UN Security Council" });
    expect(unsc).toMatchObject({ kind: "unsc", ko: "UN 안보리 직통", en: "UN SECURITY COUNCIL DIRECT" });
    const iaea = resolveAgencyDirectBadge({ agency: "International Atomic Energy Agency (IAEA)" });
    expect(iaea).toMatchObject({ kind: "iaea", ko: "IAEA 직통", en: "IAEA DIRECT" });

    expect(resolveDirectAgencyKind({ sourceId: "dod-contracts" })).toBe("dod-contracts");
    expect(resolveDirectAgencyKind({ sourceId: "unsc" })).toBe("unsc");
    expect(resolveDirectAgencyKind({ sourceId: "iaea" })).toBe("iaea");
    expect(resolveDirectAgencyKind({ source: "U.S. DoD Contracts" })).toBe("dod-contracts");
    expect(resolveDirectAgencyKind({ agency: "UN Security Council" })).toBe("unsc");
    expect(resolveDirectAgencyKind({ agency: "IAEA" })).toBe("iaea");

    const ko = render(false, [
      record({
        id: "dod-contracts:4681998:04",
        sourceId: "dod-contracts",
        source: "U.S. DoD Contracts",
        agency: "U.S. Department of Defense · Contracts",
      }),
    ]);
    expect(ko).toContain('data-agency-direct="dod-contracts"');
    expect(ko).toContain("미 국방부 조달 직통");
    expect(ko).toContain("원문 열기 ↗");

    const unscKo = render(false, [
      record({ id: "unsc:SC16550", sourceId: "unsc", source: "UN Security Council", agency: "UN Security Council" }),
    ]);
    expect(unscKo).toContain('data-agency-direct="unsc"');
    expect(unscKo).toContain("UN 안보리 직통");

    const iaeaKo = render(false, [
      record({
        id: "iaea:290877",
        sourceId: "iaea",
        source: "IAEA",
        agency: "International Atomic Energy Agency (IAEA)",
      }),
    ]);
    expect(iaeaKo).toContain('data-agency-direct="iaea"');
    expect(iaeaKo).toContain("IAEA 직통");

    const en = render(true, [
      record({
        id: "dod-contracts:4681998:04",
        sourceId: "dod-contracts",
        source: "U.S. DoD Contracts",
        agency: "U.S. Department of Defense · Contracts",
      }),
    ]);
    expect(en).toContain("U.S. DOD CONTRACTS DIRECT");
  });

  it("한국어 화면에는 번역 보기·원문 보기 토글을 두고 번역 보기가 기본이다", () => {
    const ko = render(false, [record()]);
    expect(ko).toContain("data-a4-view-toggle");
    expect(ko).toContain('data-a4-view="translated"');
    expect(ko).toContain('data-a4-view="original"');
    expect(ko).toContain("번역 보기");
    expect(ko).toContain("원문 보기");
    // 서버 첫 렌더에서는 번역이 오기 전이라 원문을 보여 주고, 번역 보기 단추가 눌린 상태다
    expect(ko).toMatch(/data-a4-view="translated"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-a4-view="translated"/);
    expect(ko).toContain("Venezuela-related Designation Removal");

    const en = render(true, [record()]);
    expect(en).not.toContain("data-a4-view-toggle");
    expect(en).not.toContain("번역 보기");
  });

  it("긴 원문 발췌는 번역 글자 상한 안의 문장 덩어리로 나누고 합치면 원문과 같다", () => {
    const sentences = Array.from({ length: 30 }, (_, i) => `Sentence ${i + 1} describes the contract award in detail.`);
    const text = sentences.join(" ");
    expect(text.length).toBeGreaterThan(1100);
    const chunks = splitTranslationChunks(text, 400);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 400)).toBe(true);
    expect(chunks.join(" ")).toBe(text);
    expect(splitTranslationChunks("short text")).toEqual(["short text"]);
    expect(splitTranslationChunks("   ")).toEqual([]);
    const longWord = "A".repeat(900);
    expect(splitTranslationChunks(longWord, 400).every((c) => c.length <= 400)).toBe(true);
  });

  it("원문 주소가 비었거나 http(s)가 아니면 머리말·하단 링크를 그리지 않는다", () => {
    for (const bad of ["", "   ", "javascript:alert(1)", "data:text/html,hi", "/relative/path"]) {
      const html = render(false, [record({ sourceUrl: bad })]);
      expect(html).not.toContain("data-a4-head-source-link");
      expect(html).not.toContain("data-a4-source-link");
      expect(html).not.toContain("javascript:");
      expect(html).not.toContain("원문 열기 ↗");
    }
    expect(safeHttpUrl("https://www.war.gov/News/2026/1")).toBe("https://www.war.gov/News/2026/1");
    expect(safeHttpUrl("http://example.com/a")).toBe("http://example.com/a");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("  ")).toBeNull();
  });
});

describe("A4 군사 하드 급보 — 같은 A4 틀 안의 군사 보고서 머리말·인장·미디어·작전지역 이동", () => {
  function hardFlashRecord(over: Partial<OfficialRecord> = {}): OfficialRecord {
    return record({
      id: "docs:mil-1",
      docNumber: "mil-1",
      sourceId: "dod",
      source: "U.S. Central Command Press Release",
      agency: "U.S. Central Command",
      title: "U.S. Central Command Conducts Strike Against Houthi Targets",
      summary: "U.S. Central Command forces conducted a strike on Houthi targets in the Red Sea.",
      excerpt: "",
      sourceUrl: "https://www.centcom.mil/MEDIA/PRESS-RELEASES/Article/123/centcom-strike/",
      mediaUrl: "https://media.defense.gov/2026/Dec/21/2004046735/600/400/0/strike.JPG",
      mediaType: "image",
      hardFlash: {
        kind: "military-hard",
        partyStatement: true,
        hits: ["strike", "strikes against"],
        operationLocation: {
          placeId: "red sea",
          nameKo: "홍해",
          nameEn: "Red Sea",
          lat: 20.0,
          lng: 38.0,
          precision: "region",
        },
      },
      ...over,
    });
  }

  it("한국어 화면에 군사 급보 머리말·분류 바·당사자 인장·사진·작전지역 flyTo 버튼을 찍는다", () => {
    const html = render(false, [hardFlashRecord()]);
    expect(html).toContain("data-a4-hardflash-head");
    expect(html).toContain("군사 하드 급보 // 공식 군사 보고서");
    expect(html).toContain("data-a4-hardflash-class-bar");
    expect(html).toContain("하드 급보 · 군 공식 발표 · TIER-1");
    expect(html).toContain("data-a4-hardflash-agency");
    expect(html).toContain("U.S. Central Command");
    expect(html).toContain("data-a4-hardflash-date");
    expect(html).toContain("2026-12-17 00:00 UTC");
    expect(html).toContain("data-a4-hardflash-doc-number");
    expect(html).toContain("mil-1");
    expect(html).toContain("공식 원문 열기 ↗");
    expect(html).toContain("data-a4-party-seal");
    expect(html).toContain("당사자 성명 · 독립 교차확인 대기");
    expect(html).toContain('data-doc-media="image"');
    expect(html).toContain("media.defense.gov");
    expect(html).toContain('data-a4-operation-location="red sea"');
    expect(html).toContain("홍해");
    expect(html).toContain("data-a4-operation-flyto");
    expect(html).toContain("작전지역 이동 (flyTo) + 시뻘건 파동");
    expect(html).toContain("data-a4-close");
    expect(html).toContain("aspect-[1/1.414]");
    expect(html).not.toContain("CLASSIFIED");
  });

  it("영어 화면에는 군사 급보 머리말·인장이 영문만으로 찍힌다", () => {
    const html = render(true, [hardFlashRecord({ mediaUrl: undefined, mediaType: undefined })]);
    expect(html).toContain("MILITARY HARD FLASH // OFFICIAL DISPATCH");
    expect(html).toContain("PARTY STATEMENT · AWAITING INDEPENDENT CONFIRMATION");
    expect(html).toContain("OPEN OFFICIAL SOURCE ↗");
    expect(html).toContain("MOVE TO OPERATION AREA (flyTo) + RED PULSE");
    expect(html).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("일반 1차 원문에는 군사 급보 머리말·인장·작전지역 버튼이 붙지 않는다", () => {
    const html = render(false, [record()]);
    expect(html).not.toContain("data-a4-hardflash-head");
    expect(html).not.toContain("data-a4-party-seal");
    expect(html).not.toContain("data-a4-operation-flyto");
    expect(html).toContain("PRIMARY RECORD · VERIFIED OSINT");
  });

  it("당사자 발표가 아니면 붉은 인장을 달지 않고, 좌표·사진이 없으면 그 칸을 비운다", () => {
    const noSeal = render(false, [
      hardFlashRecord({
        mediaUrl: undefined,
        mediaType: undefined,
        hardFlash: { kind: "military-hard", partyStatement: false, hits: ["strike"] },
      }),
    ]);
    expect(noSeal).not.toContain("data-a4-party-seal");
    expect(noSeal).not.toContain("data-a4-operation-location");
    expect(noSeal).not.toContain("data-doc-media=");
  });

  it("작전지역 버튼은 창을 닫고 flyTo 요청을 pulse와 함께 남긴다", () => {
    const src = readFileSync(new URL("./OfficialRecordA4Modal.tsx", import.meta.url), "utf8");
    expect(src).toContain("requestGlobeFlight({ lat: opLocation.lat, lng: opLocation.lng, pulse: true })");
    expect(src).toContain("onClose();");
    expect(src).toContain("<DocMediaPreview");
  });
});

describe("A4 상단 3줄 팩트 접힘 토글 블록과 원문 전문", () => {
  function renderFactBlock(en: boolean, rec: OfficialRecord, open: boolean): string {
    const fact = buildA4FactBlock(rec, { en, title: rec.title });
    return renderToStaticMarkup(createElement(A4FactBlock, { en, fact, open, onToggle: () => {} }));
  }

  it("한국어 화면은 3줄 팩트를 기본 접힘으로 두고 한 줄 버튼만 찍는다", () => {
    const html = render(false, [record()]);
    expect(html).toContain("data-a4-fact-block");
    expect(html).toContain("data-a4-fact-toggle");
    expect(html).toContain('data-a4-fact-open="false"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="a4-fact-lines"');
    expect(html).toContain("⚡ 3줄 팩트 보기");
    expect(html).not.toContain("⚡ 3줄 팩트 접기");
    // 접힌 상태에서는 세 줄과 본문을 그리지 않는다
    expect(html).not.toContain("data-a4-fact-lines");
    expect(html).not.toContain('data-a4-fact-line="1"');
    expect(html).not.toContain('data-a4-fact-line="2"');
    expect(html).not.toContain('data-a4-fact-line="3"');
    expect(html).not.toContain("무슨 일:");
    // 원문 페이지의 전문을 아직 받기 전이다
    expect(html).toContain('data-a4-fulltext-status="loading"');
    expect(html).toContain("원문 페이지에서 전문 불러오는 중…");
  });

  it("영어 화면은 3줄 팩트를 기본 접힘으로 두고 영문 버튼만 찍는다", () => {
    const html = render(true, [record()]);
    expect(html).toContain("⚡ Show 3-line facts");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("data-a4-fact-line");
    expect(html).not.toMatch(/[\uac00-\ud7a3]/);
    expect(html).toContain("Loading full text from the official page…");
  });

  it("펼치면 [접기] 버튼과 세 줄을 찍는다 — 원문 값만 쓰고 없는 수치는 밝힌다", () => {
    const html = renderFactBlock(false, record(), true);
    expect(html).toContain('data-a4-fact-open="true"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("⚡ 3줄 팩트 접기");
    expect(html).toContain('id="a4-fact-lines"');
    expect(html).toContain('data-a4-fact-line="1"');
    expect(html).toContain('data-a4-fact-line="2"');
    expect(html).toContain('data-a4-fact-line="3"');
    // 1줄: 날짜·출처·제목, 원문에 수치가 없으면 없다고 밝힌다
    expect(html).toContain("무슨 일: 2026-12-17 · U.S. Treasury OFAC · Venezuela-related Designation Removal");
    expect(html).toContain("핵심 수치: 원문에 적힌 수치 없음");
    // 2줄: 매칭된 심볼·시장이 없으면 미연결
    expect(html).toContain("연관 시장: 미연결 (매칭된 심볼·예측시장 없음)");
    // 3줄: 단일 공식 출처·독립 교차확인 없음·투자 권유 금지
    expect(html).toContain("미확인/주의: 단일 공식 출처 · 독립 교차확인 없음");
    expect(html).toContain("매수·매도 의견 아님");
  });

  it("원문에 적힌 금액·개수는 1줄에 그대로 싣는다", () => {
    const html = renderFactBlock(
      false,
      record({
        title: "BIS Entity List addition",
        summary: "The rule covers 12 entities and a $250 million penalty cap.",
        excerpt: "",
      }),
      true,
    );
    expect(html).toContain("핵심 수치: 12 entities / $250 million");
  });

  it("실제 매칭된 티커·예측시장은 2줄에 적고, 당사자 발표는 교차확인 대기로 찍는다", () => {
    const tickers = renderFactBlock(false, record({ tickers: ["LMT", "RTX"] }), true);
    expect(tickers).toContain("연관 자산·예측시장: LMT, RTX (원문에 적힌 티커)");
    expect(tickers).not.toContain("연관 시장: 미연결");

    const party = renderFactBlock(
      false,
      record({ hardFlash: { kind: "military-hard", partyStatement: true, hits: ["strike"] } }),
      true,
    );
    expect(party).toContain("미확인/주의: 당사자 발표 · 독립 교차확인 대기 · 매수·매도 의견 아님");
  });

  it("영어 화면을 펼치면 영문 [Hide] 버튼과 영문 세 줄만 찍는다", () => {
    const html = renderFactBlock(true, record({ tickers: ["NOC"] }), true);
    expect(html).toContain("⚡ Hide 3-line facts");
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("WHAT: 2026-12-17 · U.S. Treasury OFAC · Venezuela-related Designation Removal");
    expect(html).toContain("RELATED ASSET / MARKET: NOC (tickers in source text)");
    expect(html).toContain("not investment advice");
    expect(html).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("토글 클릭은 펼침·접힘을 오가고 문서가 바뀌면 다시 접힌다", () => {
    let open = false;
    open = a4FactOpenReducer(open, "toggle");
    expect(open).toBe(true);
    open = a4FactOpenReducer(open, "toggle");
    expect(open).toBe(false);
    open = a4FactOpenReducer(open, "toggle");
    expect(open).toBe(true);
    open = a4FactOpenReducer(open, "record-changed");
    expect(open).toBe(false);

    // 모달은 초기 접힘으로 두고, 토글 클릭과 문서(id·원문 주소) 변경에 이 전이를 연결한다
    const src = readFileSync(new URL("./OfficialRecordA4Modal.tsx", import.meta.url), "utf8");
    expect(src).toContain("useReducer(a4FactOpenReducer, false)");
    expect(src).toContain("dispatchFactOpen(\"toggle\")");
    expect(src).toContain("dispatchFactOpen(\"record-changed\")");
    expect(src).toContain("`${record.id}\\u0000${record.sourceUrl}`");
    expect(src).toContain("<A4FactBlock");
  });

  it("문서가 여러 건이어도 각 문서의 3줄 팩트는 기본 접힘이다", () => {
    const html = render(false, [
      record(),
      record({ id: "fr:2026-25813", docNumber: "2026-25813", source: "Federal Register", sourceUrl: "https://www.federalregister.gov/d/2026-25813" }),
    ]);
    expect(html).toContain("⚡ 3줄 팩트 보기");
    expect(html).not.toContain("data-a4-fact-line");
  });

  it("PDF 원문 주소는 전문을 받으러 가지 않고 기존 발췌를 그대로 둔다", () => {
    const html = render(false, [
      record({ sourceUrl: "https://www.war.gov/News/Releases/Release.pdf", excerpt: "Short feed excerpt." }),
    ]);
    expect(html).not.toContain('data-a4-fulltext-status="loading"');
    expect(html).not.toContain("data-a4-fulltext");
    expect(html).toContain("원문 발췌 // TEXT EXCERPT");
    expect(html).toContain("Short feed excerpt.");
    expect(html).toContain("원문 열기 ↗");
  });
});

/** data-* 속성을 단 div 하나의 바깥 HTML을 중첩 깊이를 세어 잘라 낸다 */
function divSliceByAttr(html: string, attr: string): string {
  const anchor = html.indexOf(attr);
  if (anchor < 0) return "";
  const openStart = html.lastIndexOf("<div", anchor);
  const tagRe = /<\/?div\b[^>]*>/g;
  tagRe.lastIndex = openStart;
  let depth = 0;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html))) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) return html.slice(openStart, match.index + match[0].length);
  }
  return "";
}

describe("A4 원문 고정 상단 바 슬림화 — 긴 제목·메타·3줄 팩트·전문은 본문과 함께 스크롤한다", () => {
  const longTitle =
    "Bureau of Industry and Security Designation of Additional Entities Pursuant to the Iran Freedom and Counter-Proliferation Act and Related Sanctions Authorities Affecting Transshipment Networks Across Multiple Jurisdictions";

  it("고정 상단 바는 기관 배지·닫기만 담은 슬림 1줄(h-11)이고 긴 제목·메타·3줄 팩트·전문은 스크롤 영역 안쪽에 있다", () => {
    const html = render(false, [record({ title: longTitle })]);
    const topbar = divSliceByAttr(html, "data-a4-topbar");
    const scroll = divSliceByAttr(html, "data-a4-scroll");
    expect(topbar).not.toBe("");
    expect(scroll).not.toBe("");

    // 고정 상단 바 — 44px(h-11) 한 줄, 스크롤 밖(shrink-0)에 기관 배지와 닫기 버튼만 둔다
    expect(topbar).toMatch(/class="[^"]*\bh-11\b[^"]*\bshrink-0\b/);
    expect(topbar).toContain("data-agency-direct=\"ofac\"");
    expect(topbar).toContain("미 재무부(OFAC) 직통");
    expect(topbar).toContain("data-a4-close");
    expect(topbar).not.toContain("data-a4-title");
    expect(topbar).not.toContain(longTitle);
    expect(topbar).not.toContain("SUBJECT // TITLE");
    expect(topbar).not.toContain("FROM:");
    expect(topbar).not.toContain("data-a4-fact-block");
    expect(topbar).not.toContain("data-a4-fulltext");

    // 스크롤 영역 — 긴 제목·날짜/번호 메타·3줄 팩트 토글·전문이 모두 여기 안에 있다
    expect(scroll).toMatch(/class="[^"]*overflow-y-auto/);
    expect(scroll).toContain("data-a4-dispatch-head");
    expect(scroll).toContain("data-a4-title");
    expect(scroll).toContain(longTitle);
    expect(scroll).toContain("제목 // SUBJECT");
    expect(scroll).toContain("FROM:");
    expect(scroll).toContain("data-a4-doc-number");
    expect(scroll).toContain("CLASS: TIER-1");
    expect(scroll).toContain("data-a4-fact-block");
    expect(scroll).toContain('data-a4-fact-open="false"');
    expect(scroll).toContain("data-a4-fulltext-status=\"loading\"");
    expect(scroll).toContain("data-a4-source-block");
    expect(scroll).not.toContain("data-a4-pager");

    // 순서 — 고정 상단 바 → 스크롤 영역 → (문서가 여러 건일 때만) 하단 페이저
    expect(html.indexOf("data-a4-topbar")).toBeLessThan(html.indexOf("data-a4-scroll"));
    expect(html.indexOf("data-a4-title")).toBeGreaterThan(html.indexOf("data-a4-scroll"));
  });

  it("영어 화면에서도 긴 제목은 스크롤 영역 안에 있고 고정 상단 바에는 영문 기관 배지만 있다", () => {
    const html = render(true, [record({ title: longTitle })]);
    const topbar = divSliceByAttr(html, "data-a4-topbar");
    const scroll = divSliceByAttr(html, "data-a4-scroll");
    expect(topbar).toContain("U.S. TREASURY (OFAC) DIRECT");
    expect(topbar).toContain("data-a4-close");
    expect(topbar).not.toContain(longTitle);
    expect(topbar).not.toContain("SUBJECT // TITLE");
    expect(scroll).toContain("SUBJECT // TITLE");
    expect(scroll).toContain(longTitle);
    expect(scroll).toContain("data-a4-title");
    expect(scroll).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("군사 하드 급보 머리말·인장도 고정 바가 아니라 스크롤 영역에서 본문과 함께 올라간다", () => {
    const html = render(false, [
      record({
        id: "docs:mil-1",
        docNumber: "mil-1",
        sourceId: "dod",
        source: "U.S. Central Command Press Release",
        agency: "U.S. Central Command",
        title: longTitle,
        excerpt: "",
        sourceUrl: "https://www.centcom.mil/MEDIA/PRESS-RELEASES/Article/123/centcom-strike/",
        hardFlash: { kind: "military-hard", partyStatement: true, hits: ["strike"] },
      }),
    ]);
    const topbar = divSliceByAttr(html, "data-a4-topbar");
    const scroll = divSliceByAttr(html, "data-a4-scroll");
    expect(topbar).toContain("data-a4-topbar-hardflash");
    expect(topbar).not.toContain("data-a4-hardflash-head");
    expect(topbar).not.toContain(longTitle);
    expect(scroll).toContain("data-a4-hardflash-head");
    expect(scroll).toContain("data-a4-hardflash-title");
    expect(scroll).toContain("data-a4-party-seal");
    expect(scroll).toContain("data-a4-title");
    expect(scroll).toContain(longTitle);
  });

  it("문서가 여러 건이면 하단 페이저만 스크롤 밖에 남고 제목·본문은 스크롤 안쪽이다", () => {
    const html = render(false, [
      record({ title: longTitle }),
      record({ id: "fr:2026-25813", docNumber: "2026-25813", source: "Federal Register", sourceUrl: "https://www.federalregister.gov/d/2026-25813" }),
    ]);
    const scroll = divSliceByAttr(html, "data-a4-scroll");
    expect(scroll).not.toContain("data-a4-pager");
    expect(html).toContain("data-a4-pager");
    expect(html.indexOf("data-a4-pager")).toBeGreaterThan(html.indexOf("data-a4-source-block"));
    expect(scroll).toContain(longTitle);
  });

  it("닫기 ×·Escape·바깥 클릭은 기존처럼 handleClose로 모여 defense-doc-filed 이벤트(#1116)와 useDialog 접근성을 보존한다", () => {
    const src = readFileSync(new URL("./OfficialRecordA4Modal.tsx", import.meta.url), "utf8");
    // #1116 — 닫기 경로는 모두 handleClose를 거치고, 국방부·군 공식 발표면 이벤트를 쏜다
    expect(src).toContain("const dialogRef = useDialog<HTMLDivElement>({ open, onClose: handleClose });");
    expect(src).toContain("if (rec && isDefenseRecord(rec)) emitDefenseDocFiledEvent({ docNumber: rec.docNumber, sourceId: rec.sourceId });");
    expect(src).toMatch(/<button\s+type="button"\s+onClick=\{handleClose\}[\s\S]{0,400}?data-a4-close/);
    expect(src).toContain("event.stopPropagation();");
    // #1110 — 3줄 팩트는 기본 접힘 상태로 스크롤 영역 안에 둔다
    expect(src).toContain("useReducer(a4FactOpenReducer, false)");
    expect(src).toMatch(/data-a4-scroll[\s\S]*?data-a4-title/);
    expect(src).toMatch(/data-a4-title[\s\S]*?<A4FactBlock/);
    expect(src).toMatch(/<A4FactBlock[\s\S]*?<\/div>\s*<\/div>\s*\{records\.length > 1/);
  });
});

describe("A4에는 내용 전문만 (2026-12-23 필성 님)", () => {
  it("원문 전문을 받아 오면 요약 칸은 감춘다", () => {
    expect(shouldShowA4Summary({ summary: "OFAC removed one person.", excerpt: "", hasFulltext: true })).toBe(false);
  });
  it("전문이 없으면 요약을 쓰되, 발췌가 요약을 그대로 담으면 한 번만 보인다", () => {
    expect(shouldShowA4Summary({ summary: "OFAC removed one person.", excerpt: "", hasFulltext: false })).toBe(true);
    expect(shouldShowA4Summary({ summary: "OFAC removed one person…", excerpt: "OFAC removed one person from the SDN List today.", hasFulltext: false })).toBe(false);
    expect(shouldShowA4Summary({ summary: "", excerpt: "x", hasFulltext: false })).toBe(false);
  });
  it("발췌가 길어도 늘 원문 전문을 청한다", () => {
    const src = readFileSync("src/components/globe/OfficialRecordA4Modal.tsx", "utf8");
    expect(src).toContain("excerptChars: 0");
  });
});
