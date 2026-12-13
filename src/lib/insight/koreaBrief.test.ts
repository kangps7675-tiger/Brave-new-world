import { describe, expect, it } from "vitest";
import { isUsableForCard, linkEntry } from "@/data/koreaLinkMap";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { PRESCRIPTIVE } from "./koreaCard";
import { FRESH_NEWS_MS, NEWS_PER_SECTION, RECENT_DOC_MS, IMPLICATIONS, ageLabel, buildKoreaBrief, implicationRefs } from "./koreaBrief";

const NOW = Date.parse("2026-12-06T12:00:00Z");
const hAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

const news = (o: Partial<NewsStreamItem>): NewsStreamItem => ({
  id: "n1",
  title: "Headline",
  link: "https://news.test/a",
  source: "Reuters",
  pubDate: hAgo(2),
  theater: "middle-east",
  trustTier: 1,
  ...o,
});
const doc = (o: Partial<PolledDoc>): PolledDoc =>
  ({
    id: "d1",
    issuerId: "us",
    kind: "joint-statement",
    title: "Joint statement on Korea and Japan",
    url: "https://gov.test/d1",
    publishedAt: hAgo(24),
    summary: "",
    tags: "",
    feed: "f",
    agency: "State",
    ...o,
  }) as PolledDoc;

describe("최신성", () => {
  it("몇 분·시간·일 전인지 적는다", () => {
    expect(ageLabel(NOW - 30_000, NOW)).toBe("방금");
    expect(ageLabel(NOW - 20 * 60_000, NOW)).toBe("20분 전");
    expect(ageLabel(NOW - 5 * 3_600_000, NOW)).toBe("5시간 전");
    expect(ageLabel(NOW - 3 * 86_400_000, NOW)).toBe("3일 전");
    expect(ageLabel(NOW - 200 * 86_400_000, NOW)).toBe("6개월 전");
    expect(ageLabel(NOW - 800 * 86_400_000, NOW)).toBe("2년 전");
  });

  it("72시간보다 오래된 기사는 빼고, 오래된 공식 문서는 빼지 않고 과거 근거로 표시한다", () => {
    const b = buildKoreaBrief({
      news: [
        news({ id: "fresh", title: "fresh one" }),
        news({ id: "old", title: "old one", link: "https://news.test/old", pubDate: new Date(NOW - FRESH_NEWS_MS - 3_600_000).toISOString() }),
      ],
      docs: [
        doc({ id: "newdoc" }),
        doc({ id: "olddoc", url: "https://gov.test/old", publishedAt: new Date(NOW - RECENT_DOC_MS - 86_400_000).toISOString() }),
      ],
      now: NOW,
    });
    const ids = b.sections.flatMap((s) => s.news.map((n) => n.id));
    expect(ids).toEqual(["fresh"]);
    const docIds = [...new Set([...b.sections.flatMap((s) => s.docs), ...b.diplomacy.docs].map((d) => d.id))];
    expect(docIds.sort()).toEqual(["newdoc", "olddoc"]);
    const all = [...b.sections.flatMap((s) => s.docs), ...b.diplomacy.docs];
    expect(all.find((d) => d.id === "olddoc")!.past).toBe(true);
    expect(all.find((d) => d.id === "newdoc")!.past).toBe(false);
    expect(b.droppedStale).toBe(1);
    expect(b.newestAt).toBe(Math.max(NOW - 2 * 3_600_000, NOW - 24 * 3_600_000));
  });

  it("새 소식이 없는 전선은 비어 있고 시사점도 보이지 않는다(옛 기사로 채우지 않는다)", () => {
    const b = buildKoreaBrief({ news: [news({ theater: "middle-east" })], docs: [], now: NOW });
    const mid = b.sections.find((s) => s.id === "middle-east")!;
    const tw = b.sections.find((s) => s.id === "china-taiwan")!;
    expect(mid.active).toBe(true);
    expect(mid.implication).not.toBeNull();
    expect(tw.active).toBe(false);
    expect(tw.news).toHaveLength(0);
    expect(tw.implication).toBeNull();
    expect(b.cross).toBeNull();
  });

  it("중동과 대만해협에 새 소식이 함께 있을 때만 종합 시사점이 나온다", () => {
    const b = buildKoreaBrief({
      news: [news({ id: "a" }), news({ id: "b", theater: "china-taiwan", link: "https://news.test/b", title: "other headline" })],
      docs: [],
      now: NOW,
    });
    expect(b.cross).not.toBeNull();
  });
});

