import { describe, it, expect } from "vitest";
import { isAllowedDefensePhotoSource, isDefensePhotoBlocked } from "@/lib/officialDocs/defensePhotoPolicy";

describe("국방부 사진 사용 조건(필성 2026-12-27 「적용」)", () => {
  it.each([
    "https://www.centcom.mil/MEDIA/PRESS-RELEASES/123/",
    "https://www.defense.gov/News/Releases/Release/Article/1/",
    "https://www.dvidshub.net/news/1",
    "https://www.mod.go.jp/j/press/news/2026/12/26a.html",
    "https://www.mnd.gov.tw/news/1",
    "https://www.mnd.go.kr/user/newsInUserRecord.action?id=1",
    "https://www.jcs.mil.kr/bbs/jcs2/1/artclView.do",
    "https://www.regjeringen.no/en/aktuelt/x/id1/",
    "https://function.mil.ru/news_page/country/more.htm?id=1",
  ])("허용 6곳은 사진을 띄운다: %s", (u) => {
    expect(isDefensePhotoBlocked(u)).toBe(false);
    expect(isAllowedDefensePhotoSource(u)).toBe(true);
  });

  it.each([
    "https://www.bmvg.de/de/aktuelles/x",
    "https://www.bundeswehr.de/de/x",
    "https://www.defensie.nl/actueel/nieuws/2026/12/26/x",
    "https://www.defence.gov.au/news-events/releases/x",
    "https://www.nato.int/cps/en/natohq/news_1.htm",
    "https://www.idf.il/en/x",
    "https://www.mod.gov.ua/news/x",
    "https://armyinform.com.ua/2026/12/26/x/",
    "https://www.mod.gov.cn/gfbw/qwfb/1.html",
    "http://www.81.cn/yw_208727/1.html",
    "https://www.defensa.gob.es/x",
    "https://www.gov.pl/web/obrona-narodowa/x",
    "https://www.gov.uk/government/news/x-ministry-of-defence",
    "https://mil.ee/en/news/x",
    "https://www.mapn.ro/cpresa/1.html",
    "https://t.me/s/mod_russia/12345",
    "https://tvzvezda.ru/news/x",
  ])("나머지 나라 국방부·군 사진은 뺀다: %s", (u) => expect(isDefensePhotoBlocked(u)).toBe(true));

  it("사진 파일이 빼는 발행처 서버에 있으면 뺀다", () => {
    expect(isDefensePhotoBlocked("https://example.org/a", "https://www.bundeswehr.de/resource/x.jpg")).toBe(true);
  });
  it("국방부가 아닌 곳(다른 부처·통신사)은 이 규칙 밖", () => {
    expect(isDefensePhotoBlocked("https://www.gov.pl/web/dyplomacja/x")).toBe(false);
    expect(isDefensePhotoBlocked("https://tass.com/politics/1")).toBe(false);
    expect(isDefensePhotoBlocked("https://t.me/s/some_channel/1")).toBe(false);
  });
});
