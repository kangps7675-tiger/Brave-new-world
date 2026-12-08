import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchJhodXiSnapshot,
  jhodMessagesToText,
  jstStampToIso,
  parseInForceNumbers,
  parseJhodMessageHtml,
  parseJhodWarningsXml,
  type JhodXiExisting,
} from "./jhodXi";
import { parseNavareaText } from "./parseNavareaText";

// 2026-12-08 실응답을 본떠 만든 표본 (발표시각은 JST, 본문은 영어)
const LIST_XML = `<opt>
  <Member>
    <categoly>海底施設</categoly>
    <number>0539</number>
    <tana>260539</tana>
    <title>北太平洋西部、海底線敷設作業</title>
    <visual>1</visual>
  </Member>
  <Member>
    <categoly>そ の 他</categoly>
    <number>0538</number>
    <tana>260538</tana>
    <title>有効一覧（１２／５）</title>
    <visual>0</visual>
  </Member>
  <Member>
    <categoly>そ の 他</categoly>
    <number>0536</number>
    <tana>260536</tana>
    <title>シンガポール海峡、沈没船</title>
    <visual>0</visual>
  </Member>
</opt>`;

const FW = "\u3000".repeat(3); // 실제 응답의 전각 공백

function dispHtml(num: string, jst: string, lines: string[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "x">
<html lang="ja"><head><title></title></head>
<body TEXT="#000000">
<H1>NAVAREA XI</H1>
<STRONG>NO.26-${num}${FW}発表日時：${jst}
</STRONG><br>
${lines.map((l) => `<br>${l}\n`).join("")}<br>
</body>
</html>`;
}

const BULLETIN = dispHtml("0538", "2026年12月05日 21時", [
  "NAVAREA XI WARNING MESSAGES IN FORCE",
  "051200Z DEC. ONLY THOSE MESSAGES ISSUED",
  "DURING LAST SIX WEEKS ARE LISTED HEREIN.",
  "0509 0522",
  "0536/26.",
  "CANCEL 0531/26.",
]);

const NEW_MSG = dispHtml("0539", "2026年12月08日 09時", [
  "NORTH PACIFIC, WESTERN PART.",
  "SUBMARINE CABLE LAYING WORKS BY C/S",
  "RENE DESCARTES. UNTIL FURTHER NOTICE.",
  "IN VICINITY OF LINE JOINING",
  "24-51.3N 180-00.0E 26-37.0N 176-27.4E",
  "29-06.1N 167-26.8E 31-05.6N 165-32.9E",
  "35-04.9N 156-51.8E.",
]);

function textRes(body: string) {
  return new Response(body, { headers: { "content-type": "text/html; charset=UTF-8" } });
}

afterEach(() => vi.unstubAllGlobals());

describe("JHOD NAVAREA XI", () => {
  it("목록 XML을 최신 번호 순으로 읽는다", () => {
    const list = parseJhodWarningsXml(LIST_XML);
    expect(list.map((x) => x.num)).toEqual(["0539", "0538", "0536"]);
    expect(list[0]).toMatchObject({ tana: "260539", yy: "26" });
    expect(list[1]!.title).toContain("有効一覧");
  });

  it("발표시각 JST를 UTC로 바꾼다", () => {
    expect(jstStampToIso("発表日時：2026年12月08日 09時")).toBe("2026-12-08T00:00:00Z");
    // 04시 JST는 전날 19:00Z
    expect(jstStampToIso("2026年12月01日 04時")).toBe("2026-11-30T19:00:00Z");
    expect(jstStampToIso("날짜 없음")).toBeUndefined();
  });

  it("경보 본문 HTML에서 헤더 시각과 본문만 꺼낸다", () => {
    const msg = parseJhodMessageHtml(NEW_MSG, { yy: "26", num: "0539" });
    expect(msg).toMatchObject({ yy: "26", num: "0539", dateIso: "2026-12-08T00:00:00Z" });
    expect(msg?.body.split("\n")[0]).toBe("NORTH PACIFIC, WESTERN PART.");
    expect(msg?.body).toContain("35-04.9N 156-51.8E.");
    // 다른 번호를 기대하면 받지 않는다
    expect(parseJhodMessageHtml(NEW_MSG, { yy: "26", num: "0538" })).toBeNull();
    expect(parseJhodMessageHtml("<html><body>빈 페이지</body></html>")).toBeNull();
  });

  it("유효목록 본문에서 번호를 꺼낸다", () => {
    expect(parseInForceNumbers("LISTED HEREIN. 0509 0522\n0536/26. CANCEL 0531/26.")).toEqual({
      numbers: ["0509", "0522", "0536"],
      yy: "26",
    });
    expect(parseInForceNumbers("번호 없음")).toEqual({ numbers: [], yy: null });
  });

  it("파커가 읽는 형식으로 조립되면 지오메트리까지 나온다", () => {
    const text = jhodMessagesToText([
      { id: "XI-26-0539", yy: "26", num: "0539", dateIso: "2026-12-08T00:00:00Z", body: "IN VICINITY OF LINE JOINING\n24-51.3N 180-00.0E 26-37.0N 176-27.4E\n29-06.1N 167-26.8E." },
    ]);
    expect(text.startsWith("NO.26-0539 Date:2026/12/08 00 UTC")).toBe(true);
    const fc = parseNavareaText(text, { source: "jhod", jhodRegion: "XI" });
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]!.geometry.type).toBe("LineString");
    expect(fc.features[0]!.properties).toMatchObject({ id: "XI-26-0539", region: "XI", source: "jhod" });
  });

  it("목록 → 유효목록 → 새 경보만 받아 유효 집합을 만든다", async () => {
    const requested: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        requested.push(url);
        if (url.includes("disp_warnings.cgi")) {
          if (url.includes("TANA=260538")) return textRes(BULLETIN);
          if (url.includes("TANA=260539")) return textRes(NEW_MSG);
          // 0509·0522·0536은 D1에 이미 있어 요청하면 안 된다
          return textRes("<html></html>");
        }
        return textRes(LIST_XML);
      }),
    );

    const existing = new Map<string, JhodXiExisting>([
      ["XI-26-0509", { description: "NORTH PACIFIC. 24-45.8N 141-20.1E.", dateIso: "2026-11-13T12:00:00Z" }],
      ["XI-26-0522", { description: "EAST CHINA SEA. AREA BOUNDED BY 30-00.0N 125-00.0E 31-00.0N 126-00.0E 30-00.0N 126-00.0E.", dateIso: "2026-11-20T03:00:00Z" }],
      ["XI-26-0536", { description: "SINGAPORE STRAIT. WRECK IN 01-15.0N 103-50.0E.", dateIso: "2026-12-01T00:00:00Z" }],
    ]);

    const snap = await fetchJhodXiSnapshot(existing, { tries: 1, gapMs: 0, now: Date.parse("2026-12-08T04:00:00Z") });
    expect(snap.errors).toEqual([]);
    expect(snap.missingBulletin).toBe(false);
    expect(snap.bulletinDate).toBe("2026-12-05T12:00:00Z");
    expect(snap.activeIds.sort()).toEqual(["XI-26-0509", "XI-26-0522", "XI-26-0536", "XI-26-0539"]);
    // 새로 받은 본문은 0539 하나뿐
    expect(snap.fetched).toBe(1);
    expect(snap.newFeatures.map((f) => f.properties.id)).toEqual(["XI-26-0539"]);
    expect(requested.some((u) => u.includes("TANA=260509"))).toBe(false);
  });

  it("목록이 통째로 막히면 실패한다(기존 스냅샷을 지우지 않게)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 503 })));
    await expect(
      fetchJhodXiSnapshot(new Map(), { tries: 1, gapMs: 0, now: Date.parse("2026-12-08T04:00:00Z") }),
    ).rejects.toThrow(/JHOD/);
  });
});
