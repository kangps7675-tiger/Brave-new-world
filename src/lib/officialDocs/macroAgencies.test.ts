import { describe, expect, it } from "vitest";
import {
  AGENCY_FEEDS,
  agencyDocVerdict,
  agencyOfUrl,
  macroDocFlashMatch,
  macroDocMatchesMarket,
} from "./macroAgencies";
import { macroConceptsOf, macroRegionOf } from "./macroTerms";
import { bridgeKoToEn } from "@/lib/news/koEnBridge";

/** 실제 피드에서 확인한 문서 주소들(2026-12-16 curl) */
const FOMC_STATEMENT = {
  url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
  title: "Federal Reserve issues FOMC statement",
  summary: "Federal Reserve issues FOMC statement",
};
const FED_MINUTES = {
  url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261118a.htm",
  title: "Minutes of the Federal Open Market Committee, October 27-28, 2026",
  summary: "Minutes of the Federal Open Market Committee, October 27-28, 2026",
};
const FED_SPEECH_OUTLOOK = {
  url: "https://www.federalreserve.gov/newsevents/speech/waller20261110a.htm",
  title: "Waller, The Economic Outlook and Some Thoughts on Labor Market Dynamism",
  summary: "Speech At the Bank of England Watchers Conference, London, United Kingdom",
};
const FED_SPEECH_SUPERVISION = {
  url: "https://www.federalreserve.gov/newsevents/speech/bowman20261125a.htm",
  title: "Bowman, Modernizing Banking Supervision: A Shared Agenda for the Americas",
  summary: "Speech At the ASBA–BCBS–FSI High-Level Meeting for the Americas on Banking Supervision, Brasília, Brazil",
};
const FED_SPEECH_WELCOME = {
  url: "https://www.federalreserve.gov/newsevents/speech/waller20261120a.htm",
  title: "Waller, Opening Remarks",
  summary: "Speech At the 2026 College Fed Challenge Finals, Board of Governors of the Federal Reserve System, Washington, D.C.",
};
const ECB_DECISION = {
  url: "https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.mp261217~a1b2c3d4e5.en.html",
  title: "Monetary policy decisions",
  summary: "",
};
const ECB_BANKNOTE = {
  url: "https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.pr261214~b573aaf2f2.en.html",
  title: "ECB selects design for new euro banknotes",
  summary: "",
};
const BOJ_TANKAN = {
  url: "https://www.boj.or.jp/en/statistics/tk/tankan12a.htm",
  title: "Tankan (Dec.): Summary and Outline",
  summary: "",
};
const BOJ_ACCOUNTS = {
  url: "https://www.boj.or.jp/en/statistics/boj/other/acmai/release/2026/ac261210.htm",
  title: "Bank of Japan Accounts (December 10)",
  summary: "",
};
const EIA_OIL_STOCKS = {
  url: "https://www.eia.gov/pressroom/releases/press595.php",
  title: "EIA sees global oil stocks increasing amidst shifting dynamics for global oil trade",
  summary: "Short-Term Energy Outlook forecast for crude oil and natural gas prices.",
};
const EIA_ALASKA = {
  url: "https://www.eia.gov/todayinenergy/detail.php?id=68605",
  title: "In-state refineries supply most of the transportation fuels consumed in Alaska",
  summary: "Alaska's transportation fuel market is heavily influenced by its vast geography.",
};
const EIA_GLOBAL_POWER = {
  url: "https://www.eia.gov/todayinenergy/detail.php?id=68525",
  title: "Global electricity generation more than doubled from 2000 to 2025",
  summary: "The world generated 31.8 trillion kilowatthours of electricity in 2025.",
};

