import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifySecurity,
  dtgToIso,
  fetchModu,
  fetchMsi,
  fetchNavWarn,
  fetchNavWarnMemos,
  fetchPorts,
  looksLikePortalHtml,
  memoAsOfIso,
  parseDailyMemo,
} from "./msiNga";
import { ngaWarningsToNavareaCollection } from "./ngaMsi";

// MODU·WPI는 실응답의 특징을 반영(철거 설비 혼재, WPI 위경도 문자열).
// Daily Memo는 실제 파일 형식(DTG 줄 → 시리즈 번호 줄 → 해역명 → 번호 항목)을 본떠 만든 표본.
function jsonRes(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}
function textRes(body: string) {
  return new Response(body, { headers: { "content-type": "text/plain" } });
}
function htmlRes(status = 200) {
  return new Response("<html>Request Rejected</html>", {
    status,
    headers: { "content-type": "text/html" },
  });
}

const ONCE = { tries: 1, gapMs: 0 } as const;

const MEMO = `HYDROPAC WARNINGS IN FORCE AS OF 170600Z OCT 26
161621Z OCT 26
HYDROPAC 3013/26(11).
GULF OF OMAN.
OMAN.
1. MERCHANT VESSEL ATTACKED BY UAV
   IN 25-30.0N 057-10.0E.
2. CANCEL THIS MSG 301621Z OCT 26.
161000Z OCT 26
HYDROPAC 3014/26(12).
ARABIAN SEA.
1. MISSILE FIRING OPERATIONS 26-00.0N 058-00.0E.
2. CANCEL THIS MSG 171000Z OCT 26.
`;

afterEach(() => vi.unstubAllGlobals());

