import { describe, expect, it, vi } from "vitest";

// 지경학 신속 속보는 기본으로 꺼져 있다(투자 화면 숨김). 이 파일은 켜진 상태의 판정 규칙을 검사한다.
vi.mock("@/lib/investmentUi", () => ({ SHOW_INVESTMENT_UI: true }));
import {
  detectSupplyChainLinks,
  extractFlashActors,
  formatActorsLine,
  formatSupplyChainBridge,
  formatWhyImportant,
  isIranRelatedBreakingText,
} from "@/lib/news/breakingFlashNarrative";
import {
  buildBreakingFlashBriefing,
  claimBreakingFlash,
  claimBreakingFlashAllowRecycle,
  classifyConflictFlash,
  classifyEconomyFlash,
  OBSERVE_FLASH_RECYCLE_MS,
  pickNextBreakingFlashHero,
  resolveConflictFlashBed,
  resolveEconomyFlashBed,
  shouldOpenBreakingFlash,
  formatFlashSourceAttribution,
} from "@/lib/news/breakingFlash";
import type { HeroBreakingItem } from "@/lib/news/types";

function hero(partial: Partial<HeroBreakingItem> & Pick<HeroBreakingItem, "title">): HeroBreakingItem {
  return {
    id: partial.id ?? "h1",
    title: partial.title,
    link: "https://example.com",
    source: partial.source ?? "Reuters",
    publisher: partial.publisher,
    pubDate: new Date().toISOString(),
    theater: partial.theater ?? "russia-ukraine",
    trustTier: partial.trustTier ?? 1,
    heroStatus: "breaking",
    urgencyScore: (partial.breakingGrade ?? 9) * 10,
    breakingGrade: partial.breakingGrade ?? 9,
    breakingRank: partial.breakingRank ?? "S",
    ageMinutes: partial.ageMinutes ?? 20,
    summary: partial.summary,
    titleKo: partial.titleKo,
    bodyKo: partial.bodyKo,
    imageCaption: partial.imageCaption,
    verdict: partial.verdict,
    feedTopic: partial.feedTopic,
    flashSource: partial.flashSource,
    verbatim: partial.verbatim,
    imageUrl: partial.imageUrl,
    videoUrl: partial.videoUrl,
    lat: partial.lat,
    lng: partial.lng,
  };
}

describe("breakingFlashNarrative", () => {
  it("extracts active → passive from strike wording", () => {
    const a = extractFlashActors(
      "Russia strikes Ukraine energy grid with missiles",
      "en",
    );
    expect(a.active).toBe("Russia");
    expect(a.passive).toBe("Ukraine");
  });

  it("formats Korean actor line", () => {
    const a = extractFlashActors("러시아가 우크라이나를 공습", "ko");
    expect(a.active).toBe("러시아");
    expect(a.passive).toBe("우크라이나");
    const line = formatActorsLine(a, "ko");
    expect(line).toBeTruthy();
    expect(line!).toMatch(/가해/);
    expect(line!).toMatch(/피해/);
  });

  it("why-important mentions theater stakes", () => {
    expect(formatWhyImportant("middle-east", "airstrike hormuz", "ko")).toMatch(
      /해협|항로|에너지|석유|가스/,
    );
  });

  it("why-important uses Iran axis copy for Iran kinetic", () => {
    expect(
      formatWhyImportant("middle-east", "Iran missile strike near Natanz", "ko"),
    ).toMatch(/이란/);
  });

  it("detects Iran-related flash text", () => {
    expect(isIranRelatedBreakingText("IRGC launches missiles from Tehran")).toBe(true);
    expect(isIranRelatedBreakingText("Kyiv under artillery fire")).toBe(false);
  });

  it("detects event-level supply-chain axes", () => {
    expect(detectSupplyChainLinks("PLA drills near Taiwan Strait; TSMC fabs watch")).toEqual([
      "chokepoint",
      "chips",
    ]);
    expect(detectSupplyChainLinks("Celebrity visits summit")).toEqual([]);
  });

  it("formats supply-chain bridge only when signals exist", () => {
    expect(formatSupplyChainBridge("routine diplomacy talks", "ko")).toBeNull();
    const line = formatSupplyChainBridge(
      "Houthi strike raises Red Sea freight and war-risk insurance",
      "ko",
    );
    expect(line).toMatch(/^공급망에도 영향을 줍니다/);
    expect(line).toMatch(/통항|운임|보험/);
  });
});

