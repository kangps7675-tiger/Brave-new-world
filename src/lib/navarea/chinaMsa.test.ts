import { describe, expect, it } from "vitest";
import {
  CHINA_MSA_LIST_URL,
  chinaMsaArticleToFeature,
  chinaMsaEnglishDocNo,
  chinaMsaListPageUrl,
  chinaMsaLocalToUtcIso,
  extractChinaMsaCoords,
  fetchChinaMsaLaunchHazards,
  isChinaMsaLaunchTitle,
  isChinaMsaWarningExpired,
  parseChinaMsaArticleHtml,
  parseChinaMsaListHtml,
  parseChinaMsaWindow,
  selectChinaMsaLaunchItems,
} from "./chinaMsa";
import { buildLaunchHazardPrecursors } from "@/lib/globalMissileWatch";

/* ── 실제 응답(2026-12-25 확인)을 그대로 본뜬 표본 ───────────────────────── */

const LIST_HTML = `<ul class="main_list_ul active">
  <li class="common_list main_list_li">
    <a href="/html/cnmsa/hxaq/article/2026/800c1550b55311ad.html" target="_blank">
      <span class="name">
        FIRING EXERCISES—HN282/26
      </span>
      <span class="time">
        2026-12-23
      </span>
    </a>
  </li>
  <li class="common_list main_list_li">
    <a href="/html/cnmsa/hxaq/article/2026/d39b632dee23d599.html" target="_blank">
      <span class="name">
        WRECKAGE FROM THE ROCKET WILL FALL—HN279/26
      </span>
      <span class="time">
        2026-12-22
      </span>
    </a>
  </li>
  <li class="common_list main_list_li">
    <a href="/html/cnmsa/hxaq/article/2026/680477b1e08bf027.html" target="_blank">
      <span class="name">
        ROCKET FIRING—HN274/26
      </span>
      <span class="time">
        2026-12-20
      </span>
    </a>
  </li>
  <li class="common_list main_list_li">
    <a href="/html/cnmsa/hxaq/article/2026/7c75daa671a04b26a1dfadf401603b28.html" target="_blank">
      <span class="name">
        火箭发射—琼航警282/26
      </span>
      <span class="time">
        2026-12-20
      </span>
    </a>
  </li>
</ul>`;

const ARTICLE_HN274 = `<h2 id="title">ROCKET FIRING—HN274/26</h2>
  <div class="msg clearfix">
    <div class="pull-left" style="width: 100%; text-align: center;">
      <span>来源：清澜海事局</span>
      <span>文号：HN274/26</span>
      <span>发布时间：2026-12-20 20:00</span>
    </div>
  </div>
  <div class="text" id="ch_p">
    <p>HN274/26 SOUTH CHINA SEA .ROCKET FIRING IN AREA WITHIN 5.4 SEA MILES RADIUS OF 19-36.00N 110-55.80E FROM 2340 UTC TO 0140 UTC DAILY FROM 20 TO 22 DEC. ENTERING PROHIBITED. HAINAN MSA CHINA.</p>
    <div class="foot_but"></div>
  </div>`;

const ARTICLE_HN279 = `<h2 id="title">WRECKAGE FROM THE ROCKET WILL FALL—HN279/26</h2>
  <div class="msg clearfix">
    <div class="pull-left" style="width: 100%; text-align: center;">
      <span>来源：清澜海事局</span>
      <span>文号：HN279/26</span>
      <span>发布时间：2026-12-22 15:52</span>
    </div>
  </div>
  <div class="text" id="ch_p">
    <p>HN279/26 SOUTH CHINA SEA .WRECKAGE FROM THE ROCKET WILL FALL IN AREA BOUNDED BY THE LINES JOINING 18-26.90N/111-02.09E、18-52.91N/111-38.24E、18-19.72N/112-07.37E AND 17-52.54N/111-29.90E  FROM 241400 UTC TO 241500 UTC  DEC. ENTERING PROHIBITED. HAINAN MSA CHINA.</p>
    <div class="foot_but"></div>
  </div>`;

