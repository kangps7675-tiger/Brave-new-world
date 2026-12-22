import { describe, expect, it } from "vitest";
import { participantsOf, rareTagsOf } from "@/lib/news/eventScenarios";
import { groupBySide, polledDocsForFlash, splitRivalSides, type PolledDoc } from "./matchPolled";

const AT = Date.parse("2026-11-12T00:00:00Z");

function doc(over: Partial<PolledDoc>): PolledDoc {
  return {
    id: "x", issuerId: "us", kind: "statement", weight: "unilateral", title: "Doc", url: "https://example.gov/x",
    publishedAt: "2026-11-11", summary: "", tags: "", feed: "f", agency: "", ...over,
  };
}

describe("polledDocsForFlash", () => {
  it("같은 희귀 지명 태그 하나로는 붙지 않는다", () => {
    // 지명만 같고 무슨 일인지 겹치지 않는 문서 — 오늘 사건을 설명하지 않는다
    const rows = polledDocsForFlash(
      "Tanker attacked near the Strait of Hormuz",
      AT,
      [doc({ tags: "hormuz", title: "Statement on maritime security" })],
    );
    expect(rows).toEqual([]);
  });

  it("지명 태그·사안 유형·핵심어가 함께 겹치면 붙고, 그 이유를 남긴다", () => {
    const rows = polledDocsForFlash(
      "Tanker attacked near the Strait of Hormuz",
      AT,
      [doc({ tags: "hormuz", title: "Statement on the tanker attack near the Strait of Hormuz" })],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].reasons.places).toContain("hormuz");
    expect(rows[0].reasons.families).toEqual(expect.arrayContaining(["attack"]));
  });

  it("사안 유형과 당사국만 겹치고 핵심어가 하나도 겹치지 않는 문서는 붙지 않는다", () => {
    // 공격(+2) + 당사국(+1) = 3점이지만, 지명·인물·기관·구체 사안 낱말이 하나도 겹치지 않는 문서다
    const generic = doc({ issuerId: "us", title: "Statement on military operations in the region" });
    expect(polledDocsForFlash("US strikes reported in the region", AT, [generic])).toEqual([]);
    // 핵심어가 한 개만 겹쳐도(문턱 3) 붙지 않는다 — 낱말 하나로 잇는 것은 추측이다
    const oneWord = doc({ issuerId: "us", title: "Statement on the attack" });
    expect(polledDocsForFlash("US strikes reported in the region", AT, [oneWord])).toEqual([]);
  });

  it("맞서는 당사국 예외도 핵심어 겹침 없이는 통과하지 못한다", () => {
    const flash = "US adds Chinese firms to export control entity list, China vows countermeasures";
    const vague = doc({ id: "cn-vague", issuerId: "cn", url: "https://cn.gov/vague", title: "Spokesperson on regional stability" });
    expect(polledDocsForFlash(flash, AT, [vague])).toEqual([]);
    const concrete = doc({ id: "cn-list", issuerId: "cn", url: "https://cn.gov/list", title: "China list of firms" });
    expect(polledDocsForFlash(flash, AT, [concrete]).map((m) => m.doc.id)).toEqual(["cn-list"]);
  });

  it("우크라이나 전력망 미사일 타격 속보에는 미 EIA 에너지 가격 전망 문서가 붙지 않는다", () => {
    const eia = doc({
      id: "eia-global-prices",
      issuerId: "us",
      url: "https://www.eia.gov/pressroom/releases/press596.php",
      title: "EIA expects global energy prices to rise",
      summary: "Short-Term Energy Outlook forecasts higher crude oil and natural gas prices.",
      tags: "topic:energy,topic:macro",
      agency: "Energy Information Administration",
    });
    const en = "Russian missile strikes hit Ukraine energy infrastructure, causing power outages across the country";
    const ko = "러시아 미사일이 우크라이나 에너지 인프라를 타격해 대규모 정전이 발생했다";
    expect(polledDocsForFlash(en, AT, [eia])).toEqual([]);
    expect(polledDocsForFlash(ko, AT, [eia])).toEqual([]);
    // 대조 — 유가·가스 시장 속보에는 그대로 붙는다
    expect(
      polledDocsForFlash("Brent crude prices jump after OPEC cuts production", AT, [eia]).map((m) => m.doc.id),
    ).toEqual(["eia-global-prices"]);
  });

  it("지역·주체가 다른 전선을 가리키는 문서는 낱말이 겹쳐도 붙지 않는다", () => {
    const flash = "Missile strike damaged tanker insurance market near the Strait of Hormuz";
    const odesa = doc({
      id: "ua-1",
      issuerId: "ua",
      tags: "hormuz",
      title: "Missile strike damaged tanker insurance market at Odesa port",
    });
    expect(polledDocsForFlash(flash, AT, [odesa])).toEqual([]);
    const gulf = doc({
      id: "us-1",
      tags: "hormuz",
      title: "Missile strike damaged tanker insurance market near the Strait of Hormuz",
    });
    expect(polledDocsForFlash(flash, AT, [gulf]).map((m) => m.doc.id)).toEqual(["us-1"]);
  });

  it("주제 하나만 같으면 안 붙고, 당사자·고유 낱말이 함께 겹쳐야 붙는다", () => {
    const only = doc({ issuerId: "cn", tags: "topic:export-control", title: "Public meeting notice" });
    expect(polledDocsForFlash("New export control rules announced", AT, [only])).toEqual([]);
    const strong = doc({ issuerId: "us", tags: "topic:sanctions", title: "Sanctions on Rosneft shipping network", url: "https://example.gov/y" });
    const rows = polledDocsForFlash("US imposes sanctions on Rosneft shipping network, Russia says", AT, [strong]);
    expect(rows).toHaveLength(1);
    expect(rows[0].reasons.actor).toBe(true);
    expect(rows[0].reasons.terms).toContain("rosneft");
  });

  it("나라 이름만 나온 글에는 그 나라 문서를 붙이지 않는다", () => {
    const rows = polledDocsForFlash("US president speaks in Ohio", AT, [doc({ issuerId: "us", title: "Statement by the President" })]);
    expect(rows).toEqual([]);
  });

  it("발행일이 범위 밖이거나 없으면 뺀다", () => {
    const old = doc({ tags: "hormuz", publishedAt: "2026-10-01" });
    const future = doc({ tags: "hormuz", publishedAt: "2026-11-20", url: "https://example.gov/f" });
    const none = doc({ tags: "hormuz", publishedAt: null, url: "https://example.gov/n" });
    expect(polledDocsForFlash("Attack near Hormuz", AT, [old, future, none])).toEqual([]);
  });

  it("이미 승인 문서로 보이는 주소는 제외하고, 한 나라에서는 2건만 점수순으로", () => {
    const rows = [1, 2, 3, 4].map((i) =>
      doc({ id: String(i), url: `https://example.gov/${i}`, tags: "hormuz", title: "Statement on the tanker attack near Hormuz", publishedAt: `2026-11-0${i + 4}` }),
    );
    const out = polledDocsForFlash("Tanker attacked near Hormuz", AT, rows, { excludeUrls: new Set(["https://example.gov/4"]) });
    expect(out.map((r) => r.doc.id)).toEqual(["3", "2"]);
  });

  it("일본어·중국어·러시아어·우크라이나어 제목은 영어 번역으로 핵심어를 맞춘다", () => {
    expect(rareTagsOf("ホルムズ海峡での船舶への攻撃について")).toContain("hormuz");
    expect(rareTagsOf("外交部发言人就红海局势答记者问")).toContain("red-sea");
    expect(rareTagsOf("Удар по Харкову та Херсону")).toEqual(expect.arrayContaining(["kharkiv", "kherson"]));
    expect(rareTagsOf("Сектор Газа: заявление МИД")).toContain("gaza");
    // 러시아어 "газа"(가스의)는 가자로 읽지 않는다
    expect(rareTagsOf("Экспорт природного газа вырос")).toEqual([]);
    const title = "ホルムズ海峡における商船への攻撃に関する外務大臣談話";
    const tags = rareTagsOf(title).join(",");
    // 영어 번역이 있으면 그 낱말로 맞물린다
    const translated = doc({
      title,
      titleEn: "Foreign Minister's statement on the attack on a merchant tanker in the Strait of Hormuz",
      tags,
    });
    expect(polledDocsForFlash("Tanker attacked near the Strait of Hormuz", AT, [translated])).toHaveLength(1);
    // 번역이 없으면 라틴 핵심어가 없어 지명 태그만으로는 붙지 않는다(빈 자리로 둔다)
    const untranslated = doc({ id: "ja-raw", url: "https://mofa.go.jp/raw", title, tags });
    expect(polledDocsForFlash("Tanker attacked near the Strait of Hormuz", AT, [untranslated])).toEqual([]);
  });

  it("영어가 아닌 제목은 영어 번역의 단어로도 속보와 맞춰 본다", () => {
    const ua = doc({ issuerId: "ua", title: "Андрій Сибіга обговорив санкції проти Rosneft", titleEn: "Andrii Sybiha discussed sanctions on Rosneft shipping network", tags: "topic:sanctions" });
    const rows = polledDocsForFlash("US imposes sanctions on Rosneft shipping network, Ukraine says", AT, [ua]);
    expect(rows).toHaveLength(1);
    expect(rows[0].reasons.terms).toEqual(expect.arrayContaining(["rosneft"]));
  });

  it("한 나라가 자리를 독차지하지 않아 당사국 양쪽이 같이 붙고, 나라별로 묶인다", () => {
    const us = [1, 2, 3].map((i) =>
      doc({ id: `us${i}`, issuerId: "us", url: `https://us.gov/${i}`, tags: "hormuz", title: "Statement on the tanker attack near Hormuz", publishedAt: `2026-11-0${i + 5}` }),
    );
    const cn = doc({ id: "cn1", issuerId: "cn", url: "https://cn.gov/1", tags: "hormuz", title: "Statement on the tanker attack near Hormuz", publishedAt: "2026-11-05" });
    const out = polledDocsForFlash("Tanker attacked near Hormuz", AT, [...us, cn]);
    expect(out.map((r) => r.doc.id)).toEqual(["us3", "us2", "cn1"]);
    const groups = groupBySide(out);
    expect(groups.map((g) => g.issuerId)).toEqual(["us", "cn"]);
    expect(groups[0].matches).toHaveLength(2);
  });

  describe("맞서는 당사국 쌍", () => {
    const flash = "US adds Chinese firms to export control entity list, China vows countermeasures";
    // 당사자(1) + 겹치는 고유 낱말 하나(1) = 2점. 평소엔 안 붙지만 두 맞수가 함께 나온 속보에서는 붙는다.
    // 핵심어(중국·기업·명단)는 겹쳐야 한다 — 겹치지 않으면 아래처럼 맞수 예외로도 붙지 않는다.
    const cnReply = (over: Partial<PolledDoc> = {}) => doc({ id: "cn1", issuerId: "cn", url: "https://cn.gov/1", title: "China list of firms", publishedAt: "2026-11-02", ...over });
    const usList = (i: number) => doc({ id: `us${i}`, issuerId: "us", url: `https://us.gov/${i}`, tags: "topic:export-control", title: `Entity list additions ${i} export control`, publishedAt: `2026-11-1${i}` });

    it("두 맞수가 함께 나온 속보에서는 상대 쪽 반응 문서가 낮은 기준으로도 붙고 표시가 남는다", () => {
      const rows = polledDocsForFlash(flash, AT, [cnReply()]);
      expect(rows).toHaveLength(1);
      expect(rows[0].reasons.rival).toBe(true);
    });

    it("한쪽만 나온 속보에서는 느슨하게 받지 않는다", () => {
      expect(polledDocsForFlash("China vows countermeasures", AT, [cnReply()])).toEqual([]);
    });

    it("맞수가 아닌 나라 문서는 느슨하게 받지 않는다", () => {
      const de = doc({ id: "de1", issuerId: "de", url: "https://de.gov/1", title: "China list of firms" });
      expect(polledDocsForFlash(flash, AT, [de])).toEqual([]);
    });

    it("한쪽 점수가 훨씬 높아도 상대 쪽이 한 건 이상 같이 뽑힌다", () => {
      const out = polledDocsForFlash(flash, AT, [usList(1), usList(2), cnReply()]);
      expect(out.map((r) => r.doc.issuerId).sort()).toEqual(["cn", "us", "us"]);
    });

    it("splitRivalSides는 맞서는 쌍을 쌍에 적힌 순서(미국→중국)대로 왼쪽·오른쪽에 놓고 나머지를 따로 둔다", () => {
      const eu = doc({ id: "eu1", issuerId: "eu", url: "https://eu.gov/1", tags: "hormuz" });
      const groups = groupBySide([
        { doc: cnReply(), score: 5, reasons: { places: [], topics: [], terms: [], families: [], actor: true } },
        { doc: eu, score: 4, reasons: { places: [], topics: [], terms: [], families: [], actor: false } },
        { doc: usList(1), score: 4, reasons: { places: [], topics: [], terms: [], families: [], actor: true } },
      ]);
      const { pair, rest } = splitRivalSides(groups);
      expect(pair?.map((g) => g.issuerId)).toEqual(["us", "cn"]);
      expect(rest.map((g) => g.issuerId)).toEqual(["eu"]);
      expect(splitRivalSides(groups.filter((g) => g.issuerId !== "cn")).pair).toBeNull();
    });
  });
});