describe("buildBreakingFlashBriefing prose essay", () => {
  it("does not pad headline-only reports", () => {
    const briefing = buildBreakingFlashBriefing(
      hero({ title: "미국, 이란 관련 경고 | NEWSNATION", source: "The Hill" }), "ko", false,
    );
    expect(briefing.paragraphs).toHaveLength(1);
    expect(briefing.paragraphs[0]).toContain("The Hill 보도에 따르면");
    expect(briefing.paragraphs[0]).not.toMatch(/NEWSNATION|교차확인|핵·미사일|시장|The Hill」가/);
  });

  it("preserves long summaries without repeating the headline", () => {
    const title = "미국이 이란 관련 경고를 발표했습니다";
    const facts = Array.from({ length: 12 }, (_, i) => `당국은 ${i + 1}번째 브리핑에서 관련 발언의 구체적인 내용과 발표 시점을 설명했습니다.`).join(" ");
    const briefing = buildBreakingFlashBriefing(
      hero({ title, summary: `${title}. ${facts}`, source: "연합뉴스", theater: "middle-east" }), "ko", false,
    );
    const text = briefing.paragraphs.join(" ");
    expect(text.split(title)).toHaveLength(2);
    expect(text).toContain("12번째 브리핑");
    expect(text).not.toMatch(/긴장이 높아진|보험·운임·외교|교차확인/);
    expect(briefing.paragraphs.at(-1)).toBe("이번 보도는 이란과 중동 역내 세력을 둘러싼 안보 정세와 이어집니다.");
  });

  it("writes 3 unlabeled inverse-pyramid paragraphs of pure news", () => {
    const briefing = buildBreakingFlashBriefing(
      hero({
        title: "Missile strike near Hormuz disrupts tanker traffic",
        summary: "War-risk premiums jump on crude tankers",
        theater: "middle-east",
        feedTopic: "defense",
      }),
      "ko",
      false,
    );
    expect(briefing.mode).toBe("conflict");
    const body = briefing.paragraphs;
    expect(body).toHaveLength(3);
    expect(body.some((p) => p.includes("【"))).toBe(false);
    expect(body.some((p) => /Tier|투자|대피|육하원칙|작성|면책|관측 메모/.test(p))).toBe(
      false,
    );
    expect(body.join(" ")).toContain("Hormuz");
    const sentenceApprox = body
      .join(" ")
      .split(/(?<=다\.|습니다\.)/)
      .map((s) => s.trim())
      .filter(Boolean).length;
    expect(body.join(" ")).toContain("War-risk premiums jump on crude tankers");
    expect(sentenceApprox).toBeLessThanOrEqual(4);
  });

  it("still yields 3 prose paragraphs when no logistics signal", () => {
    const briefing = buildBreakingFlashBriefing(
      hero({
        title: "Artillery duel reported on eastern front",
        summary: "Front-line positions exchanged fire overnight",
        theater: "russia-ukraine",
      }),
      "ko",
      false,
    );
    const body = briefing.paragraphs;
    expect(body).toHaveLength(3);
    expect(body.some((p) => p.includes("【"))).toBe(false);
    expect(body.some((p) => /Tier|투자|대피|육하원칙|드러나지 않습니다/.test(p))).toBe(
      false,
    );
  });
});

describe("formatFlashSourceAttribution", () => {
  it("puts outlet and age on the attribution line", () => {
    const line = formatFlashSourceAttribution(
      hero({ title: "x", source: "Reuters", ageMinutes: 12 }),
      "ko",
    );
    expect(line).toMatch(/^출처:/);
    expect(line).toContain("Reuters");
    expect(line).toMatch(/12분/);
  });
});