describe("확인처 링크", () => {
  it("링크(http/https)가 없거나 잘못된 기사·문서는 싣지 않는다", () => {
    const b = buildKoreaBrief({
      news: [news({ id: "ok" }), news({ id: "nolink", link: "", title: "no link" }), news({ id: "js", link: "javascript:alert(1)", title: "js link" })],
      docs: [doc({ id: "okdoc" }), doc({ id: "baddoc", url: "ftp://x" })],
      now: NOW,
    });
    const all = [...b.sections.flatMap((s) => s.news), ...b.sections.flatMap((s) => s.docs), ...b.diplomacy.docs];
    expect([...new Set(all.map((x) => x.id))].sort()).toEqual(["ok", "okdoc"]);
    for (const x of all) expect(/^https?:\/\//.test(x.link)).toBe(true);
  });

  it("같은 제목·같은 주소는 한 번만, 한 전선에 10건까지", () => {
    const rows = Array.from({ length: 14 }, (_, i) => news({ id: `n${i}`, title: `distinct headline ${i}`, link: `https://news.test/${i}`, pubDate: hAgo(i + 1) }));
    rows.push(news({ id: "dup", title: "Distinct   Headline 0!", link: "https://news.test/dup", pubDate: hAgo(0.5) }));
    const b = buildKoreaBrief({ news: rows, docs: [], now: NOW });
    const mid = b.sections.find((s) => s.id === "middle-east")!;
    expect(mid.news).toHaveLength(NEWS_PER_SECTION);
    expect(new Set(mid.news.map((n) => n.title.toLowerCase().replace(/[^a-z0-9]/g, ""))).size).toBe(NEWS_PER_SECTION);
  });

  it("문서는 찍어 둔 첫 화면·보관 원본이 있을 때만 그 주소를 단다", () => {
    const b = buildKoreaBrief({
      news: [],
      docs: [doc({ id: "p", fileAvailable: true, fileRendered: true }), doc({ id: "q", url: "https://gov.test/q", fileAvailable: false })],
      now: NOW,
    });
    const docs = [...b.sections.flatMap((s) => s.docs), ...b.diplomacy.docs];
    expect(docs.find((d) => d.id === "p")!.photoUrl).toBe("/api/official-docs/image/p");
    expect(docs.find((d) => d.id === "q")!.photoUrl).toBeUndefined();
  });
});

describe("전선 안 잡다한 기사·문서 거르기", () => {
  it("중동 칸에는 미국 국내 기사·날씨 단신을 싣지 않고, 안보 기사는 남긴다", () => {
    const b = buildKoreaBrief({
      news: [
        news({ id: "cyber", title: "Cyberattacks target US unemployment insurance systems in at least 17 states" }),
        news({ id: "weather", title: "Weather forecast: rain returns, flooding feared", pubDate: hAgo(1) }),
        news({ id: "irgc", title: "IRGC says it downed a US MQ-9 drone over Bushehr", pubDate: hAgo(3) }),
      ],
      docs: [],
      now: NOW,
    });
    const mid = b.sections.find((s) => s.id === "middle-east")!;
    expect(mid.news.map((n) => n.id)).toEqual(["irgc"]);
  });

  it("한반도·일본 칸에는 관광·소비재·지방 정치 기사를 싣지 않는다", () => {
    const b = buildKoreaBrief({
      news: [
        news({ id: "bohol", theater: "japan", title: "Bohol targets Japan, China chartered flights in 2027" }),
        news({ id: "tesla", theater: "korea", title: "Tesla FSD South Korea: 183,407 China-Made Cars Wait", pubDate: hAgo(1) }),
        news({ id: "mayor", theater: "korea", title: "Seoul Mayor Oh Se-hoon Holds One-Person Protest Against Impeachment", pubDate: hAgo(2) }),
        news({ id: "dprk", theater: "korea", title: "North Korea warns it will target Japan's long-range missile bases", pubDate: hAgo(3) }),
      ],
      docs: [],
      now: NOW,
    });
    const kj = b.sections.find((s) => s.id === "korea-japan")!;
    expect(kj.news.map((n) => n.id)).toEqual(["dprk"]);
  });

  it("공식 문서 칸에 스포츠 단신을 싣지 않는다", () => {
    const b = buildKoreaBrief({
      news: [],
      docs: [
        doc({ id: "weight", issuerId: "ir", kind: "press-release", title: "Iranian female weightlifter sets three records at Qatar Cup" }),
        doc({ id: "stmt", url: "https://gov.test/stmt", title: "Iran condemns Israeli strike on nuclear site" }),
      ],
      now: NOW,
    });
    const ids = [...new Set([...b.sections.flatMap((s) => s.docs), ...b.diplomacy.docs].map((d) => d.id))];
    expect(ids).toEqual(["stmt"]);
  });

  it("같은 문서가 http·https 두 주소로 와도 한 번만 싣는다", () => {
    const b = buildKoreaBrief({
      news: [],
      docs: [
        doc({ id: "a", url: "http://mfa.test/joint", title: "Latvia and Japan strengthen cooperation on hybrid threats" }),
        doc({ id: "b", url: "https://mfa.test/joint", title: "Latvia and Japan strengthen cooperation on hybrid threats" }),
      ],
      now: NOW,
    });
    expect(b.diplomacy.docs.map((d) => d.id)).toEqual(["a"]);
  });

  it("번역이 매장·네트워크로 굳어 있어도 화면에는 바로잡아 싣는다", () => {
    const b = buildKoreaBrief({
      news: [
        news({
          id: "outlets",
          title: "IRGC Says It Seized Third US Underwater Drone: how 13 outlets framed it",
          titleKo: "IRGC, 미국의 세 번째 수중 드론 압수: 13개 매장에서 이를 프레임에 넣은 방법",
        }),
      ],
      docs: [
        doc({
          id: "nl",
          title: "Joint Statement by the State of Qatar and the Kingdom of the Netherlands",
          titleKo: "카타르 국가와 네트워크 왕국의 공동 성명",
        }),
      ],
      now: NOW,
    });
    const mid = b.sections.find((s) => s.id === "middle-east")!;
    expect(mid.news[0].title).toBe("IRGC, 미국의 세 번째 수중 드론 압수: 13개 매체에서 이를 프레임에 넣은 방법");
    expect(b.diplomacy.docs[0].title).toBe("카타르 국가와 네덜란드 왕국의 공동 성명");
  });
});

const digits = (s: string) => s.replace(/[.,]/g, "");
const numbers = (s: string) => (s.match(/\d[\d.,]*\d|\d/g) ?? []).map(digits);

describe.each(Object.entries(IMPLICATIONS))("시사점 %s", (_k, imp) => {
  it("근거는 모두 카드에 쓸 수 있는 항목이다", () => {
    for (const id of implicationRefs(imp)) {
      const e = linkEntry(id);
      expect(e, id).toBeTruthy();
      expect(isUsableForCard(e!), id).toBe(true);
    }
  });

  it("문장 속 숫자는 근거 값에 실제로 있다", () => {
    for (const s of [...imp.facts, imp.gain, imp.risk]) {
      const hay = s.refs
        .map((r) => linkEntry(r))
        .map((e) => digits(JSON.stringify(e?.value) + " " + e?.asOf + " " + e?.labelKo + " " + e?.note))
        .join(" | ");
      for (const n of numbers(s.text)) expect(hay.includes(n), `${n} ← ${s.text}`).toBe(true);
    }
  });

  it("보도로만 확인된 근거가 섞인 판단은 확신도 높음을 쓰지 않고, 정책 처방이 없다", () => {
    for (const s of [imp.gain, imp.risk]) {
      if (s.refs.some((r) => linkEntry(r)!.confidence === "secondary")) expect(s.confidence).not.toBe("높음");
      expect(PRESCRIPTIVE.test(s.text)).toBe(false);
    }
    for (const f of imp.facts) expect(PRESCRIPTIVE.test(f.text)).toBe(false);
    expect(imp.watch.trim().length).toBeGreaterThan(0);
  });
});