describe("NGA Daily Memo", () => {
  it("DTG를 ISO로 바꾼다", () => {
    expect(dtgToIso("161621Z OCT 26")).toBe("2026-10-16T16:21:00Z");
  });

  it("경보를 나누고 ngaMsi가 읽는 형태(navArea·4자리 연도·cancelDate)로 채운다", () => {
    const { asOf, warnings } = parseDailyMemo(MEMO);
    expect(asOf).toBe("170600Z OCT");
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toMatchObject({
      warningId: "HYDROPAC 3013/26",
      navArea: "HYDROPAC",
      msgNumber: 3013,
      msgYear: 2026,
      region: ["GULF OF OMAN", "OMAN"],
      issueDate: "161621Z OCT 2026",
      issuedAt: "2026-10-16T16:21:00Z",
      cancelDate: "2026-10-30T16:21:00Z",
    });
  });

  it("NAVAREA 시리즈는 로마 숫자 코드로 맞춘다", () => {
    const { warnings } = parseDailyMemo(`HEAD
161621Z OCT 26
NAVAREA IV 100/26.
1. RIG 19-23.0N 092-03.1W.
`);
    expect(warnings[0]!.navArea).toBe("IV");
  });

  it("보안 사건 분류 — 공격은 hostile, 사격 훈련은 제외, 단어 경계 지킴", () => {
    expect(classifySecurity("MERCHANT VESSEL ATTACKED BY UAV")).toBe("hostile");
    expect(classifySecurity("MISSILE FIRING OPERATIONS")).toBeNull();
    // 실제 NGA 문구 — 호르무즈·오만만의 "보안 사건"은 피습으로 본다 (표류만 있는 사고와 구분)
    expect(
      classifySecurity("M/V PETRO DOLPHIN SUFFERED SECURITY INCIDENT, ADRIFT IN 24-30.36N 057-27.11E ON 12 OCT. EXERCISE EXTREME CAUTION."),
    ).toBe("hostile");
    expect(classifySecurity("M/V LIPSI SUFFERED A SECURITY INCIDENT, DISABLED AND ADRIFT IN 26-23.00N 056-26.30E.")).toBe("hostile");
    expect(classifySecurity("M/V BARIMA SANK IN 07-28.23N 058-23.40W.")).toBe("casualty");
    expect(classifySecurity("MAN OVERBOARD FROM M/V MSC SKY II IN 15-01.20N 062-24.40E. KEEP A SHARP LOOKOUT.")).toBeNull();
    expect(classifySecurity("HAZARDOUS OPERATIONS, ROCKET LAUNCHING 191951Z TO 192013Z OCT.")).toBeNull();
    expect(classifySecurity("KEEP STARBOARD SIDE. DETERMINE POSITION.")).toBeNull();
    expect(classifySecurity("NAVAL MINES REPORTED. EXERCISE EXTREME CAUTION.")).toBe("mine");
  });

  it("media 목록에서 파일을 찾아 받고 경보를 지오메트리로 바꾼다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(
        jsonRes([{ s3Key: "k/DailyMemPAC.txt", filenameBase: "DailyMemPAC", lastModified: "2026-10-17" }]),
      )
      .mockResolvedValueOnce(textRes(MEMO));
    vi.stubGlobal("fetch", f);
    const fc = await fetchNavWarn(["HYDROPAC"], { ...ONCE, now: Date.parse("2026-10-18T00:00:00Z") });
    expect(fc.meta).toMatchObject({ source: "navWarn", count: 2 });
    expect((fc.features as { properties: { warningId: string; security: string } }[]).find((x) => x.properties.warningId === "HYDROPAC 3013/26")?.properties.security).toBe(
      "hostile",
    );
    expect(fc.meta.files.HYDROPAC).toMatchObject({ warnings: 2 });
  });

  it("7일보다 오래된 파일은 받지 않고, 그 리전은 경보도 만들지 않는다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(
        jsonRes([{ s3Key: "k", filenameBase: "DailyMemPAC", lastModified: "2026-03-10T00:00:00Z" }]),
      );
    vi.stubGlobal("fetch", f);
    const { warnings, files } = await fetchNavWarnMemos(["HYDROPAC"], {
      ...ONCE,
      now: Date.parse("2026-10-18T00:00:00Z"),
    });
    expect(warnings).toEqual([]);
    expect(files.HYDROPAC).toMatchObject({ stale: true });
    expect(f).toHaveBeenCalledTimes(1); // 목록만 요청, 파일 본문은 받지 않음
  });

  it("크론 어댑터: 경보가 D1 스냅샷용 리전·날짜로 바뀌고 취소 시각이 지난 건 빠진다", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonRes([{ s3Key: "k", filenameBase: "DailyMemPAC", lastModified: "x" }]))
        .mockResolvedValueOnce(textRes(MEMO)),
    );
    const { warnings } = await fetchNavWarnMemos(["HYDROPAC"], ONCE);
    const fc = ngaWarningsToNavareaCollection(warnings, Date.parse("2026-10-18T00:00:00Z"));
    // 3014/26은 10-17 10:00에 취소 → 제외, 3013/26만 남는다
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]!.properties).toMatchObject({ region: "HYDROPAC", source: "nga" });
    expect((fc.features[0]!.properties as { date: string }).date).toBe("2026-10-16T16:21:00.000Z");
  });

  it("목록이 막히고 점검 파일도 막히면 목록을 다시 찌르지 않고 실패한다", async () => {
    const requestedUrls: string[] = [];
    const f = vi.fn(async (url: string) => {
      requestedUrls.push(url);
      return htmlRes(200);
    });
    vi.stubGlobal("fetch", f);
    await expect(fetchNavWarn(["HYDROPAC"], ONCE)).rejects.toThrow(/WAF rejected/);
    expect(f).toHaveBeenCalledTimes(2);
    expect(requestedUrls[1]).toContain("/apology_objects/DailyMemPAC.txt");
  });

  it("점검 페이지 원문은 유효 날짜가 최근일 때만 받는다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(htmlRes(503))
      .mockResolvedValueOnce(textRes(MEMO));
    vi.stubGlobal("fetch", f);
    const { warnings, files } = await fetchNavWarnMemos(["HYDROPAC"], {
      ...ONCE,
      now: Date.parse("2026-10-18T00:00:00Z"),
    });
    expect(memoAsOfIso(MEMO)).toBe("2026-10-17T06:00:00Z");
    expect(warnings).toHaveLength(2);
    expect(files.HYDROPAC?.via).toBe("apology");
    expect(files.HYDROPAC?.stale).toBeUndefined();
  });

  it("점검 페이지 원문의 유효 날짜가 오래되면 받지 않고 실패한다", async () => {
    const old = MEMO.replace("170600Z OCT 26", "170600Z MAR 26");
    const f = vi.fn().mockResolvedValueOnce(htmlRes(503)).mockResolvedValueOnce(textRes(old));
    vi.stubGlobal("fetch", f);
    await expect(
      fetchNavWarnMemos(["HYDROPAC"], { ...ONCE, now: Date.parse("2026-10-18T00:00:00Z") }),
    ).rejects.toThrow(/WAF rejected/);
  });
  it("목록은 살아 있는데 원문 다운로드가 막히면 그 시리즈만 점검 원문으로 받는다", async () => {
    // 2026-12-08 실제 상황: /api/media는 캐시된 목록을 주는데 /api/download가 점검 페이지를 준다
    const requested: string[] = [];
    const f = vi.fn(async (url: string) => {
      requested.push(url);
      if (url.includes("/api/media"))
        return jsonRes([{ s3Key: "k", filenameBase: "DailyMemPAC", lastModified: "2026-10-17T00:00:00Z" }]);
      if (url.includes("/api/download")) return htmlRes(503);
      if (url.includes("/apology_objects/DailyMemPAC.txt")) return textRes(MEMO);
      return htmlRes(503);
    });
    vi.stubGlobal("fetch", f);
    const { warnings, files, via } = await fetchNavWarnMemos(["HYDROPAC"], {
      ...ONCE,
      now: Date.parse("2026-10-18T00:00:00Z"),
    });
    expect(via).toBe("maintenance");
    expect(warnings).toHaveLength(2);
    expect(files.HYDROPAC).toMatchObject({ via: "apology", warnings: 2 });
    expect(requested.some((u) => u.includes("apology_objects"))).toBe(true);
  });

  it("점검 원문 한 파일이 막혀도 나머지 해역은 살린다", async () => {
    const f = vi.fn(async (url: string) => {
      if (url.includes("/api/media")) return htmlRes(503);
      if (url.includes("DailyMemPAC")) return htmlRes(503); // 이 파일만 막힘
      return textRes(MEMO.replace(/HYDROPAC/g, "HYDROLANT"));
    });
    vi.stubGlobal("fetch", f);
    const { warnings, files, via } = await fetchNavWarnMemos(["HYDROPAC", "HYDROLANT"], {
      ...ONCE,
      now: Date.parse("2026-10-18T00:00:00Z"),
    });
    expect(via).toBe("maintenance");
    expect(warnings.length).toBeGreaterThan(0);
    expect(files.HYDROLANT?.via).toBe("apology");
    expect(files.HYDROPAC?.error).toMatch(/NGA text fetch failed/);
  });

  it("점검 페이지 HTML을 원문으로 착각하지 않는다", () => {
    expect(looksLikePortalHtml("<!DOCTYPE html><html>…MSI IS CURRENTLY UNDER MAINTENANCE…</html>")).toBe(true);
    expect(looksLikePortalHtml('<a href="apology_objects/DailyMemIV.txt">NAVAREA IV</a>')).toBe(true);
    expect(looksLikePortalHtml("HYDROPAC WARNINGS IN FORCE AS OF 170600Z OCT 26")).toBe(false);
  });

});