describe("shouldOpenBreakingFlash", () => {
  it("allows S kinetic within rapid window", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({ title: "Missile barrage hits Kyiv", breakingRank: "S", breakingGrade: 9, ageMinutes: 20 }),
        false,
      ),
    ).toBe(true);
  });

  it("allows Iran kinetic S flash", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          id: "iran-1",
          title: "Iran launches ballistic missiles toward Israel",
          theater: "middle-east",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 15,
        }),
        false,
      ),
    ).toBe(true);
  });

  it("rejects soft-exclude and stale even at S grade", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({ title: "Celebrity visits summit", breakingRank: "S", breakingGrade: 9 }),
        false,
      ),
    ).toBe(false);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Missile strike reported",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 90,
        }),
        false,
      ),
    ).toBe(false);
  });

  it("rejects human-interest micro stories even at S grade", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "전선에서 꼬마를 구출한 병사",
          summary: "감동적인 구조 장면이 공개됐다",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 10,
        }),
        false,
      ),
    ).toBe(false);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Soldiers rescue child from rubble on the front line",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 8,
        }),
        false,
      ),
    ).toBe(false);
  });

  it("rejects high-grade S with no classifiable geopolitical topic", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "City council approves new downtown zoning rules",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 5,
        }),
        false,
      ),
    ).toBe(false);
  });

  it("allows diplomacy S/A flash (2026-09-22 broadened geopolitical scope)", () => {
    // 외교(diplomacy)도 지정학 갈등 신속 속보 대상으로 확장됨 — 필성 요청
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Diplomats schedule follow-up talks in Geneva",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 5,
        }),
        false,
      ),
    ).toBe(true);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Diplomats meet for talks",
          breakingRank: "A",
          breakingGrade: 7,
        }),
        false,
      ),
    ).toBe(true);
  });

  it("allows military drills / hybrid warfare / security realignment as A-grade flash", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "PLA launches large-scale military drill near Taiwan Strait",
          theater: "china-taiwan",
          breakingRank: "A",
          breakingGrade: 7,
          ageMinutes: 10,
        }),
        false,
      ),
    ).toBe(true);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "State-linked hackers sabotage power grid systems",
          breakingRank: "A",
          breakingGrade: 7,
          ageMinutes: 10,
        }),
        false,
      ),
    ).toBe(true);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Countries sign new defense pact amid security realignment",
          breakingRank: "A",
          breakingGrade: 7,
          ageMinutes: 10,
        }),
        false,
      ),
    ).toBe(true);
  });

  it("allows chokepoint security S flash", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Strait of Hormuz shipping disrupted after naval clash",
          theater: "middle-east",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 12,
        }),
        false,
      ),
    ).toBe(true);
  });

  it("allows oil-depot / grain kinetic as price-threat S flash", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Drones strike Russian oil depot near Black Sea",
          summary: "Secondary explosions at fuel storage",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 8,
        }),
        false,
      ),
    ).toBe(true);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Missile hits Odessa grain export port",
          summary: "Wheat loading terminal damaged",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 8,
        }),
        false,
      ),
    ).toBe(true);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Russian missiles strike Kremenchuk oil refinery in Ukraine",
          summary: "Large blaze at fuel processing site",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 6,
        }),
        false,
      ),
    ).toBe(true);
  });

  it("rejects routine shelling without infrastructure threat", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Routine shelling continues along the front",
          summary: "Daily artillery duel reported",
          breakingRank: "S",
          breakingGrade: 9,
          ageMinutes: 5,
        }),
        false,
      ),
    ).toBe(false);
  });
});

describe("LIVEUA verbatim briefing", () => {
  it("keeps original body without causal essay rewrite", () => {
    const body =
      "Ukrainian drones struck a Russian oil depot near the Black Sea coast.";
    const briefing = buildBreakingFlashBriefing(
      hero({
        id: "liveua:1",
        title: "Strike near oil depot",
        summary: body,
        flashSource: "liveuamap",
        verbatim: true,
        imageUrl: "https://example.com/a.jpg",
        lat: 45,
        lng: 35,
        breakingRank: "S",
        breakingGrade: 9,
      }),
      "ko",
      false,
    );
    expect(briefing.verbatim).toBe(true);
    expect(briefing.paragraphs).toEqual([body]);
    expect(briefing.imageUrl).toBe("https://example.com/a.jpg");
    expect(briefing.coords).toEqual({ lat: 45, lng: 35 });
  });

  it("keeps Liveuamap coordinates even when the text names another city", () => {
    const briefing = buildBreakingFlashBriefing(
      hero({
        title: "Strike near Kyiv oil depot",
        summary: "Drones hit a depot outside Kyiv",
        flashSource: "liveuamap",
        verbatim: true,
        lat: 45,
        lng: 35,
      }),
      "en",
      false,
    );
    expect(briefing.flashSource).toBe("liveuamap");
    expect(briefing.coords).toEqual({ lat: 45, lng: 35 });
  });
});

