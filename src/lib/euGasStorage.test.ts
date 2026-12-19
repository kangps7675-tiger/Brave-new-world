import { afterEach, describe, expect, it, vi } from "vitest";
import {
  agsiApiUrl,
  AGSI_KEYED_UA,
  AGSI_PUBLIC_UA,
  emptyEuGasStoragePayload,
  isAgsiAccessDenied,
  loadEuGasStorage,
  parseAgsiRows,
  summarizeAgsiRows,
} from "@/lib/euGasStorage";

/**
 * EU 가스 저장고(GIE AGSI+) 파서·하루 변화 계산·키 없음/실패 처리.
 * 픽스처 수치는 2026-12-19에 agsi.gie.eu 공개 엔드포인트에서 받은 값이다(가스데이 2026-12-17).
 */

function euRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: "EU",
    code: "eu",
    updatedAt: "2026-12-18 17:50:58",
    gasDayStart: "2026-12-17",
    gasInStorage: "635.8937",
    injection: "572.08",
    withdrawal: "4891.3",
    netWithdrawal: "4319.2",
    workingGasVolume: "1132.3616",
    status: "E",
    trend: "-0.33",
    full: "56.16",
    ...over,
  };
}

const EU_BODY = {
  last_page: 1,
  total: 2,
  dataset: "EU",
  gas_day: "2026-12-17",
  data: [
    euRow(),
    euRow({
      gasDayStart: "2026-12-16",
      gasInStorage: "639.678",
      injection: "841.35",
      withdrawal: "4394.7",
      netWithdrawal: "3553.3",
      full: "56.49",
    }),
  ],
};

const DE_BODY = {
  dataset: '<a href="/data-overview/eu">EU</a> > DE',
  data: [
    {
      name: "Germany",
      code: "DE",
      updatedAt: "2026-12-18 18:00:00",
      gasDayStart: "2026-12-17",
      gasInStorage: "110.3681",
      injection: "96.82",
      withdrawal: "572.2",
      netWithdrawal: "475.4",
      workingGasVolume: "247.3563",
      status: "E",
      full: "44.62",
    },
    {
      name: "Germany",
      code: "DE",
      gasDayStart: "2026-12-16",
      gasInStorage: "110.8442",
      netWithdrawal: "114.1",
      full: "44.81",
      status: "C",
    },
  ],
};

const IT_BODY = {
  data: [
    {
      name: "Italy",
      gasDayStart: "2026-12-17",
      gasInStorage: "149.5211",
      injection: "0.27",
      withdrawal: "1063.4",
      netWithdrawal: "1063.2",
      workingGasVolume: "203.4249",
      status: "C",
      full: "73.5",
    },
    { name: "Italy", gasDayStart: "2026-12-16", full: "74.03", status: "C", netWithdrawal: "1063.8" },
  ],
};

const FR_BODY = {
  data: [
    {
      name: "France",
      gasDayStart: "2026-12-17",
      gasInStorage: "65.553",
      injection: "270.39",
      withdrawal: "1315.6",
      netWithdrawal: "1045.2",
      status: "C",
      full: "52.92",
    },
    { name: "France", gasDayStart: "2026-12-16", full: "53.33", status: "C", netWithdrawal: "1040.4" },
  ],
};

const NL_BODY = {
  data: [
    {
      name: "Netherlands",
      gasDayStart: "2026-12-17",
      gasInStorage: "69.0357",
      injection: "64.45",
      withdrawal: "611.3",
      netWithdrawal: "546.8",
      workingGasVolume: "144.0428",
      status: "E",
      full: "47.93",
    },
    { name: "Netherlands", gasDayStart: "2026-12-16", full: "48.3", status: "E", netWithdrawal: "303.5" },
  ],
};

