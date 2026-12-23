import { describe, expect, it } from "vitest";
import { extractCarrierPatchesFromText } from "@/lib/usCarriers/fromUsniNews";

describe("USNI 문장 단위 위치 판독", () => {
  it("모항이 현재 위치를 덮어쓰지 않는다", () => {
    const text = [
      "In the Arabian Sea",
      "Sailors maintain tension on a phone-and-distance line on the flight deck of Nimitz-class aircraft carrier USS George Washington (CVN-73) during a fueling-at-sea evolution, Nov. 11, 2026.",
      "US Navy photo Aircraft carrier USS George Washington (CVN-73), along with embarked Carrier Air Wing (CVW) 5 and USS Shoup (DDG-86), are operating in the Arabian Sea in support of U.S. operations in the Middle East.",
      "Carrier Strike Group 5",
      "Carrier USS George Washington (CVN-73), homeported in Yokosuka, Japan.",
    ].join("\n");

    const patch = extractCarrierPatchesFromText(text).find((p) => p.id === "cvn-73");
    expect(patch).toBeTruthy();
    expect(patch!.location).toMatch(/arabian/i);
    expect(patch!.status).toBe("deployed");
  });

  it("사진 설명의 해역보다 'returned to' 문장을 따른다", () => {
    const text = [
      "In the Western Atlantic",
      "Sailors clean sprinkler heads on the flight deck of Nimitz-class aircraft carrier USS Nimitz (CVN-68) in the Atlantic Ocean, Nov. 8, 2026.",
      "US Navy photo Aircraft carrier USS Nimitz (CVN-68) returned last Monday to Norfolk, Va., according to ship spotters.",
    ].join("\n");

    const patch = extractCarrierPatchesFromText(text).find((p) => p.id === "cvn-68");
    expect(patch?.location).toMatch(/norfolk/i);
    expect(patch?.status).toBe("home");
  });

  it("함명에 붙은 약어 마침표를 문장 끝으로 오해하지 않는다", () => {
    const text = [
      "The George H.W. Bush Carrier Strike Group is operating in the Arabian Sea in support of U.S. operations in the Middle East.",
      "Carrier USS George H. W. Bush (CVN-77), homeported at Naval Station Norfolk, Va.",
    ].join("\n");

    const patch = extractCarrierPatchesFromText(text).find((p) => p.id === "cvn-77");
    expect(patch?.location).toMatch(/arabian/i);
    expect(patch?.status).toBe("deployed");
  });
});