describe("거시 사안·지역 읽기", () => {
  it("금리·물가·고용은 그 사안에서만 쓰는 꼴로 읽는다", () => {
    expect([...macroConceptsOf("Will the Fed cut rates in March 2026?")].sort()).toEqual([
      "central-bank",
      "rates",
    ]);
    expect([...macroConceptsOf("Will US inflation be above 4% in 2026?")]).toContain("inflation");
    expect([...macroConceptsOf("Nonfarm payrolls above 200k in January?")]).toContain("labor");
    expect([...macroConceptsOf("Will the ECB raise the policy rate in 2027?")]).toEqual(
      expect.arrayContaining(["central-bank", "monetary-policy", "rates"]),
    );
  });

  it("흔한 낱말은 사안으로 세지 않는다", () => {
    // "approval rating"을 금리로, "Zelensky's job"을 고용으로 읽으면 다른 사안에 근거가 붙는다
    expect(macroConceptsOf("Trump approval rating above 50%?")).toEqual(new Set());
    expect(macroConceptsOf("Will Zelensky keep his job?").has("labor")).toBe(false);
  });

  it("지역은 하나만 읽힐 때만 정한다", () => {
    expect(macroRegionOf("Will the Fed cut rates in March?")).toBe("us");
    expect(macroRegionOf("Will the ECB cut rates in March?")).toBe("euro-area");
    expect(macroRegionOf("Will the BOJ raise rates in January?")).toBe("japan");
    // 두 중앙은행이 함께 나오면 어느 쪽 문서를 붙일지 정할 수 없다
    expect(macroRegionOf("Fed and ECB policy divergence in 2027?")).toBeNull();
    expect(macroRegionOf("Will Iran close the Strait of Hormuz?")).toBeNull();
  });
});

describe("기관 갈래 알아보기", () => {
  it("같은 사이트의 갈래를 문서 주소 경로로 가른다", () => {
    expect(agencyOfUrl(FOMC_STATEMENT.url)?.id).toBe("fed-monetary");
    expect(agencyOfUrl(FED_SPEECH_OUTLOOK.url)?.id).toBe("fed-speech");
    expect(agencyOfUrl(EIA_OIL_STOCKS.url)?.id).toBe("eia-press");
    expect(agencyOfUrl(EIA_ALASKA.url)?.id).toBe("eia-today-in-energy");
    expect(agencyOfUrl(ECB_DECISION.url)?.id).toBe("ecb-press");
    expect(agencyOfUrl(BOJ_TANKAN.url)?.id).toBe("boj-whatsnew");
  });

  it("거시 기관이 아닌 문서는 이 규칙에 걸리지 않는다", () => {
    expect(agencyOfUrl("https://www.state.gov/rss-feed/press-releases/")).toBeNull();
    expect(
      agencyOfUrl("https://www.federalregister.gov/documents/2026/12/10/2026-12345/notice-of-sanctions"),
    ).toBeNull();
    expect(agencyOfUrl("not a url")).toBeNull();
  });

  it("규칙마다 발행처와 지역이 있다", () => {
    for (const rule of AGENCY_FEEDS) {
      expect(rule.agency.trim().length).toBeGreaterThan(0);
      expect(rule.topics.length).toBeGreaterThan(0);
      expect(["us", "euro-area", "japan"]).toContain(rule.region);
    }
  });
});