describe("서 있는 규범 — 몇 해 전 조약·관보", () => {
  it("몇 해 전 조약이라도 지명 태그 하나로는 사건을 설명하지 못하면 붙지 않는다", () => {
    const treaty = doc({
      id: "t1",
      issuerId: "ir",
      kind: "treaty",
      url: "https://treaties.un.org/doc/hormuz",
      title: "Hormuz transit agreement",
      tags: "hormuz",
      publishedAt: "2017-03-04",
    });
    // 해협에서 해상 사건이 난 것이 아니면 통항 조약은 오늘 사건의 배경이 아니다
    expect(polledDocsForFlash("Iran opens a customs office near the Strait of Hormuz", AT, [treaty])).toEqual([]);
    // 지명 태그 하나만 겹치는 문서도 붙지 않는다 — 핵심어가 3개는 겹쳐야 한다
    expect(polledDocsForFlash("Tanker seized near the Strait of Hormuz", AT, [treaty])).toEqual([]);
    // 조약 제목·요약이 오늘 사건의 낱말을 실제로 담고 있으면 배경으로 붙는다
    const named = doc({
      id: "t1b",
      issuerId: "ir",
      kind: "treaty",
      url: "https://treaties.un.org/doc/hormuz-seizure",
      title: "Seizure of tankers in the Strait of Hormuz: agreed rules",
      tags: "hormuz",
      publishedAt: "2017-03-04",
    });
    expect(polledDocsForFlash("Tanker seized near the Strait of Hormuz", AT, [named]).map((r) => r.doc.id)).toEqual(["t1b"]);
  });

  it("몇 해 전 조약도 같은 사안 유형(통항·봉쇄)까지 겹치면 오늘 사건의 배경으로 붙는다", () => {
    const treaty = doc({
      id: "t2",
      issuerId: "ir",
      kind: "treaty",
      url: "https://treaties.un.org/doc/transit",
      title: "Transit passage through straits: legal basis",
      tags: "hormuz",
      publishedAt: "1982-12-10",
    });
    const rows = polledDocsForFlash("Iran threatens to shut transit passage through the Strait of Hormuz", AT, [treaty]);
    expect(rows.map((r) => r.doc.id)).toEqual(["t2"]);
    expect(rows[0].reasons.families).toContain("passage");
  });

  it("관보 원문 호스트는 종류가 무엇이든 서 있는 규범으로 보고, 고유 낱말·사안 유형은 그대로 요구한다", () => {
    const oldGazette = doc({
      id: "g1",
      issuerId: "us",
      kind: "press-release",
      url: "https://www.federalregister.gov/d/2016-10001",
      title: "Iran petroleum sanctions: shipping sector",
      publishedAt: "2017-05-02",
    });
    // 고유한 낱말(petroleum)과 사안 유형(제재)이 함께 겹친다
    const rows = polledDocsForFlash("New Iran sanctions on petroleum shipments", AT, [oldGazette]);
    expect(rows.map((r) => r.doc.id)).toEqual(["g1"]);
  });

  it("아주 오래된 조약이라도 나라 이름 하나만으로는 붙이지 않는다", () => {
    const ancient = doc({
      id: "t4",
      issuerId: "ir",
      kind: "treaty",
      url: "https://treaties.un.org/doc/ancient",
      title: "Iran friendship agreement",
      publishedAt: "1936-07-20",
    });
    expect(polledDocsForFlash("Tanker attacked near the Strait of Hormuz", AT, [ancient])).toEqual([]);
  });
});