describe("RSS flash place coords", () => {
  it("flies to the city named in the headline, not a stored theater point", () => {
    const briefing = buildBreakingFlashBriefing(
      hero({
        title: "Blast in Tehran",
        summary: "Windows shattered downtown",
        theater: "middle-east",
        lat: 29.2,
        lng: 42.5,
      }),
      "en",
      false,
    );
    expect(briefing.flashSource).toBe("rss");
    expect(briefing.coords?.lat).toBeCloseTo(35.69, 1);
    expect(briefing.coords?.lng).toBeCloseTo(51.39, 1);
  });

  it("leaves coords empty when the headline has no city or village", () => {
    const briefing = buildBreakingFlashBriefing(
      hero({
        title: "Iran vows a response",
        summary: "No city was named",
        theater: "middle-east",
        lat: 29.2,
        lng: 42.5,
      }),
      "ko",
      false,
    );
    expect(briefing.coords).toBeUndefined();
  });
});

describe("pickNextBreakingFlashHero", () => {
  it("picks any theater flashHero when global hero is soft", () => {
    const me = hero({
      id: "me-flash",
      title: "Missile barrage hits Tel Aviv area",
      theater: "middle-east",
      breakingRank: "S",
      breakingGrade: 9,
      ageMinutes: 10,
    });
    const soft = hero({
      id: "soft-hero",
      title: "Diplomats schedule follow-up talks",
      theater: "russia-ukraine",
      breakingRank: "B",
      breakingGrade: 4,
    });
    const picked = pickNextBreakingFlashHero(
      { hero: soft, flashHeroes: [me] },
      false,
    );
    expect(picked?.id).toBe("me-flash");
  });

  it("falls back to next theater after one flash is claimed", () => {
    const ukraine = hero({
      id: `ua-flash-${Date.now()}`,
      title: "Missile barrage hits Kyiv",
      theater: "russia-ukraine",
      breakingRank: "S",
      breakingGrade: 9,
      ageMinutes: 8,
    });
    const taiwan = hero({
      id: `tw-flash-${Date.now()}`,
      title: "PLA missile drills escalate near Taiwan Strait",
      theater: "china-taiwan",
      breakingRank: "S",
      breakingGrade: 8,
      ageMinutes: 12,
    });
    expect(claimBreakingFlash(ukraine.id)).toBe(true);
    const picked = pickNextBreakingFlashHero(
      { hero: ukraine, flashHeroes: [taiwan] },
      false,
    );
    expect(picked?.id).toBe(taiwan.id);
  });

  it("recycles claimed heroes for observe after recycle window", () => {
    const only = hero({
      id: `recycle-flash-${Date.now()}`,
      title: "Missile barrage hits Kyiv",
      theater: "russia-ukraine",
      breakingRank: "S",
      breakingGrade: 9,
      ageMinutes: 8,
    });
    expect(claimBreakingFlash(only.id)).toBe(true);
    expect(
      pickNextBreakingFlashHero({ hero: only, flashHeroes: [] }, false),
    ).toBeNull();
    // force recycle clock
    expect(
      claimBreakingFlashAllowRecycle(only.id, 0),
    ).toBe(true);
    const recycled = pickNextBreakingFlashHero(
      { hero: only, flashHeroes: [] },
      false,
      { recycleAfterMs: 0 },
    );
    expect(recycled?.id).toBe(only.id);
    expect(OBSERVE_FLASH_RECYCLE_MS).toBeGreaterThan(0);
  });
});

