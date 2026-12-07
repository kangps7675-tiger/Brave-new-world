import { describe, expect, it } from "vitest";
import type { BriefDoc, BriefNews, BriefSection, KoreaBrief, BriefSectionId } from "./koreaBrief";
import {
  ANTHROPIC_MESSAGES_URL,
  applyLocaleStrings,
  buildLocalePlan,
  buildLocalePrompt,
  parseLocaleTranslation,
  renderLocaleBriefMail,
  translateLocalePlan,
} from "./briefLocale";

/**
 * 언어별 브리핑 — 번역은 언어당 한 번, 응답이 어긋나면 영어로, 렌더는 같은 종이·같은 카드에 라벨만 그 언어.
 * 여기서 보는 것: 실릴 것만 번역 목록에 오르는가 · 순서·길이가 어긋난 응답을 거부하는가 ·
 * 키가 없거나 호출이 실패하면 null(영어 폴백)인가 · 오른쪽 언어에 dir="rtl"이 붙는가.
 */

const NOW = Date.parse("2026-12-07T22:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

const news = (id: string, title: string, at: number, theater: string): BriefNews => ({
  id,
  title,
  source: "Reuters",
  link: `https://news.test/${id}`,
  at,
  age: "2시간 전",
  imageUrl: undefined,
  summary: undefined,
  theater,
}) as BriefNews;

const doc = (id: string, title: string, issuer: string): BriefDoc => ({
  id,
  title,
  issuer,
  kind: "gazette",
  link: `https://gazette.test/${id}`,
  at: NOW - 30 * 3_600_000,
  age: "30시간 전",
  date: iso(NOW - 30 * 3_600_000).slice(0, 10),
  past: false,
  summaryExcerpt: `${title} — summary`,
});

const section = (id: BriefSectionId, docs: BriefDoc[] = []): BriefSection => ({
  id,
  title: id,
  subtitle: "",
  news: [news(`${id}-1`, `Report from ${id}`, NOW - 2 * 3_600_000, id), news(`${id}-2`, `Second report from ${id}`, NOW - 5 * 3_600_000, id)],
  docs,
  active: true,
  implication: null,
  evidence: null,
});

const brief: KoreaBrief = {
  generatedAt: NOW,
  sections: [
    section("ukraine", [doc("u1", "Ukraine sanctions notice", "US Treasury")]),
    section("middle-east", [doc("m1", "Hormuz advisory", "UKMTO")]),
  ],
  diplomacy: { docs: [doc("d1", "Joint statement on the Red Sea", "State Department")], implication: null, evidence: null },
  cross: null,
  newestAt: NOW - 2 * 3_600_000,
  droppedStale: 0,
};

const plan = () => {
  const p = buildLocalePlan(brief, NOW, "ja");
  if (!p) throw new Error("plan missing");
  return p;
};

/** 번역기가 돌려줄 배열 — 자리마다 `ja:`를 붙여 원문과 구분한다 */
const translatedStrings = (p: ReturnType<typeof plan>) => p.strings.map((s) => `ja:${s}`);

describe("번역할 것 고르기", () => {
  it("실릴 라벨·전선·기사·문서만 목록에 오른다", () => {
    const p = plan();
    expect(p.strings.length).toBe(p.slots.length);
    expect(p.strings[0]).toBe("Global briefing");
    expect(p.strings).toContain("Russia–Ukraine");
    expect(p.strings).toContain("Report from ukraine");
    expect(p.strings).toContain("Ukraine sanctions notice");
    expect(p.strings).toContain("Joint statement on the Red Sea");
    // 번역하지 않는 것 — 출처 이름·날짜·링크는 목록에 없다
    expect(p.strings.some((s) => s.includes("news.test"))).toBe(false);
    expect(p.strings.some((s) => s === "Reuters")).toBe(false);
    // 24시간 기록 문장은 숫자를 넣은 완성 문장으로 간다
    expect(p.strings.some((s) => s.startsWith("In the last 24 hours: 2 new reports"))).toBe(true);
  });

  it("실을 것이 없으면 계획을 만들지 않는다", () => {
    const empty: KoreaBrief = {
      ...brief,
      sections: brief.sections.map((s) => ({ ...s, news: [], docs: [], active: false })),
      diplomacy: { docs: [], implication: null, evidence: null },
    };
    expect(buildLocalePlan(empty, NOW, "ja")).toBeNull();
  });

  it("프롬프트에 언어 이름과 순서 유지 지시가 들어간다", () => {
    const { system, user } = buildLocalePrompt(plan());
    expect(system).toContain("Japanese");
    expect(system.toLowerCase()).toContain("same order");
    const parsed = JSON.parse(user) as { language: string; count: number; strings: string[] };
    expect(parsed.language).toBe("Japanese");
    expect(parsed.strings.length).toBe(parsed.count);
  });
});

describe("번역 응답 반영", () => {
  it("자리마다 번역문을 되돌려 놓는다", () => {
    const p = plan();
    const next = applyLocaleStrings(p, translatedStrings(p));
    expect(next).not.toBeNull();
    expect(next!.labels.band).toBe("ja:Global briefing");
    expect(next!.fronts[0]!.title).toBe("ja:Russia–Ukraine");
    expect(next!.fronts[0]!.news[0]!.title).toBe("ja:Report from ukraine");
    expect(next!.fronts[0]!.docs[0]!.title).toBe("ja:Ukraine sanctions notice");
    expect(next!.diploDocs[0]!.title).toBe("ja:Joint statement on the Red Sea");
    // 원래 계획은 그대로다(사본을 만든다)
    expect(p.labels.band).toBe("Global briefing");
  });

  it("개수가 다르거나 빈 값이면 통째로 거부한다", () => {
    const p = plan();
    expect(applyLocaleStrings(p, p.strings.slice(0, -1))).toBeNull();
    expect(applyLocaleStrings(p, [...p.strings, "extra"])).toBeNull();
    expect(applyLocaleStrings(p, p.strings.map(() => ""))).toBeNull();
    expect(applyLocaleStrings(p, "not an array")).toBeNull();
  });

  it("코드 펜스가 붙은 응답도 읽는다", () => {
    expect(parseLocaleTranslation('```json\n{"strings":["가","나"]}\n```')).toEqual(["가", "나"]);
    expect(parseLocaleTranslation("no json here")).toBeNull();
  });
});

describe("번역 호출", () => {
  it("키가 없으면 부르지 않고 null을 준다(영어로 발송)", async () => {
    let called = 0;
    const fetchImpl = (async () => {
      called += 1;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    expect(await translateLocalePlan(plan(), { apiKey: null, fetchImpl })).toBeNull();
    expect(called).toBe(0);
  });

  it("한 번의 호출로 번역문을 돌려준다", async () => {
    const p = plan();
    const seen: { url: string; body: Record<string, unknown>; headers: Record<string, string> }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({
        url: String(input),
        body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ strings: translatedStrings(p) }) }] }), {
        status: 200,
      });
    }) as unknown as typeof fetch;

    const out = await translateLocalePlan(p, { apiKey: "sk-test", model: "claude-test", fetchImpl });
    expect(out).not.toBeNull();
    expect(out!.labels.band).toBe("ja:Global briefing");
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe(ANTHROPIC_MESSAGES_URL);
    expect(seen[0]!.body.model).toBe("claude-test");
    expect(seen[0]!.headers["x-api-key"]).toBe("sk-test");
  });

  it("호출이 실패하면 null — 발송은 영어 원문으로 계속된다", async () => {
    const failFetch = (async () => new Response("bad", { status: 500 })) as unknown as typeof fetch;
    expect(await translateLocalePlan(plan(), { apiKey: "sk-test", fetchImpl: failFetch })).toBeNull();

    const garbage = (async () =>
      new Response(JSON.stringify({ content: [{ type: "text", text: "sorry" }] }), { status: 200 })) as unknown as typeof fetch;
    expect(await translateLocalePlan(plan(), { apiKey: "sk-test", fetchImpl: garbage })).toBeNull();
  });

  it("영어·한국어는 번역하지 않는다", async () => {
    let called = 0;
    const fetchImpl = (async () => {
      called += 1;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    const en = buildLocalePlan(brief, NOW, "en")!;
    expect(await translateLocalePlan(en, { apiKey: "sk-test", fetchImpl })).toBe(en);
    expect(called).toBe(0);
  });
});