describe("문서 보관 판정 — 남길 것과 버릴 것", () => {
  it("연준 통화정책 발표는 종류와 상관없이 남기고 통화정책·금리 태그를 붙인다", () => {
    for (const doc of [FOMC_STATEMENT, FED_MINUTES]) {
      const verdict = agencyDocVerdict(doc)!;
      expect(verdict.keep).toBe(true);
      expect(verdict.agency).toBe("Federal Reserve");
      expect(verdict.topics).toContain("macro");
      expect(verdict.topics).toContain("monetary-policy");
      expect(verdict.topics).toContain("rates");
    }
  });

  it("연준 연설은 금리·물가·경기·고용을 말한 것만 남긴다", () => {
    expect(agencyDocVerdict(FED_SPEECH_OUTLOOK)!.keep).toBe(true);
    // 감독·결제·환영사만 있는 연설은 금리 판단의 근거가 아니다
    expect(agencyDocVerdict(FED_SPEECH_SUPERVISION)!.keep).toBe(false);
    expect(agencyDocVerdict(FED_SPEECH_WELCOME)!.keep).toBe(false);
  });

  it("ECB는 통화정책을 말한 보도자료만 남긴다", () => {
    const decision = agencyDocVerdict(ECB_DECISION)!;
    expect(decision.keep).toBe(true);
    expect(decision.agency).toBe("European Central Bank");
    expect(decision.topics).toContain("monetary-policy");
    // 새 지폐 디자인은 거시 근거가 아니다
    expect(agencyDocVerdict(ECB_BANKNOTE)!.keep).toBe(false);
  });

  it("일본은행은 통화정책 문면과 단칸만 남긴다", () => {
    const tankan = agencyDocVerdict(BOJ_TANKAN)!;
    expect(tankan.keep).toBe(true);
    expect(tankan.agency).toBe("Bank of Japan");
    // 주간 계정·통계 표는 문서함을 채우는 잡음이다
    expect(agencyDocVerdict(BOJ_ACCOUNTS)!.keep).toBe(false);
    expect(
      agencyDocVerdict({
        url: "https://www.boj.or.jp/en/statistics/set/bffail/sjgb2611.pdf",
        title: "Basic Figures on Fails (Nov.)",
      })!.keep,
    ).toBe(false);
  });

  it("EIA는 세계·가격·전망이 걸린 글만 남긴다", () => {
    const oil = agencyDocVerdict(EIA_OIL_STOCKS)!;
    expect(oil.keep).toBe(true);
    expect(oil.agency).toBe("Energy Information Administration");
    expect(oil.topics).toContain("energy");
    expect(agencyDocVerdict(EIA_GLOBAL_POWER)!.keep).toBe(true);
    // 미국 주(州) 연료 시장 단신은 남기지 않는다
    expect(agencyDocVerdict(EIA_ALASKA)!.keep).toBe(false);
  });
});

describe("예측시장 질문에 붙이기", () => {
  it("연준 질문에는 연준 문서가 붙는다", () => {
    expect(macroDocMatchesMarket("Fed rate cut in March 2026?", FOMC_STATEMENT)).toBe(true);
    expect(macroDocMatchesMarket("Will the Fed raise interest rates in 2027?", FED_MINUTES)).toBe(true);
  });

  it("미국 물가·경기 질문에도 연준 통화정책 발표가 붙는다", () => {
    expect(macroDocMatchesMarket("Will US inflation be above 4% in 2026?", FOMC_STATEMENT)).toBe(true);
    expect(macroDocMatchesMarket("US recession in 2027?", FOMC_STATEMENT)).toBe(false); // 경기 낱말이 문서 제목에 없다
  });

  it("다른 중앙은행 질문에는 붙지 않는다", () => {
    expect(macroDocMatchesMarket("Will the ECB cut rates in March 2027?", FOMC_STATEMENT)).toBe(false);
    expect(macroDocMatchesMarket("Will the BOJ raise rates in January?", FOMC_STATEMENT)).toBe(false);
  });

  it("ECB·일본은행 문서는 자기 지역 질문에만 붙는다", () => {
    expect(macroDocMatchesMarket("Will the ECB cut rates in March 2027?", ECB_DECISION)).toBe(true);
    expect(macroDocMatchesMarket("Will the Fed cut rates in March 2027?", ECB_DECISION)).toBe(false);
    expect(macroDocMatchesMarket("Will the BOJ raise rates in January?", BOJ_TANKAN)).toBe(true);
    expect(macroDocMatchesMarket("Will the ECB cut rates in March 2027?", BOJ_TANKAN)).toBe(false);
  });

  it("에너지 시장은 국경이 없다 — EIA 자료가 지역 없이도 붙는다", () => {
    expect(macroDocMatchesMarket("Brent crude above $90 in March?", EIA_OIL_STOCKS)).toBe(true);
    expect(macroDocMatchesMarket("Will OPEC cut production in 2027?", EIA_OIL_STOCKS)).toBe(true);
    // 원유 시장 질문에 연준 성명은 붙지 않는다(사안이 겹치지 않는다)
    expect(macroDocMatchesMarket("Brent crude above $90 in March?", FOMC_STATEMENT)).toBe(false);
  });

  it("전쟁·해협 질문과 거시 낱말이 없는 질문에는 붙지 않는다", () => {
    expect(macroDocMatchesMarket("Will Iran close the Strait of Hormuz by June?", FOMC_STATEMENT)).toBe(false);
    expect(macroDocMatchesMarket("Will Russia capture Pokrovsk in 2027?", FOMC_STATEMENT)).toBe(false);
    expect(macroDocMatchesMarket("", FOMC_STATEMENT)).toBe(false);
    expect(macroDocMatchesMarket("Fed rate cut in March 2026?", FED_SPEECH_SUPERVISION)).toBe(false);
  });
});

