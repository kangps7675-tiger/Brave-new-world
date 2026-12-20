import { describe, expect, it } from "vitest";
import {
  databentoRootSymbol,
  parseDatabentoOhlcvBody,
  parseDatabentoOhlcvLine,
  parseDatabentoTsMs,
} from "./jsonRow";
import { yahooFromDatabentoSymbol } from "./fetchFuturesLive";

/**
 * Databento JSON 레코드는 ts_event를 hd 안에 둔다. 예전 코드는 맨 위에서 찾아 봉을 하나도 못 읽었다.
 * 아래 줄 모양은 Databento 문서(timeseries.get_range, encoding=json)의 예시를 따랐다.
 */
describe("Databento JSON 한 줄 읽기", () => {
  it("pretty_px·pretty_ts 꼴: hd.ts_event ISO 문자열과 소수 가격", () => {
    const row = parseDatabentoOhlcvLine(
      '{"hd":{"ts_event":"2026-12-18T00:00:00.000000000Z","rtype":35,"publisher_id":1,"instrument_id":42},"open":"79.100000000","high":"79.900000000","low":"77.500000000","close":"77.730000000","volume":"212345","symbol":"CLF7"}',
    );
    expect(row).toEqual({ symbol: "CLF7", close: 77.73, tsMs: Date.parse("2026-12-18T00:00:00Z") });
  });

  it("기본 꼴: hd.ts_event 나노초 문자열과 고정소수점 가격", () => {
    const row = parseDatabentoOhlcvLine(
      '{"hd":{"ts_event":"1797552000000000000","rtype":35,"publisher_id":1,"instrument_id":42},"close":"3400000000"}',
    );
    expect(row?.close).toBeCloseTo(3.4, 6);
    expect(row?.tsMs).toBe(1797552000000);
    expect(row?.symbol).toBeNull();
  });

  it("옛 꼴(맨 위 ts_event)도 읽고, 깨진 줄은 버린다", () => {
    const rows = parseDatabentoOhlcvBody(
      [
        '{"ts_event":"2026-12-18T00:00:00Z","close":2}',
        "not json",
        '{"hd":{},"close":"1"}',
        '{"hd":{"ts_event":"2026-12-17T00:00:00Z"},"close":"1"}',
      ].join("\n"),
    );
    expect(rows.map((r) => r.close)).toEqual([1, 2]);
  });

  it("시각 단위", () => {
    expect(parseDatabentoTsMs(1797552000000000000)).toBe(1797552000000);
    expect(parseDatabentoTsMs(1797552000000)).toBe(1797552000000);
    expect(parseDatabentoTsMs("")).toBeNull();
  });
});

describe("심볼 뿌리", () => {
  it("연속·실제 월물 모두 Yahoo 심볼로 잇는다", () => {
    expect(databentoRootSymbol("CL.c.0")).toBe("CL");
    expect(databentoRootSymbol("CLF7")).toBe("CL");
    expect(databentoRootSymbol("NGF27")).toBe("NG");
    expect(databentoRootSymbol("BZF7")).toBe("BZ");
    expect(databentoRootSymbol("HGH7")).toBe("HG");
    expect(yahooFromDatabentoSymbol("NGF7")).toBe("NG=F");
    expect(yahooFromDatabentoSymbol("ZWH7")).toBe("ZW=F");
    expect(yahooFromDatabentoSymbol("GC.c.0")).toBe("GC=F");
    expect(yahooFromDatabentoSymbol("ESH7")).toBeNull();
  });
});