describe("중국 해사국(MSA) 하이난 해사국 — 목록 · 본문 파서", () => {
  it("목록 HTML 에서 제목·날짜·절대 URL 을 읽는다", () => {
    const items = parseChinaMsaListHtml(LIST_HTML);
    expect(items).toHaveLength(4);
    expect(items[0]).toMatchObject({
      title: "FIRING EXERCISES—HN282/26",
      date: "2026-12-23",
      url: "https://www.msa.gov.cn/html/cnmsa/hxaq/article/2026/800c1550b55311ad.html",
    });
  });

  it("영문 공고 번호(HNnnn/yy)와 발사·로켓 제목만 고른다 — 중문 중복 공고는 뺀다", () => {
    expect(chinaMsaEnglishDocNo("ROCKET FIRING—HN274/26")).toBe("HN274/26");
    expect(chinaMsaEnglishDocNo("火箭发射—琼航警282/26")).toBeNull();
    expect(isChinaMsaLaunchTitle("ROCKET FIRING")).toBe(true);
    expect(isChinaMsaLaunchTitle("WRECKAGE FROM THE ROCKET WILL FALL")).toBe(true);
    expect(isChinaMsaLaunchTitle("FIRING EXERCISES")).toBe(false);

    const picked = selectChinaMsaLaunchItems(parseChinaMsaListHtml(LIST_HTML));
    expect(picked.map((i) => i.title)).toEqual([
      "WRECKAGE FROM THE ROCKET WILL FALL—HN279/26",
      "ROCKET FIRING—HN274/26",
    ]);
  });

  it("공고 HTML 에서 제목·문서번호·발행시각(UTC+8→UTC)·본문을 꺼낸다", () => {
    const a = parseChinaMsaArticleHtml(ARTICLE_HN274);
    expect(a).not.toBeNull();
    expect(a).toMatchObject({
      title: "ROCKET FIRING—HN274/26",
      docNo: "HN274/26",
      source: "清澜海事局",
      publishedLocal: "2026-12-20 20:00",
      publishedAt: "2026-12-20T12:00:00Z",
    });
    expect(a?.body).toContain("WITHIN 5.4 SEA MILES RADIUS OF 19-36.00N 110-55.80E");
    // 동아시아 현지 시각(UTC+8)을 UTC 로 바꾼다
    expect(chinaMsaLocalToUtcIso("2026-12-20 20:00")).toBe("2026-12-20T12:00:00Z");
    expect(chinaMsaLocalToUtcIso("날짜 없음")).toBeNull();
    expect(parseChinaMsaArticleHtml("<html><body>빈 페이지</body></html>")).toBeNull();
  });

  it("좌표는 원문 표기 그대로 읽는다 — 원형 반경 / 경계 꼭짓점", () => {
    // HN274: 원(반경 5.4해리) — "WITHIN 5.4 SEA MILES RADIUS OF 19-36.00N 110-55.80E"
    const a274 = parseChinaMsaArticleHtml(ARTICLE_HN274)!;
    expect(extractChinaMsaCoords(a274.body)).toEqual([[110.93, 19.6]]);
    const f274 = chinaMsaArticleToFeature(a274, { now: Date.parse("2026-12-21T00:00:00Z") })!;
    expect(f274.properties).toMatchObject({
      id: "CN-26-HN274",
      region: "CN",
      source: "msa",
      date: "2026-12-20T12:00:00Z",
      areaHint: "SOUTH CHINA SEA",
      radiusNm: 5.4,
    });
    expect(f274.geometry).toEqual({ type: "Point", coordinates: [110.93, 19.6] });

    // HN279: 꼭짓점 4개(슬래시·、 구분) → 닫힌 5점 폴리곤
    const a279 = parseChinaMsaArticleHtml(ARTICLE_HN279)!;
    const coords = extractChinaMsaCoords(a279.body);
    expect(coords).toHaveLength(4);
    expect(coords[0]).toEqual([111.03483, 18.44833]);
    const f279 = chinaMsaArticleToFeature(a279, { now: Date.parse("2026-12-24T14:30:00Z") })!;
    expect(f279.properties).toMatchObject({ id: "CN-26-HN279", region: "CN", source: "msa" });
    expect(f279.properties.radiusNm).toBeUndefined();
    expect(f279.geometry.type).toBe("Polygon");
    if (f279.geometry.type === "Polygon") {
      expect(f279.geometry.coordinates[0]).toHaveLength(5);
      expect(f279.geometry.coordinates[0]![0]).toEqual(f279.geometry.coordinates[0]![4]);
    }
  });

  it("발효 구간 — 원문에 적힌 시각만 읽는다(매일 반복 · 단일 구간)", () => {
    const a274 = parseChinaMsaArticleHtml(ARTICLE_HN274)!;
    expect(parseChinaMsaWindow(a274.body, a274.publishedAt)).toEqual({
      fromIso: "2026-12-20T23:40:00Z",
      toIso: "2026-12-23T01:40:00Z",
    });
    const a279 = parseChinaMsaArticleHtml(ARTICLE_HN279)!;
    expect(parseChinaMsaWindow(a279.body, a279.publishedAt)).toEqual({
      fromIso: "2026-12-24T14:00:00Z",
      toIso: "2026-12-24T15:00:00Z",
    });
    // 못 읽으면 null — 지어내지 않는다
    expect(parseChinaMsaWindow("NO TIME STATED HERE", "2026-12-20T12:00:00Z")).toEqual({
      fromIso: null,
      toIso: null,
    });
  });

  it("종료 시각이 지난 공고는 스냅샷에서 뺀다", () => {
    const a279 = parseChinaMsaArticleHtml(ARTICLE_HN279)!;
    expect(isChinaMsaWarningExpired(a279.body, a279.publishedAt, Date.parse("2026-12-25T08:40:00Z"))).toBe(true);
    expect(isChinaMsaWarningExpired(a279.body, a279.publishedAt, Date.parse("2026-12-24T14:30:00Z"))).toBe(false);
    expect(chinaMsaArticleToFeature(a279, { now: Date.parse("2026-12-25T08:40:00Z") })).toBeNull();
  });

  it("buildLaunchHazardPrecursors 가 중국 MSA 피처를 중국 해사국 라벨로 집어 올린다", () => {
    const a274 = parseChinaMsaArticleHtml(ARTICLE_HN274)!;
    const feature = chinaMsaArticleToFeature(a274, { now: Date.parse("2026-12-21T00:00:00Z") })!;
    const p = feature.properties;
    const precursors = buildLaunchHazardPrecursors({
      navareas: [
        {
          id: p.id,
          region: p.region,
          areaHint: p.areaHint,
          description: p.description,
          date: p.date,
          lat: 19.6,
          lng: 110.93,
          source: p.source,
          geometry: feature.geometry,
          geometryType: feature.geometry.type,
          radiusNm: p.radiusNm ?? null,
        },
      ],
    });
    expect(precursors).toHaveLength(1);
    expect(precursors[0]).toMatchObject({
      id: "CN-26-HN274",
      source: "navarea",
      sourceKey: "msa",
      sourceUrl: "https://www.msa.gov.cn/",
      radiusNm: 5.4,
    });
    // "NAVAREA XI"가 아니라 발행 기관을 적는다
    expect(precursors[0]!.labelKo).toContain("중국 해사국");
    expect(precursors[0]!.labelEn).toContain("China MSA");
  });

  it("목록 → 본문 수집은 제목에 걸리는 영문 공고만 받는다", async () => {
    const fetched: string[] = [];
    const fetchMock = async (url: string | URL | Request) => {
      const u = String(url);
      fetched.push(u);
      if (u.includes("index.jhtml")) return new Response(LIST_HTML, { status: 200 });
      if (u.includes("680477b1e08bf027")) return new Response(ARTICLE_HN274, { status: 200 });
      if (u.includes("d39b632dee23d599")) return new Response(ARTICLE_HN279, { status: 200 });
      return new Response("not found", { status: 404 });
    };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchMock as typeof fetch;
    try {
      const res = await fetchChinaMsaLaunchHazards({
        pages: 1,
        gapMs: 0,
        tries: 1,
        now: Date.parse("2026-12-21T00:00:00Z"),
      });
      expect(res.listPages).toBe(1);
      // HN274 만 살아 있다(HN279 는 12-24 창이라 12-21 에선 아직 안 지남 → 살아 있음)
      expect(res.activeIds.sort()).toEqual(["CN-26-HN274", "CN-26-HN279"]);
      expect(res.fetchedArticles).toBe(2);
      // 중문 공고·사격훈련 공고는 안 받는다
      expect(fetched.some((u) => u.includes("7c75daa671a04b26a1dfadf401603b28"))).toBe(false);
      expect(fetched.some((u) => u.includes("800c1550b55311ad"))).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("목록이 통째로 막히면 실패한다(기존 스냅샷을 지우지 않게)", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response("nope", { status: 503 })) as typeof fetch;
    try {
      await expect(
        fetchChinaMsaLaunchHazards({ pages: 1, gapMs: 0, tries: 1 }),
      ).rejects.toThrow(/China MSA/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("2페이지 주소는 index_2.jhtml 형식이다", () => {
    expect(chinaMsaListPageUrl(1)).toBe(CHINA_MSA_LIST_URL);
    expect(chinaMsaListPageUrl(2)).toBe(
      "https://www.msa.gov.cn/d3340711057b494b8fa09eedc4c5ead9/index_2.jhtml",
    );
  });
});