describe("economy geoeconomic flash gate", () => {
  it("opens for Fed / chokepoint / commodity S flash", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Fed signals aggressive rate cut path",
          feedTopic: "economy",
          breakingRank: "S",
          breakingGrade: 9,
        }),
        true,
      ),
    ).toBe(true);
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Hormuz tanker traffic disrupted after strike",
          feedTopic: "economy",
          breakingRank: "S",
          breakingGrade: 9,
        }),
        true,
      ),
    ).toBe(true);
  });

  it("rejects S grade without geoeconomic topic", () => {
    expect(
      shouldOpenBreakingFlash(
        hero({
          title: "Local retailer opens new downtown store",
          summary: "Shopping mall foot traffic rises",
          feedTopic: "economy",
          breakingRank: "S",
          breakingGrade: 9,
        }),
        true,
      ),
    ).toBe(false);
  });

  it("uses geoeconomic kicker and why", () => {
    const briefing = buildBreakingFlashBriefing(
      hero({
        title: "Brent crude spikes after Red Sea freight shock",
        summary: "War-risk premiums jump on tankers",
        feedTopic: "economy",
        theater: "middle-east",
      }),
      "ko",
      true,
    );
    expect(briefing.mode).toBe("economy");
    expect(briefing.title).toMatch(/^지경학 신속 속보/);
    expect(briefing.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(briefing.paragraphs.length).toBeLessThanOrEqual(4);
    expect(briefing.paragraphs.some((p) => p.includes("【"))).toBe(false);
    expect(
      briefing.paragraphs.some((p) => /금리|원자재|운임|초크|경제|시장|원유|공급/.test(p)),
    ).toBe(true);
  });

  it("maps demand-weighted lens: transit / rates / oil / gold / mixed", () => {
    expect(
      resolveEconomyFlashBed("Hormuz tanker traffic disrupted; war-risk premiums jump"),
    ).toBe("dark");
    expect(classifyEconomyFlash("Hormuz disrupted freight surge").eventClass).toBe(
      "transit",
    );

    expect(resolveEconomyFlashBed("Fed signals aggressive rate cut; markets rally")).toBe(
      "cheer",
    );
    expect(
      buildBreakingFlashBriefing(
        hero({
          title: "Markets soar after rate cut surprise",
          feedTopic: "economy",
        }),
        "en",
        true,
      ).dispatchBed,
    ).toBe("cheer");

    // 유가↑ alone = 수요국 가중 악재 (산유 호재로 cheer 하지 않음)
    expect(resolveEconomyFlashBed("Brent crude spikes to multi-month high")).toBe("dark");
    expect(classifyEconomyFlash("Brent crude spikes to multi-month high").eventClass).toBe(
      "price_only",
    );

    // 항로 재개 = cheer
    expect(resolveEconomyFlashBed("Red Sea shipping corridor reopens after ceasefire")).toBe(
      "cheer",
    );

    // 유가↓ + 통행 충격 없음 = 비용 완화 cheer
    expect(resolveEconomyFlashBed("Oil plunges on demand slowdown")).toBe("cheer");

    // 금 급등 = risk-off dark
    expect(resolveEconomyFlashBed("Gold surges to record high as safe haven bid")).toBe(
      "dark",
    );

    // 제재 + 랠리 혼재 → 애매: 모스만
    expect(
      resolveEconomyFlashBed("New sanctions hit energy exports even as equities rally"),
    ).toBe("morse");
  });
});

describe("conflict security lens", () => {
  it("kinetic / invasion stay dark even if framed as success", () => {
    expect(resolveConflictFlashBed("Missile barrage hits Kyiv")).toBe("dark");
    expect(
      resolveConflictFlashBed("Successful airstrike destroys enemy depot"),
    ).toBe("dark");
    expect(classifyConflictFlash("Missile barrage hits Kyiv").eventClass).toBe("kinetic");
  });

  it("ceasefire and corridor reopen cheer; mixed is morse-only", () => {
    expect(resolveConflictFlashBed("Ceasefire deal struck after marathon talks")).toBe(
      "cheer",
    );
    expect(
      resolveConflictFlashBed("Humanitarian corridor reopens after blockade lifted"),
    ).toBe("cheer");
    expect(
      resolveConflictFlashBed("Ceasefire announced but airstrikes continue overnight"),
    ).toBe("morse");
  });

  it("neutral posture without clear polarity is morse-only", () => {
    expect(resolveConflictFlashBed("Annual joint military exercise scheduled")).toBe(
      "morse",
    );
  });

  it("wires conflict dispatchBed on briefing", () => {
    expect(
      buildBreakingFlashBriefing(
        hero({
          title: "Truce agreed; forces begin withdrawal",
          theater: "middle-east",
        }),
        "en",
        false,
      ).dispatchBed,
    ).toBe("cheer");
    expect(
      buildBreakingFlashBriefing(
        hero({
          title: "Artillery duel intensifies on eastern front",
          theater: "russia-ukraine",
        }),
        "en",
        false,
      ).dispatchBed,
    ).toBe("dark");
  });
});