const ACCESS_DENIED = {
  last_page: 0,
  total: 0,
  dataset: "storage ERROR",
  error: "access denied",
  message: "Invalid or missing API key",
  data: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function bodyFor(url: string): unknown {
  if (url === agsiApiUrl({ type: "eu" })) return EU_BODY;
  if (url === agsiApiUrl({ country: "DE" })) return DE_BODY;
  if (url === agsiApiUrl({ country: "IT" })) return IT_BODY;
  if (url === agsiApiUrl({ country: "FR" })) return FR_BODY;
  if (url === agsiApiUrl({ country: "NL" })) return NL_BODY;
  return null;
}

function stubFetch(override?: (url: string, init?: RequestInit) => Response | null) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const custom = override?.(url, init);
    if (custom) return custom;
    const body = bodyFor(url);
    if (body == null) return new Response("not found", { status: 404 });
    return jsonResponse(body);
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("AGSI+ 주소와 접근 거부 판별", () => {
  it("EU 전체와 나라별 엔드포인트를 약속한 꼴로 만든다", () => {
    expect(agsiApiUrl({ type: "eu" })).toBe("https://agsi.gie.eu/api?type=eu&size=2");
    expect(agsiApiUrl({ country: "DE" })).toBe("https://agsi.gie.eu/api?country=DE&size=2");
  });

  it("키 없음·잘못된 키 응답을 알아본다", () => {
    expect(isAgsiAccessDenied(ACCESS_DENIED)).toBe(true);
    expect(isAgsiAccessDenied({ error: "access denied" })).toBe(true);
    expect(isAgsiAccessDenied({ message: "Invalid or missing API key" })).toBe(true);
    expect(isAgsiAccessDenied(EU_BODY)).toBe(false);
    expect(isAgsiAccessDenied(null)).toBe(false);
  });
});

describe("AGSI+ 응답 파싱", () => {
  it("가스데이 내림차순으로 행을 읽고 수치 문자열을 숫자로 바꾼다", () => {
    const rows = parseAgsiRows(EU_BODY);
    expect(rows.map((r) => r.gasDay)).toEqual(["2026-12-17", "2026-12-16"]);
    expect(rows[0]).toMatchObject({
      fillPct: 56.16,
      gasInStorageTwh: 635.8937,
      workingGasVolumeTwh: 1132.3616,
      injectionGwhD: 572.08,
      withdrawalGwhD: 4891.3,
      netWithdrawalGwhD: 4319.2,
      status: "E",
      updatedAt: "2026-12-18 17:50:58",
    });
  });

  it("최신 가스데이와 직전 가스데이의 충전율 차이를 %p로 낸다", () => {
    const snap = summarizeAgsiRows(parseAgsiRows(EU_BODY));
    expect(snap.ok).toBe(true);
    expect(snap.gasDay).toBe("2026-12-17");
    expect(snap.fillPct).toBe(56.16);
    expect(snap.fillChangePctPt).toBe(-0.33);
    expect(snap.previousGasDay).toBe("2026-12-16");
    expect(snap.previousFillPct).toBe(56.49);
    expect(snap.netWithdrawalGwhD).toBe(4319.2);
  });

  it("행이 하루뿐이면 변화는 null, 행이 없으면 ok:false로 둔다", () => {
    const one = summarizeAgsiRows(parseAgsiRows({ data: [euRow()] }));
    expect(one.ok).toBe(true);
    expect(one.fillChangePctPt).toBeNull();
    expect(one.previousGasDay).toBeNull();

    const none = summarizeAgsiRows(parseAgsiRows({ data: [] }));
    expect(none.ok).toBe(false);
    expect(none.fillPct).toBeNull();
    expect(none.error).toBe("no data");
  });

  it("빈 응답 본보기는 값을 지어내지 않고 전부 null이다", () => {
    const empty = emptyEuGasStoragePayload("boom");
    expect(empty.ok).toBe(false);
    expect(empty.available).toBe(false);
    expect(empty.eu.fillPct).toBeNull();
    expect(empty.countries.every((c) => !c.ok && c.fillPct == null)).toBe(true);
    expect(empty.error).toBe("boom");
  });
});

describe("loadEuGasStorage", () => {
  it("키가 없으면 공개 브라우저 User-Agent로 다섯 곳을 읽고 나라별 값을 싣는다", async () => {
    const fetchMock = stubFetch();
    const payload = await loadEuGasStorage({ fetchImpl: fetchMock as unknown as typeof fetch, apiKey: null });

    expect(payload.ok).toBe(true);
    expect(payload.available).toBe(true);
    expect(payload.needsKey).toBeUndefined();
    expect(payload.eu.fillPct).toBe(56.16);
    expect(payload.eu.fillChangePctPt).toBe(-0.33);
    expect(payload.gasDay).toBe("2026-12-17");
    expect(payload.countries.map((c) => c.code)).toEqual(["DE", "IT", "FR", "NL"]);
    expect(payload.countries.map((c) => c.fillPct)).toEqual([44.62, 73.5, 52.92, 47.93]);
    expect(payload.countries[0]).toMatchObject({ nameKo: "독일", nameEn: "Germany", fillChangePctPt: -0.19 });
    expect(fetchMock).toHaveBeenCalledTimes(5);

    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe(AGSI_PUBLIC_UA);
    expect(headers["x-key"]).toBeUndefined();
  });

  it("GIE_API_KEY가 있으면 x-key 헤더로 읽는다", async () => {
    vi.stubEnv("GIE_API_KEY", "test-gie-key");
    const fetchMock = stubFetch();
    const payload = await loadEuGasStorage({ fetchImpl: fetchMock as unknown as typeof fetch });
    expect(payload.ok).toBe(true);
    const headers = (fetchMock.mock.calls[0]![1] as RequestInit).headers as Record<string, string>;
    expect(headers["x-key"]).toBe("test-gie-key");
    expect(headers["User-Agent"]).toBe(AGSI_KEYED_UA);
    expect(payload.notes.some((n) => n.includes("GIE_API_KEY is set"))).toBe(true);
  });

  it("키 없이 거절당하면 available:false, needsKey:GIE_API_KEY로 답한다", async () => {
    const fetchMock = stubFetch(() => jsonResponse(ACCESS_DENIED));
    const payload = await loadEuGasStorage({ fetchImpl: fetchMock as unknown as typeof fetch, apiKey: null });
    expect(payload.ok).toBe(false);
    expect(payload.available).toBe(false);
    expect(payload.needsKey).toBe("GIE_API_KEY");
    expect(payload.eu.ok).toBe(false);
    expect(payload.eu.fillPct).toBeNull();
    expect(payload.eu.error).toBe("access_denied");
    expect(payload.countries.every((c) => !c.ok)).toBe(true);
  });

  it("한 나라가 실패해도 EU와 나머지 나라는 그대로 싣는다", async () => {
    const fetchMock = stubFetch((url) => {
      if (url === agsiApiUrl({ country: "DE" })) return new Response("upstream", { status: 502 });
      return null;
    });
    const payload = await loadEuGasStorage({ fetchImpl: fetchMock as unknown as typeof fetch, apiKey: null });
    expect(payload.ok).toBe(true);
    expect(payload.available).toBe(true);
    expect(payload.eu.ok).toBe(true);
    const de = payload.countries.find((c) => c.code === "DE")!;
    expect(de.ok).toBe(false);
    expect(de.fillPct).toBeNull();
    expect(de.error).toBe("upstream_http_502");
    const it = payload.countries.find((c) => c.code === "IT")!;
    expect(it.ok).toBe(true);
    expect(it.fillPct).toBe(73.5);
  });

  it("상류가 깨진 JSON을 줘도 예외를 던지지 않고 그 계열만 비운다", async () => {
    const fetchMock = stubFetch((url) => {
      if (url === agsiApiUrl({ type: "eu" })) return new Response("not json", { status: 200 });
      return null;
    });
    const payload = await loadEuGasStorage({ fetchImpl: fetchMock as unknown as typeof fetch, apiKey: null });
    expect(payload.eu.ok).toBe(false);
    // 나머지 나라는 살아 있어 전체 ok는 true다
    expect(payload.ok).toBe(true);
  });
});