describe("polledDocsForFlash — 회담 속보", () => {
  const flash = "US-China trade talks in Geneva: US and Chinese delegations agree to extend tariff truce, Taiwan also mentioned";
  const mk = (id: string, issuerId: string) =>
    doc({ id, issuerId, url: `https://${issuerId}.gov/${id}`, title: "Statement on US-China trade talks in Geneva and the tariff truce" });

  it("마주 앉은 나라(미국·중국)의 문서만 붙고, 본문에서 한 번 스친 제3국 문서는 붙지 않는다", () => {
    const ids = polledDocsForFlash(flash, AT, [mk("us1", "us"), mk("cn1", "cn"), mk("tw1", "tw"), mk("ru1", "ru")]).map((m) => m.doc.id);
    expect(ids).toEqual(expect.arrayContaining(["us1", "cn1"]));
    expect(ids).not.toContain("tw1");
    expect(ids).not.toContain("ru1");
  });

  it("회담이 아닌 속보에는 이 제한을 걸지 않는다", () => {
    const strike = "US strikes Chinese-flagged tanker near Taiwan";
    const d = doc({ id: "tw2", issuerId: "tw", url: "https://tw.gov/2", title: "Statement on US strikes on Chinese-flagged tanker near Taiwan" });
    expect(polledDocsForFlash(strike, AT, [d]).map((m) => m.doc.id)).toEqual(["tw2"]);
  });

  it("일본·인도처럼 속보 연결에는 없는 나라도 회담 당사국이면 그 문서가 붙는다", () => {
    const talks = "Japan and China hold foreign minister talks in Tokyo over the East China Sea";
    const t = (id: string, issuerId: string) =>
      doc({ id, issuerId, url: `https://${issuerId}.gov/${id}`, title: "Statement on Japan-China foreign minister talks in Tokyo over the East China Sea" });
    const ids = polledDocsForFlash(talks, AT, [t("jp1", "jp"), t("cn1", "cn"), t("us1", "us")]).map((m) => m.doc.id);
    expect(ids).toEqual(expect.arrayContaining(["jp1", "cn1"]));
    expect(ids).not.toContain("us1");
  });

  it("회담에 다자 나라가 여럿 나오면 같은 비중의 나라 문서가 모두 남는다", () => {
    const summit = "India, Japan and the EU hold trade talks in Brussels, India and Japan press for tariff cuts";
    const t = (id: string, issuerId: string) =>
      doc({ id, issuerId, url: `https://${issuerId}.gov/${id}`, title: "Statement on India Japan EU trade talks in Brussels and tariff cuts" });
    const ids = polledDocsForFlash(summit, AT, [t("in1", "in"), t("jp1", "jp"), t("eu1", "eu"), t("ru1", "ru")]).map((m) => m.doc.id);
    expect(ids).toEqual(expect.arrayContaining(["in1", "jp1"]));
    expect(ids).not.toContain("ru1");
  });

  it("인도네시아는 인도로 읽지 않는다", () => {
    expect(participantsOf("Indonesia and Japan hold trade talks in Jakarta")).not.toContain("india");
    expect(participantsOf("인도네시아와 일본이 자카르타에서 회담했다")).not.toContain("india");
    expect(participantsOf("India and Japan hold trade talks")).toEqual(expect.arrayContaining(["india", "japan"]));
  });
});

