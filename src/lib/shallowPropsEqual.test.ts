import { describe, expect, it } from "vitest";
import { shallowPropsEqual } from "@/lib/shallowPropsEqual";

describe("shallowPropsEqual — 렌더 캐시 판정", () => {
  it("같은 값이면 참조가 달라도 같다고 본다", () => {
    const fn = () => {};
    const a = { mapStyleUrl: "style.json", ultraLite: false, onReady: fn };
    const b = { mapStyleUrl: "style.json", ultraLite: false, onReady: fn };
    expect(a).not.toBe(b);
    expect(shallowPropsEqual(a, b)).toBe(true);
  });

  it("값이 하나라도 다르면 거짓", () => {
    expect(shallowPropsEqual({ zoom: 2 }, { zoom: 3 })).toBe(false);
    // 매 렌더 새로 만든 함수·배열은 참조가 달라 걸린다 — 이게 원래 잡으려던 구멍이다
    expect(shallowPropsEqual({ onClick: () => {} }, { onClick: () => {} })).toBe(false);
    expect(shallowPropsEqual({ items: [1] }, { items: [1] })).toBe(false);
    expect(shallowPropsEqual({ items: [] }, { items: [] })).toBe(false);
  });

  it("키 개수가 다르면 거짓 — 없던 props가 생기면 다시 그려야 한다", () => {
    const a = { zoom: 2 } as Record<string, unknown>;
    const b: Record<string, unknown> = { zoom: 2, bearing: 0 };
    expect(shallowPropsEqual(a, b)).toBe(false);
  });

  it("키가 같고 값이 undefined끼리면 참", () => {
    expect(shallowPropsEqual({ a: undefined }, { a: undefined })).toBe(true);
  });

  it("NaN은 NaN과 같다고 본다(Object.is)", () => {
    expect(shallowPropsEqual({ lat: Number.NaN }, { lat: Number.NaN })).toBe(true);
  });

  it("같은 객체 참조면 바로 참", () => {
    const same = { a: 1 };
    expect(shallowPropsEqual(same, same)).toBe(true);
  });
});
