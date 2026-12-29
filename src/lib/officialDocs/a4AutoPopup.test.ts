import { beforeEach, describe, expect, it } from "vitest";
import {
  a4PopupKeyOf,
  claimA4AutoPopup,
  classifyMilitaryHardFlashDoc,
  classifyMilitaryHardFlashRecord,
  classifyPrimaryGovernmentDoc,
  classifyPrimaryGovernmentRecord,
  collectA4AutoPopupCandidates,
  isA4CandidateFreshEnough,
  polledDocToOfficialRecord,
  resetA4AutoPopupClaimsForTests,
  wasA4AutoPopupClaimed,
} from "./a4AutoPopup";
import type { PolledDoc } from "./matchPolled";
import type { OfficialRecord } from "@/lib/officialRecords";

function doc(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "d1",
    issuerId: "us",
    kind: "press-release",
    weight: "unilateral",
    title: "U.S. Central Command Conducts Strike Against Houthi Targets",
    url: "https://www.centcom.mil/MEDIA/PRESS-RELEASES/Press-Release-View/Article/123/centcom-strike/",
    publishedAt: "2026-12-21T03:00:00.000Z",
    summary: "U.S. Central Command forces conducted a strike on Houthi targets in the Red Sea.",
    tags: "",
    feed: "미 중부사령부(CENTCOM) 보도자료(대이란·호르무즈 작전)",
    agency: "U.S. Central Command",
    ...over,
  };
}

function record(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "ofac:OFAC-20261221",
    docNumber: "OFAC-20261221",
    agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
    source: "U.S. Treasury OFAC",
    sourceId: "ofac",
    publishedAt: "2026-12-21T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Sanctions Designation of a Tanker Operator Supporting Iran",
    summary: "OFAC designated one entity for supporting Iran's petroleum trade.",
    excerpt: "The following entity has been added to the SDN List.",
    sourceUrl: "https://ofac.treasury.gov/recent-actions/20261221",
    countries: ["IR"],
    matchedKeywords: ["sanctions", "ofac", "sdn list"],
    ...over,
  };
}