describe("한국어 단신 한-영 브릿지 — 엄격한 가드는 그대로", () => {
  const flash = "이란, 호르무즈 해협 인근에서 유조선 나포";
  const hormuzDoc = (over: Partial<PolledDoc> = {}) =>
    doc({
      id: "ir-hormuz",
      issuerId: "ir",
      url: "https://mfa.ir/hormuz",
      tags: "hormuz",
      title: "Statement on the seizure of a tanker in the Strait of Hormuz",
      ...over,
    });

  it("영어 원문이 없는 한국어 단신도 같은 사안의 수집 문서에 붙는다", () => {
    const rows = polledDocsForFlash(flash, AT, [hormuzDoc()]);
    expect(rows.map((m) => m.doc.id)).toEqual(["ir-hormuz"]);
    expect(rows[0].reasons.places).toContain("hormuz");
    expect(rows[0].reasons.families).toContain("seizure");
  });

  it("한국어 단신에 다른 전선 문서는 붙지 않는다(regionMismatch)", () => {
    const odesa = hormuzDoc({
      id: "ua-odesa",
      issuerId: "ua",
      url: "https://mfa.ua/odesa",
      title: "Missile strike damaged tanker insurance market at Odesa port",
    });
    expect(polledDocsForFlash(flash, AT, [odesa])).toEqual([]);
  });

  it("지명 태그만 같고 핵심어가 모자라면 한국어 단신에도 붙지 않는다", () => {
    const vague = hormuzDoc({ id: "vague", title: "Statement on military operations in the region" });
    expect(polledDocsForFlash(flash, AT, [vague])).toEqual([]);
  });

  it("한국어 회담 속보도 마주 앉은 나라 문서만 붙인다(talksOnly)", () => {
    const talks =
      "미국과 중국이 제네바에서 무역 회담을 열었다. 미국 대표단과 중국 대표단은 관세 휴전 연장에 합의했다. 미국과 중국은 추가 협상을 예고했다. 대만도 언급됐다.";
    const mk = (id: string, issuerId: string) =>
      doc({
        id,
        issuerId,
        url: `https://${issuerId}.gov/${id}`,
        title: "Statement on US-China trade talks in Geneva and the tariff truce",
      });
    const ids = polledDocsForFlash(talks, AT, [mk("us1", "us"), mk("cn1", "cn"), mk("tw1", "tw")]).map((m) => m.doc.id);
    expect(ids).toEqual(expect.arrayContaining(["us1", "cn1"]));
    expect(ids).not.toContain("tw1");
  });

  it("한국어 거시 속보는 거시 기관 문서에만 붙고 전선 속보에는 안 붙는다", () => {
    const fed = doc({
      id: "fed",
      issuerId: "us",
      url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261201a.htm",
      title: "Federal Reserve issues FOMC statement",
      tags: "topic:monetary-policy,topic:macro",
    });
    expect(polledDocsForFlash("연준, 기준금리 25bp 인하", AT, [fed]).map((m) => m.doc.id)).toEqual(["fed"]);
    expect(polledDocsForFlash("러시아, 우크라이나 하르키우 미사일 공격", AT, [fed])).toEqual([]);
    expect(polledDocsForFlash("미국, 이란 석유 제재", AT, [fed])).toEqual([]);
  });
});