describe("스포츠·연예 기사는 양피지로 열지 않는다", () => {
  it("크리켓 clash 기사 — S급·20분 전이어도 열지 않는다 (2026-12-13 실사례)", () => {
    const h = hero({
      title: "IND vs SL: Virat Kohli's 53rd ODI ton lights up India-Sri Lanka clash",
      source: "The Economic Times",
      theater: "south-asia",
      breakingGrade: 9,
      breakingRank: "S",
      ageMinutes: 20,
    });
    expect(shouldOpenBreakingFlash(h, false)).toBe(false);
    expect(
      pickNextBreakingFlashHero({ hero: h, flashHeroes: [] }, false),
    ).toBeNull();
  });

  it("같은 clash라도 국경 교전이면 연다", () => {
    const h = hero({
      title: "Clashes erupt along India-Pakistan border, two soldiers killed",
      breakingGrade: 9,
      breakingRank: "S",
      ageMinutes: 20,
    });
    expect(shouldOpenBreakingFlash(h, false)).toBe(true);
  });
});

describe("2차 중-2 — «핵심»·민간 원전·nuclear talks는 핵 위협이 아니다", () => {
  it("«핵심»만 있는 한국어 제목은 nuclear도 stress도 아니다", () => {
    for (const title of [
      "우크라이나 협상 핵심 쟁점은 영토와 안보 보장",
      "한미일 정상회담 핵심 의제는 공급망",
    ]) {
      const c = classifyConflictFlash(title);
      expect(c.eventClass, title).not.toBe("nuclear");
      expect(c.polarity, title).not.toBe("stress");
      expect(resolveConflictFlashBed(title), title).not.toBe("dark");
    }
  });

  it("민간 원전 재가동(Japan restarts nuclear reactor)과 nuclear talks는 핵 위협에서 빠진다", () => {
    expect(
      classifyConflictFlash("Japan restarts nuclear reactor after safety review").eventClass,
    ).toBe("unknown");
    const talks = classifyConflictFlash("Iran nuclear talks resume in Geneva");
    expect(talks.eventClass).toBe("diplomacy");
    expect(talks.polarity).toBe("ease");
  });

  it("실제 핵실험·핵 경보·원전 피격은 nuclear로 남는다", () => {
    expect(classifyConflictFlash("North Korea conducts nuclear test")).toEqual({
      eventClass: "nuclear",
      polarity: "stress",
    });
    expect(classifyConflictFlash("북한이 핵실험을 감행했다")).toEqual({
      eventClass: "nuclear",
      polarity: "stress",
    });
    expect(classifyConflictFlash("Russia raises nuclear alert level").eventClass).toBe("nuclear");
    expect(classifyConflictFlash("Russian drone strikes Zaporizhzhia nuclear plant")).toEqual({
      eventClass: "nuclear",
      polarity: "stress",
    });
    expect(classifyConflictFlash("러시아, 우크라이나 원전 피격")).toEqual({
      eventClass: "nuclear",
      polarity: "stress",
    });
    expect(classifyConflictFlash("이란 핵시설 공격").eventClass).toBe("nuclear");
  });

  it("formatWhyImportant는 «핵심»을 핵 신호로 세지 않는다", () => {
    expect(
      formatWhyImportant("russia-ukraine", "우크라이나 협상 핵심 쟁점은 영토", "ko"),
    ).not.toMatch(/핵이나 미사일/);
    expect(formatWhyImportant("middle-east", "Iran missile attack on Israel", "ko")).toMatch(
      /핵이나 미사일/,
    );
  });

  it("이란 Tier3 단독 A급이 «핵심»만으로 FLASH_KINETIC 예외를 타지 않는다", () => {
    const base = {
      trustTier: 3 as const,
      breakingGrade: 7,
      breakingRank: "A" as const,
      ageMinutes: 10,
      verdict: {
        verdict: "confirmed" as const,
        independentCount: 1,
        sources: ["Reuters"],
        partyOnly: false,
        tier1Confirmed: true,
      },
    };
    // 옛 규칙: 맨 「핵」이 「핵심」에 걸려 iranKinetic 예외 → 열림. 이제는 닫힘
    const onlyCoreWord = hero({ ...base, title: "이란, 협상의 핵심은 외교라고 밝혀" });
    expect(shouldOpenBreakingFlash(onlyCoreWord, false)).toBe(false);
    // 실제 미사일은 그대로 예외
    const missile = hero({ ...base, title: "이란, 미사일 발사" });
    expect(shouldOpenBreakingFlash(missile, false)).toBe(true);
  });
});