describe("NGA MSI 수집기", () => {
  it("503 점검 페이지도 HTML이면 차단과 같이 취급", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => htmlRes(503)));
    await expect(fetchModu(false, ONCE)).rejects.toThrow(/WAF rejected/);
  });

  it("MODU: 기본은 철거된 설비를 빼고, 옵션으로 포함한다", async () => {
    const body = {
      modu: [
        { name: "RIG A", latitude: 26.5, longitude: 51.2, specialStatus: "Active" },
        { name: "RIG B", latitude: 26.6, longitude: 51.3, specialStatus: "Rig Removed" },
      ],
    };
    vi.stubGlobal("fetch", vi.fn(async () => jsonRes(body)));
    const kept = await fetchModu(false, ONCE);
    expect(kept.features.map((f) => f.id)).toEqual(["modu-RIG A"]);
    expect(kept.meta.skipped).toBe(1);
    const all = await fetchModu(true, ONCE);
    expect(all.features).toHaveLength(2);
  });

  it("WPI: latitude/longitude가 도분초 문자열이어도 ycoord/xcoord로 읽는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonRes({
          ports: [
            {
              portNumber: 7,
              portName: "BANDAR ABBAS",
              latitude: "27°06'00\"N",
              longitude: "056°18'00\"E",
              ycoord: 27.1,
              xcoord: 56.3,
            },
          ],
        }),
      ),
    );
    const fc = await fetchPorts(ONCE);
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]!.geometry.coordinates).toEqual([56.3, 27.1]);
  });

  it("한꺼번에 돌릴 때 하나가 실패해도 나머지는 진행한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("modu") ? jsonRes({ modu: [{ name: "RIG A", latitude: 1, longitude: 2 }] }) : htmlRes(200),
      ),
    );
    const { data, errors } = await fetchMsi(["navWarn", "modu"], ONCE);
    expect(errors.navWarn).toMatch(/WAF rejected/);
    expect(data.modu?.meta.count).toBe(1);
  });
});