describe("군사 하드 급보 분류", () => {
  it("실전 타격·요격 글을 하드 급보로 고르고 당사자 인장·검증 지명 좌표를 붙인다", () => {
    const strike = classifyMilitaryHardFlashDoc(doc());
    expect(strike).not.toBeNull();
    expect(strike).toMatchObject({
      kind: "military-hard",
      partyStatement: true,
    });
    expect(strike!.hits.length).toBeGreaterThan(0);
    // 제목·요약에 명시된 검증된 지명(홍해)만 좌표로 쓴다
    expect(strike!.operationLocation).toMatchObject({ placeId: "red sea" });

    const intercept = classifyMilitaryHardFlashDoc(
      doc({
        id: "d2",
        title: "USS Carney Intercepts Drones Launched from Yemen",
        summary: "U.S. Navy destroyer intercepted multiple drones over the Red Sea.",
        url: "https://www.navy.mil/Press-Office/News-Stories/Article/456/",
        feed: "미 해군(Navy) 작전·전개 소식",
        agency: "U.S. Navy",
      }),
    );
    expect(intercept).not.toBeNull();
    expect(intercept!.hits.join(" ")).toMatch(/intercept/);
  });

  it("영공·해협 침범, 미사일·핵 발사, 긴급 동원·봉쇄·나포를 통과시킨다", () => {
    const cases = [
      doc({ title: "PLA Aircraft Enter Taiwan ADIZ in Largest Incursion This Month", summary: "", url: "https://www.pacom.mil/News/1" }),
      doc({ title: "DPRK Launches Ballistic Missile into the Sea of Japan", summary: "", url: "https://www.pacom.mil/News/2" }),
      doc({ title: "Russia conducts nuclear test launch", summary: "", url: "https://www.eucom.mil/x" }),
      doc({ title: "CENTCOM forces seize tanker carrying illicit oil", summary: "", url: "https://www.centcom.mil/x" }),
      doc({ title: "Navy announces maritime blockade of the strait", summary: "", url: "https://www.navy.mil/x" }),
      doc({ title: "President orders emergency mobilization of reserve forces", summary: "", url: "https://www.war.gov/x" }),
    ];
    for (const d of cases) {
      expect(classifyMilitaryHardFlashDoc(d), d.title).not.toBeNull();
    }
  });

  it("방산 계약·정례 브리핑·일상 훈련·기념식·순찰·항모전단 전개는 띄우지 않는다", () => {
    const excluded = [
      doc({ title: "Contracts for Dec. 19, 2026", summary: "Lockheed Martin…", url: "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400", feed: "미 국방부 일일 방산 계약(Contracts)" }),
      doc({ title: "Pentagon Press Briefing by the Press Secretary", summary: "", url: "https://www.war.gov/x" }),
      doc({ title: "U.S., Japan Begin Exercise Keen Sword 2026", summary: "The exercise includes missile defense drills.", url: "https://www.pacom.mil/x" }),
      doc({ title: "Live-fire exercise held at Okinawa range", summary: "", url: "https://www.marines.mil/x" }),
      doc({ title: "Change of Command Ceremony at Camp Humphreys", summary: "", url: "https://www.usfk.mil/x" }),
      doc({ title: "Destroyer patrols South China Sea", summary: "", url: "https://www.c7f.navy.mil/x" }),
      doc({ title: "Carrier Strike Group enters South China Sea", summary: "", url: "https://www.c7f.navy.mil/y" }),
      doc({ title: "USS Ronald Reagan arrives in Guam for port visit", summary: "", url: "https://www.navy.mil/x" }),
    ];
    for (const d of excluded) {
      expect(classifyMilitaryHardFlashDoc(d), d.title).toBeNull();
    }
  });

  it("마약·밀수·불법조업 단속을 위한 나포·검문은 군사 급보에서 뺀다(상-1)", () => {
    const cocaine = doc({
      id: "uscg-cocaine",
      title: "Coast Guard seizes fishing boat with 2,000 kg of cocaine",
      summary: "The Coast Guard detained three suspects.",
      url: "https://public.govdelivery.com/accounts/USDHSUSCG/bulletins/1",
      feed: "U.S. Coast Guard",
      agency: "U.S. Coast Guard",
    });
    expect(classifyMilitaryHardFlashDoc(cocaine)).toBeNull();

    const illegalFishing = doc({
      ...cocaine,
      id: "uscg-fishing",
      title: "Coast Guard boards fishing boat for illegal fishing",
      summary: "",
    });
    expect(classifyMilitaryHardFlashDoc(illegalFishing)).toBeNull();

    // 마약 문맥이 요약에만 있어도 단속 나포는 빠진다
    const summaryOnly = doc({
      ...cocaine,
      id: "uscg-cocaine-2",
      title: "Coast Guard seizes fishing vessel carrying contraband",
      summary: "Crews found 2,000 kg of cocaine aboard the boat.",
    });
    expect(classifyMilitaryHardFlashDoc(summaryOnly)).toBeNull();

    const korean = doc({
      ...cocaine,
      id: "uscg-ko",
      title: "해안경비대, 마약 실은 어선 나포",
      summary: "",
    });
    expect(classifyMilitaryHardFlashDoc(korean)).toBeNull();
  });

  it("회담·통화 요약(readout)·격퇴 보도, 요약의 낱말 하나로는 군사 급보를 열지 않는다(상-1)", () => {
    const readout = doc({
      id: "dod-readout",
      title: "Secretary of Defense readout of call with Israeli counterpart",
      summary: "They discussed attacks on Israel and regional security.",
      url: "https://www.war.gov/News/Releases/Release/1",
      feed: "미 국방부(DoD) 보도자료",
      agency: "U.S. Department of War",
    });
    expect(classifyMilitaryHardFlashDoc(readout)).toBeNull();

    const spokeWith = doc({
      ...readout,
      id: "dod-spoke",
      title: "Readout of Secretary of Defense Hold Call With Japanese Defense Minister",
      summary: "The two discussed regional security.",
    });
    expect(classifyMilitaryHardFlashDoc(spokeWith)).toBeNull();

    const repel = doc({
      id: "tass-kursk",
      title: "Russian forces repel attack in Kursk region",
      summary: "Russia's defense ministry said its forces repelled the attack.",
      url: "https://tass.com/defense/1",
      feed: "타스(TASS) 국방·외교",
      agency: "TASS",
    });
    expect(classifyMilitaryHardFlashDoc(repel)).toBeNull();

    const repelKo = doc({
      ...repel,
      id: "tass-kursk-ko",
      title: "러시아군, 쿠르스크에서 우크라이나군 공격 격퇴",
      summary: "",
    });
    expect(classifyMilitaryHardFlashDoc(repelKo)).toBeNull();

    // 제목에는 실전 동사가 없고 요약에만 있는 경우 — 요약 낱말 하나로 띄우지 않는다
    const summaryOnly = doc({
      id: "navy-summary",
      title: "U.S. Navy destroyer arrives in Guam",
      summary: "The destroyer previously conducted strikes on Houthi targets in the Red Sea.",
    });
    expect(classifyMilitaryHardFlashDoc(summaryOnly)).toBeNull();
  });

  it("실제 군사 급보는 계속 띄운다 — 공습·미사일 타격·선박 나포·군함 피격(회귀)", () => {
    const cases = [
      doc({ id: "p1", title: "U.S. Forces Conduct Airstrikes Against Houthi Targets in Yemen", summary: "" }),
      doc({
        id: "p2",
        title: "Russian missile strike on Kyiv kills three",
        summary: "",
        url: "https://tass.com/defense/2",
        feed: "타스(TASS) 국방·외교",
        agency: "TASS",
      }),
      doc({ id: "p3", title: "Iran's IRGC Seizes Oil Tanker in Strait of Hormuz", summary: "", url: "https://www.centcom.mil/1" }),
      doc({ id: "p3b", title: "해군, 호르무즈에서 유조선 나포", summary: "", url: "https://www.navy.mil/kr2" }),
      doc({ id: "p4", title: "Houthi missile attack on US warship in Red Sea", summary: "", url: "https://www.centcom.mil/2" }),
      doc({ id: "p5", title: "미군 구축함, 홍해에서 탄도미사일 요격", summary: "", url: "https://www.navy.mil/kr" }),
      doc({ id: "p6", title: "Russia conducts nuclear test launch", summary: "", url: "https://www.eucom.mil/x" }),
      doc({ id: "p7", title: "NATO jets intercept Russian aircraft over Baltic", summary: "", url: "https://www.nato.int/x", feed: "NATO", agency: "NATO" }),
    ];
    for (const d of cases) {
      expect(classifyMilitaryHardFlashDoc(d), d.title).not.toBeNull();
    }
  });

  it("군이 아닌 기관 문서(국무부 등)는 군사 분기가 아니므로 null이다", () => {
    const state = doc({
      title: "U.S. Department of State Statement on Strikes in the Red Sea",
      url: "https://www.state.gov/briefings/1",
      feed: "미 국무부(State) 대변인 브리핑·연설",
      agency: "U.S. Department of State",
    });
    expect(classifyMilitaryHardFlashDoc(state)).toBeNull();
  });

  it("공식 사진·영상을 A4 레코드로 옮기고 hardFlash 표시를 붙인다", () => {
    const hit = classifyMilitaryHardFlashDoc(
      doc({
        mediaUrl: "https://media.defense.gov/2026/Dec/21/2004046735/600/400/0/strike.JPG",
        mediaType: "image",
        mediaThumbUrl: "https://media.defense.gov/2026/Dec/21/2004046735/120/80/0/strike.JPG",
      }),
    )!;
    const rec = polledDocToOfficialRecord(
      doc({
        mediaUrl: "https://media.defense.gov/2026/Dec/21/2004046735/600/400/0/strike.JPG",
        mediaType: "image",
      }),
      { kind: "military-hard", partyStatement: hit.partyStatement, hits: hit.hits, ...(hit.operationLocation ? { operationLocation: hit.operationLocation } : {}) },
    );
    expect(rec.hardFlash).toMatchObject({ kind: "military-hard", partyStatement: true });
    expect(rec.hardFlash?.operationLocation).toMatchObject({ placeId: "red sea" });
    expect(rec.mediaUrl).toContain("media.defense.gov");
    expect(rec.mediaType).toBe("image");
    expect(rec.sourceId).toBe("dod");
    expect(rec.sourceUrl).toBe(doc().url);
  });

  it("/api/official-records의 국방부 레코드도 하드 급보면 통과한다", () => {
    const dod = record({
      id: "dod:DoD-123",
      docNumber: "DoD-123",
      sourceId: "dod",
      source: "U.S. DoD",
      agency: "U.S. Department of War (DoD)",
      title: "U.S. Forces Conduct Strike Targeting al-Shabaab",
      summary: "",
      excerpt: "",
      sourceUrl: "https://www.war.gov/News/2026/1",
      countries: [],
      matchedKeywords: [],
    });
    const hit = classifyMilitaryHardFlashRecord(dod);
    expect(hit).not.toBeNull();
    expect(hit!.kind).toBe("military-hard");
  });
});

