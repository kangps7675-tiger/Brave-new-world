import { describe, expect, it } from "vitest";
import {
  builtinResults,
  mergeGeocodeResults,
  nominatimHitToResult,
  sortGeocodeHits,
  type NominatimHit,
} from "./portSearch";

const hit = (over: Partial<NominatimHit>): NominatimHit => ({
  lat: "35.1",
  lon: "129.04",
  name: "Busan",
  display_name: "Busan, South Korea",
  class: "place",
  type: "city",
  importance: 0.8,
  address: { country: "South Korea" },
  ...over,
});

describe("port search", () => {
  it("내장 목록 결과를 그대로 돌려준다", () => {
    const rows = builtinResults("울산");
    expect(rows[0]?.id).toBe("ulsan");
    expect(rows[0]?.source).toBe("builtin");
    expect(rows[0]?.gateway).toBe("korea-east");
  });

  it("지오코딩 결과를 항구 모양으로 바꾸고 바다와 먼 곳은 항로 불가로 표시한다", () => {
    const coastal = nominatimHitToResult(hit({}), 0)!;
    expect(coastal.routeable).toBe(true);
    expect(coastal.gateway).toBeTruthy();
    expect(coastal.source).toBe("geocode");

    const inland = nominatimHitToResult(hit({ lat: "39.74", lon: "-104.99", name: "Denver" }), 1)!;
    expect(inland.routeable).toBe(false);

    expect(nominatimHitToResult(hit({ lat: "nope" }), 2)).toBeNull();
    expect(nominatimHitToResult(hit({ name: "" , display_name: "" }), 3)).toBeNull();
  });

  it("같은 곳(25해리 안)은 내장 항구를 남기고 지오코딩 결과를 뺀다", () => {
    const builtin = builtinResults("부산");
    const dup = nominatimHitToResult(hit({ lat: "35.11", lon: "129.05" }), 0)!;
    const far = nominatimHitToResult(hit({ lat: "10.0", lon: "106.0", name: "My Tho Port" }), 1)!;
    const merged = mergeGeocodeResults(builtin, [dup, far]);
    expect(merged.some((r) => r.id === dup.id)).toBe(false);
    expect(merged.some((r) => r.id === far.id)).toBe(true);
  });

  it("항구·부두 이름을 위로 올린다", () => {
    const plain = hit({ name: "Somewhere", display_name: "Somewhere" });
    const port = hit({ name: "Port of Duqm", display_name: "Port of Duqm, Oman" });
    expect(sortGeocodeHits([plain, port])[0]?.name).toBe("Port of Duqm");
  });

});
