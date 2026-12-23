import { describe, expect, it } from "vitest";
import { parseListPage } from "@/lib/officialDocs/listPages";

describe("주요국 국방부·대변인 목록 페이지 읽기", () => {
  it("나토 뉴스 공식 검색 JSON의 pages 배열을 읽는다", () => {
    const body = JSON.stringify({
      pages: [
        {
          title: "NATO and EU discuss Russia's hostile actions",
          link: "/en/news-and-events/articles/news/2026/12/15/nato-and-eu-discuss-russias-hostile-actions?selectedLocale=null",
          pageDate: "15 December 2026",
          description: "Allies met to discuss hybrid threats.",
        },
      ],
    });
    const rows = parseListPage(body, "https://www.nato.int/content/nato/en/news-and-events/articles/news/jcr:content/root/container/general_search.search.json?searchType=wcm", "nato");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      issuerId: "nato",
      title: "NATO and EU discuss Russia's hostile actions",
      url: "https://www.nato.int/en/news-and-events/articles/news/2026/12/15/nato-and-eu-discuss-russias-hostile-actions",
      publishedAt: "2026-12-15",
    });
  });

  it("중국 국방부 '권위발표' 목록과 중국 외교부 '지도자 활동' 목록을 읽는다", () => {
    const modHtml = `<ul class="rich-news-list">
      <li><a href="http://www.mod.gov.cn/gfbw/qwfb/yw_214049/16507144.html" target="_blank">我国成功发射卫星互联网低轨32组卫星</a>
        <div class="float_right"><span class="time">2026-12-21 10:26</span></div></li>
    </ul>`;
    const mod = parseListPage(modHtml, "http://www.mod.gov.cn/gfbw/qwfb/index.html", "cn");
    expect(mod).toHaveLength(1);
    expect(mod[0]).toMatchObject({
      title: "我国成功发射卫星互联网低轨32组卫星",
      url: "http://www.mod.gov.cn/gfbw/qwfb/yw_214049/16507144.html",
      publishedAt: "2026-12-21",
    });

    const mfaHtml = `<div><a href="./202612/t20261220_12083152.shtml">王毅会见吉尔吉斯斯坦外长库鲁巴耶夫（2026-12-20）</a></div>`;
    const mfa = parseListPage(mfaHtml, "https://www.mfa.gov.cn/web/wjdt_674879/gjldrhd_674881/", "cn");
    expect(mfa).toHaveLength(1);
    expect(mfa[0]).toMatchObject({
      title: "王毅会见吉尔吉斯斯坦外长库鲁巴耶夫",
      url: "https://www.mfa.gov.cn/web/wjdt_674879/gjldrhd_674881/202612/t20261220_12083152.shtml",
      publishedAt: "2026-12-20",
    });
  });

  it("라트비아·루마니아·네덜란드 국방부 뉴스 목록을 읽는다", () => {
    const lvHtml = `<article class="node node--type-news node--view-mode-search">
      <h2><a href="/lv/zinas/apstiprina-eiropas-aizsardzibas-fondu" rel="bookmark">Apstiprina Eiropas Aizsardzības fonda darba programmu</a></h2>
      <div class="node__content"><div class="date">18.12.2026</div></div></article>`;
    const lv = parseListPage(lvHtml, "https://www.mod.gov.lv/lv/zinas", "lv");
    expect(lv[0]).toMatchObject({
      title: "Apstiprina Eiropas Aizsardzības fonda darba programmu",
      url: "https://www.mod.gov.lv/lv/zinas/apstiprina-eiropas-aizsardzibas-fondu",
      publishedAt: "2026-12-18",
    });

    const roHtml = `<div class="recent-single-post"><p>
      <a href="https://www.mapn.ro/cpresa/19530_intalnire"> Întâlnire româno-neerlandeză, la Baza 90 Transport Aerian , din 19.12.2026</a>
    </p></div>`;
    const ro = parseListPage(roHtml, "https://www.mapn.ro/cpresa/", "ro");
    expect(ro[0]).toMatchObject({
      title: "Întâlnire româno-neerlandeză, la Baza 90 Transport Aerian",
      url: "https://www.mapn.ro/cpresa/19530_intalnire",
      publishedAt: "2026-12-19",
    });

    const nlHtml = `<li><a href="/nieuws/20261219-laatste-veteraan-slag-in-javazee-overleden" class="group/item">
      <div><time datetime="2026-12-19T20:32:37.000Z">19-12-2026</time></div>
      <h2><span class="line-clamp-2">Laatste veteraan Slag in Javazee overleden</span></h2></a></li>`;
    const nl = parseListPage(nlHtml, "https://www.defensie.nl/nieuws", "nl");
    expect(nl[0]).toMatchObject({
      title: "Laatste veteraan Slag in Javazee overleden",
      url: "https://www.defensie.nl/nieuws/20261219-laatste-veteraan-slag-in-javazee-overleden",
      publishedAt: "2026-12-19",
    });
  });
});