describe("비군사 고영향 정부 1차 원문 분류", () => {
  it("OFAC 제재 지정은 통과하고 해제·정정은 뺀다", () => {
    const hit = classifyPrimaryGovernmentRecord(record());
    expect(hit).toMatchObject({ kind: "primary-government", rule: "ofac-sanctions" });

    const removal = record({
      title: "Venezuela-related Designation Removal",
      summary: "OFAC removed one person from the SDN List.",
      excerpt: "The following deletions have been made to OFAC's SDN List.",
    });
    expect(classifyPrimaryGovernmentRecord(removal)).toBeNull();
  });

  it("BIS 수출통제는 통과하고 일상 정보수집 공고는 뺀다", () => {
    const bis = record({
      id: "fr:2026-1",
      docNumber: "2026-1",
      sourceId: "federal-register",
      source: "Federal Register",
      agency: "Industry and Security Bureau",
      title: "Additions to the Entity List and Revisions to Export Controls on Advanced Computing",
      summary: "BIS adds entities to the Entity List under the Export Administration Regulations.",
      excerpt: "",
      sourceUrl: "https://www.federalregister.gov/documents/2026/12/21/2026-1",
      bisExportControl: { matched: true, entityList: true, topics: ["entity-list", "advanced-computing"], score: 6 },
    });
    expect(classifyPrimaryGovernmentRecord(bis)).toMatchObject({ rule: "bis-export-control" });

    const routine = record({
      sourceId: "federal-register",
      source: "Federal Register",
      agency: "Industry and Security Bureau",
      title: "Agency Information Collection Activities; Proposed Collection",
      summary: "Comments are invited on a proposed information collection.",
      excerpt: "",
    });
    expect(classifyPrimaryGovernmentRecord(routine)).toBeNull();
  });

  it("대통령 행정명령·관세는 통과하고 기념 포고문·일반 관보 공고는 뺀다", () => {
    const eo = record({
      sourceId: "federal-register",
      source: "Federal Register",
      agency: "Executive Office of the President",
      title: "Executive Order on Imposing Sanctions on Foreign Financial Institutions",
      summary: "The order imposes sanctions and export restrictions on foreign banks.",
      excerpt: "",
      sourceUrl: "https://www.federalregister.gov/documents/2026/12/21/2026-2",
    });
    expect(classifyPrimaryGovernmentRecord(eo)).toMatchObject({ rule: "executive-order" });

    const tariff = record({
      sourceId: "federal-register",
      source: "Federal Register",
      agency: "Executive Office of the President",
      title: "Adjusting Imports of Steel and Aluminum Articles: Section 232 Tariffs",
      summary: "Proclamation adjusting tariffs on steel imports.",
      excerpt: "",
    });
    expect(classifyPrimaryGovernmentRecord(tariff)).toMatchObject({ rule: "tariff" });

    const ceremonial = record({
      sourceId: "federal-register",
      source: "Federal Register",
      agency: "Executive Office of the President",
      title: "Proclamation on National Day of Thanksgiving",
      summary: "A proclamation commemorating the national holiday.",
      excerpt: "",
    });
    expect(classifyPrimaryGovernmentRecord(ceremonial)).toBeNull();

    const generalNotice = record({
      sourceId: "federal-register",
      source: "Federal Register",
      agency: "Department of Commerce",
      title: "Submission for OMB Review; Comment Request",
      summary: "A routine notice.",
      excerpt: "",
      bisExportControl: undefined,
    });
    expect(classifyPrimaryGovernmentRecord(generalNotice)).toBeNull();

    // 상무부 일상 반덤핑·상계관세 예비판정은 대통령 조치가 아니다
    const antidumping = record({
      sourceId: "federal-register",
      source: "Federal Register",
      agency: "Department of Commerce",
      title: "Certain Steel Nails from Vietnam: Preliminary Antidumping Duty Determination",
      summary: "The Department preliminarily determines that countervailing duties apply to imports.",
      excerpt: "",
      bisExportControl: undefined,
    });
    expect(classifyPrimaryGovernmentRecord(antidumping)).toBeNull();
  });

  it("중앙은행 긴급 성명은 통과하고 정기 FOMC 성명은 뺀다", () => {
    const emergency = doc({
      id: "fed-1",
      issuerId: "us",
      title: "Federal Reserve issues emergency statement and announces unscheduled rate cut",
      summary: "The Federal Reserve Board announced emergency measures at an intermeeting meeting.",
      url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261221a.htm",
      feed: "미국 연준 · 통화정책 발표(FOMC 성명·의사록·경제전망)",
      agency: "Federal Reserve",
    });
    expect(classifyPrimaryGovernmentDoc(emergency)).toMatchObject({ rule: "central-bank-emergency" });

    const scheduled = doc({
      id: "fed-2",
      issuerId: "us",
      title: "Federal Reserve issues FOMC statement",
      summary: "Recent indicators suggest that economic activity has continued to expand.",
      url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261218a.htm",
      feed: "미국 연준 · 통화정책 발표(FOMC 성명·의사록·경제전망)",
      agency: "Federal Reserve",
    });
    expect(classifyPrimaryGovernmentDoc(scheduled)).toBeNull();
  });

  it("NDAA·핵심 법안은 통과·서명·부결만 나온다(상정·수정은 뺀다)", () => {
    const passed = doc({
      id: "bill-1",
      issuerId: "us",
      kind: "statement",
      title: "H.R. 2670 — National Defense Authorization Act for Fiscal Year 2027",
      summary: "Status: Passed (passed) · Latest action: Passed Senate (2026-12-20)",
      url: "https://www.congress.gov/bill/119th-congress/house-bill/2670",
      feed: "미 의회 본회의 법안(congress.gov · 주요 법안)",
      agency: "U.S. Congress",
    });
    expect(classifyPrimaryGovernmentDoc(passed)).toMatchObject({ rule: "ndaa-key-bill" });

    const introduced = doc({
      ...passed,
      id: "bill-2",
      summary: "Status: Introduced (introduced) · Latest action: Introduced in House (2026-12-18)",
    });
    expect(classifyPrimaryGovernmentDoc(introduced)).toBeNull();
  });

  it("IAEA·운하 긴급 공지는 통과하고 일상 소식은 뺀다", () => {
    const iaea = doc({
      id: "iaea-1",
      issuerId: "iaea",
      title: "IAEA reports attack on Zaporizhzhia nuclear power plant off-site power",
      summary: "The IAEA said emergency measures were taken after shelling damaged the site.",
      url: "https://www.iaea.org/newscenter/pressreleases/1",
      feed: "IAEA 주요 소식",
      agency: "IAEA",
    });
    expect(classifyPrimaryGovernmentDoc(iaea)).toMatchObject({ rule: "iaea-emergency" });

    const iaeaRoutine = doc({
      ...iaea,
      id: "iaea-2",
      title: "IAEA Director General appoints new Director of the Division of Concepts and Planning",
      summary: "The appointment takes effect next month.",
    });
    expect(classifyPrimaryGovernmentDoc(iaeaRoutine)).toBeNull();

    const canal = doc({
      id: "canal-1",
      issuerId: "pa",
      title: "Suez Canal Authority suspends transit after container ship grounding",
      summary: "Transit through the Suez Canal was suspended in both directions.",
      url: "https://www.suezcanal.gov.eg/English/News/Pages/1.aspx",
      feed: "수에즈 운하청 소식",
      agency: "Suez Canal Authority",
    });
    expect(classifyPrimaryGovernmentDoc(canal)).toMatchObject({ rule: "canal-emergency" });
  });

  it("안보리 정례 브리핑·인도적 상황 보도자료는 띄우지 않고, 결의 채택·제재·거부권·긴급회의만 띄운다(상-2)", () => {
    const briefing = doc({
      id: "unsc-brief",
      issuerId: "un",
      title: "Security Council holds briefing on humanitarian situation in Gaza",
      summary: "Council members discussed the humanitarian situation and a draft resolution.",
      url: "https://press.un.org/en/2026/sc12345.doc.htm",
      feed: "유엔 안보리 소식",
      agency: "UN Security Council",
    });
    expect(classifyPrimaryGovernmentDoc(briefing)).toBeNull();

    const adopted = doc({
      ...briefing,
      id: "unsc-adopt",
      title: "Security Council Adopts Resolution 2845 (2026) Condemning Attacks on Peacekeepers",
      summary: "The Council adopted the resolution unanimously.",
    });
    expect(classifyPrimaryGovernmentDoc(adopted)).toMatchObject({ rule: "unsc-action" });

    const sanctions = doc({
      ...briefing,
      id: "unsc-sanctions",
      title: "Security Council Imposes Sanctions on Iranian Entities",
      summary: "",
    });
    expect(classifyPrimaryGovernmentDoc(sanctions)).toMatchObject({ rule: "unsc-action" });

    const veto = doc({ ...briefing, id: "unsc-veto", title: "Russia Vetoes Draft Resolution on Gaza Ceasefire", summary: "" });
    expect(classifyPrimaryGovernmentDoc(veto)).toMatchObject({ rule: "unsc-action" });

    const emergency = doc({ ...briefing, id: "unsc-emergency", title: "Security Council Holds Emergency Meeting on Iran", summary: "" });
    expect(classifyPrimaryGovernmentDoc(emergency)).toMatchObject({ rule: "unsc-action" });
  });

  it("IAEA 정례 사찰·보고서의 시설·농축 언급은 띄우지 않고, 비상 사유만 띄운다(상-2)", () => {
    const routine = doc({
      id: "iaea-iran",
      issuerId: "iaea",
      title: "IAEA reports on safeguards implementation in Iran",
      summary: "The report covers nuclear facilities and enrichment activities under safeguards.",
      url: "https://www.iaea.org/newscenter/pressreleases/2",
      feed: "IAEA 주요 소식",
      agency: "IAEA",
    });
    expect(classifyPrimaryGovernmentDoc(routine)).toBeNull();

    const offSite = doc({
      ...routine,
      id: "iaea-power",
      title: "IAEA Director General Statement on off-site power loss at Zaporizhzhia",
      summary: "Emergency diesel generators were activated after the power cut.",
    });
    expect(classifyPrimaryGovernmentDoc(offSite)).toMatchObject({ rule: "iaea-emergency" });

    const denied = doc({
      ...routine,
      id: "iaea-denied",
      title: "IAEA says inspectors denied access at Iran site",
      summary: "Inspectors were barred from the site.",
    });
    expect(classifyPrimaryGovernmentDoc(denied)).toMatchObject({ rule: "iaea-emergency" });
  });

  it("운하 긴급 공지는 운하 당국 발행만 띄우고, 다른 기관의 운하 언급은 띄우지 않는다(상-2)", () => {
    const treasury = doc({
      id: "treasury-suez",
      issuerId: "us",
      title: "Treasury Secretary remarks on Red Sea shipping disruptions",
      summary: "Disruptions near the Suez Canal have raised freight and insurance costs.",
      url: "https://home.treasury.gov/news/press-releases/1",
      feed: "미 재무부 보도자료",
      agency: "U.S. Department of the Treasury",
    });
    expect(classifyPrimaryGovernmentDoc(treasury)).toBeNull();

    const panama = doc({
      id: "pca-1",
      issuerId: "pa",
      title: "Panama Canal Authority halts transits after collision",
      summary: "The Panama Canal closed to transit in both directions.",
      url: "https://pancanal.com/en/news/1",
      feed: "파나마 운하청 소식",
      agency: "Panama Canal Authority",
    });
    expect(classifyPrimaryGovernmentDoc(panama)).toMatchObject({ rule: "canal-emergency" });
  });

  it("군사 문서·방산 계약 공고는 비군사 분기에서 제외된다", () => {
    expect(classifyPrimaryGovernmentDoc(doc())).toBeNull();
    const contracts = record({
      sourceId: "dod-contracts",
      source: "U.S. DoD Contracts",
      agency: "U.S. Department of War (DoD)",
      title: "Contracts for Dec. 19, 2026",
      summary: "Lockheed Martin Corp. is awarded a $250,000,000 contract.",
      excerpt: "",
    });
    expect(classifyPrimaryGovernmentRecord(contracts)).toBeNull();
  });
});