describe("속보 글에 붙이기", () => {
  it("금리·물가 속보에는 붙는다", () => {
    expect(macroDocFlashMatch("연준, 기준금리 25bp 인하", FOMC_STATEMENT)).toEqual(
      expect.arrayContaining(["central-bank", "rates"]),
    );
    expect(macroDocFlashMatch("Fed holds rates steady, signals one more cut", FOMC_STATEMENT).length).toBeGreaterThan(0);
    expect(macroDocFlashMatch("미국 11월 CPI 3.2% 상승", FOMC_STATEMENT)).toContain("inflation");
    expect(macroDocFlashMatch("ECB cuts interest rates by 25 basis points", ECB_DECISION).length).toBeGreaterThan(0);
  });

  it("군사·전선 속보에는 붙지 않는다", () => {
    for (const text of [
      "Tanker attacked near the Strait of Hormuz",
      "Russia strikes Kharkiv with drones",
      "Israel and Hezbollah exchange fire across the border",
      "China conducts military drills around Taiwan",
    ]) {
      expect(macroDocFlashMatch(text, FOMC_STATEMENT)).toEqual([]);
      expect(macroDocFlashMatch(text, EIA_OIL_STOCKS)).toEqual([]);
    }
  });

  it("제재만 말한 전선 속보는 기존 규칙에 맡긴다", () => {
    expect(macroDocFlashMatch("미국, 이란 제재 발표", FOMC_STATEMENT)).toEqual([]);
  });

  it("중앙은행이 다르면 속보에도 붙지 않는다", () => {
    expect(macroDocFlashMatch("연준, 금리 동결", ECB_DECISION)).toEqual([]);
  });

  it("우크라이나 전력망 타격 속보에는 EIA 세계 에너지 가격 전망이 붙지 않는다", () => {
    const eia = {
      url: "https://www.eia.gov/pressroom/releases/press596.php",
      title: "EIA expects global energy prices to rise",
      summary: "Short-Term Energy Outlook forecasts higher crude oil and natural gas prices.",
    };
    expect(
      macroDocFlashMatch(
        "Russian missile strikes hit Ukraine energy infrastructure, causing power outages across the country",
        eia,
      ),
    ).toEqual([]);
    expect(macroDocFlashMatch(bridgeKoToEn("러시아 미사일이 우크라이나 에너지 인프라를 타격해 대규모 정전이 발생했다"), eia)).toEqual([]);
    expect(macroDocFlashMatch(bridgeKoToEn("러시아, 우크라이나 에너지 시설 미사일 공격 — 발전소 피해"), eia)).toEqual([]);
    // 대조 — 유가·가스 시장·가격을 말하는 속보에는 그대로 붙는다
    expect(macroDocFlashMatch("Brent crude prices jump after OPEC cuts production", eia)).toContain("energy");
  });

  it("전선 타격을 말하는 예측시장 질문에는 에너지 시장 예외로 붙지 않는다", () => {
    const eia = {
      url: "https://www.eia.gov/pressroom/releases/press596.php",
      title: "EIA expects global energy prices to rise",
      summary: "Short-Term Energy Outlook forecasts higher crude oil and natural gas prices.",
    };
    expect(
      macroDocMatchesMarket("Will Russia's missile strikes on Ukraine's power grid drive Brent crude above $90?", eia),
    ).toBe(false);
    expect(macroDocMatchesMarket("Will Brent crude prices rise in March?", eia)).toBe(true);
  });

  it("거시 기관 문서가 아니면 이 길로 붙지 않는다", () => {
    expect(
      macroDocFlashMatch("연준, 금리 동결", {
        url: "https://www.state.gov/joint-statement-on-hormuz",
        title: "Joint Statement on the Strait of Hormuz",
      }),
    ).toEqual([]);
  });
});