describe("언어별 메일", () => {
  it("번역문으로 같은 종이·같은 카드를 그린다", () => {
    const p = applyLocaleStrings(plan(), translatedStrings(plan()))!;
    const mail = renderLocaleBriefMail({
      plan: p,
      publicBase: "https://site.test",
      unsubscribeUrl: `https://site.test/email/unsubscribe?token=${"a".repeat(64)}`,
    });
    expect(mail).not.toBeNull();
    expect(mail!.subject).toBe(`[conflict-view] ja:Global briefing · ${mail!.subject.split(" · ").slice(1).join(" · ")}`);
    expect(mail!.html).toContain("ja:Global briefing");
    expect(mail!.html).toContain("ja:Russia–Ukraine");
    expect(mail!.html).toContain("https://site.test/email/unsubscribe?token=");
    expect(mail!.html).toContain("https://news.test/ukraine-1");
    expect(mail!.text).toContain("ja:Report from ukraine");
    // 영어 라벨이 그대로 남지 않는다
    expect(mail!.html).not.toContain(">Global briefing<");
  });

  it("오른쪽 언어는 dir=rtl을 단다", () => {
    const p = buildLocalePlan(brief, NOW, "ar")!;
    const mail = renderLocaleBriefMail({
      plan: applyLocaleStrings(p, translatedStrings(p))!,
      publicBase: "https://site.test",
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=x",
    });
    expect(mail!.html).toContain('dir="rtl"');
  });

  it("번역이 없으면 영어 라벨 그대로 — 영어 폴백 메일도 같은 카드다", () => {
    const mail = renderLocaleBriefMail({
      plan: plan(),
      publicBase: "https://site.test",
      unsubscribeUrl: "https://site.test/email/unsubscribe?token=x",
    });
    expect(mail!.html).toContain("Global briefing");
    expect(mail!.html).not.toContain('dir="rtl"');
  });
});