describe("A4 자동 팝업 후보 고르기·중복 제거", () => {
  it("군사 하드 급보를 먼저 세우고, 같은 URL·제목은 한 번만 남긴다", () => {
    const military = doc({ id: "mil-1", publishedAt: "2026-12-21T03:00:00.000Z" });
    const ofac = record({ id: "ofac:1", publishedAt: "2026-12-21T04:00:00.000Z" });
    const sameOfacFromDocs = doc({
      id: "ofac-doc",
      title: "Sanctions Designation of a Tanker Operator Supporting Iran",
      summary: "OFAC designated one entity.",
      url: "https://ofac.treasury.gov/recent-actions/20261221",
      feed: "미 재무부 해외자산통제국(OFAC) 제재·지정 공시",
      agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
    });
    const candidates = collectA4AutoPopupCandidates({
      docs: [military, sameOfacFromDocs],
      records: [ofac],
    });
    expect(candidates[0]).toMatchObject({ kind: "military-hard" });
    expect(candidates[0]!.record.hardFlash).toMatchObject({ kind: "military-hard", partyStatement: true });
    // 같은 OFAC 문서가 records와 docs 양쪽에 있어도 한 번만
    const primary = candidates.filter((c) => c.kind === "primary-government");
    expect(primary).toHaveLength(1);
    expect(primary[0]!.record.id).toMatch(/ofac/);
    expect(new Set(candidates.map((c) => c.key)).size).toBe(candidates.length);
  });

  it("접속 직후 신선도 기준과 새 도착 기준을 나눈다", () => {
    const now = Date.parse("2026-12-21T05:00:00.000Z");
    const recent = { publishedAtMs: now - 20 * 60_000 };
    const old = { publishedAtMs: now - 5 * 3_600_000 };
    const undated = { publishedAtMs: Number.NaN };
    expect(isA4CandidateFreshEnough(recent, now, 45 * 60_000)).toBe(true);
    expect(isA4CandidateFreshEnough(old, now, 45 * 60_000)).toBe(false);
    expect(isA4CandidateFreshEnough(old, now, 36 * 3_600_000)).toBe(true);
    expect(isA4CandidateFreshEnough(undated, now, 36 * 3_600_000)).toBe(false);
    expect(isA4CandidateFreshEnough(undated, now, 36 * 3_600_000, { allowUndated: true })).toBe(true);
  });

  it("이미 본 ID·URL은 다시 claim되지 않는다", () => {
    resetA4AutoPopupClaimsForTests();
    const rec = record();
    const key = a4PopupKeyOf(rec);
    expect(wasA4AutoPopupClaimed(key)).toBe(false);
    expect(claimA4AutoPopup(key)).toBe(true);
    expect(claimA4AutoPopup(key)).toBe(false);
    expect(wasA4AutoPopupClaimed(key)).toBe(true);
    expect(a4PopupKeyOf({ ...rec, id: "other-id" })).toBe(key);
  });
});

beforeEach(() => {
  resetA4AutoPopupClaimsForTests();
});
