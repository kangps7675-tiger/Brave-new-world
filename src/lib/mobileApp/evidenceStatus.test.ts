import { describe, expect, it } from "vitest";
import {
  evidenceStatusLabel,
  evidenceStatusLine,
  evidenceStatusOf,
  evidenceTally,
  verdictEvidenceHint,
} from "@/lib/mobileApp/evidenceStatus";

describe("근거 상태", () => {
  it("판정을 확인됨·일부·미확인으로 읽는다", () => {
    expect(evidenceStatusOf("confirmed")).toBe("confirmed");
    expect(evidenceStatusOf("likely")).toBe("partial");
    expect(evidenceStatusOf("nodata")).toBe("unconfirmed");
    expect(evidenceStatusLabel("partial", false)).toBe("일부");
    expect(evidenceStatusLabel("unconfirmed", true)).toBe("Unconfirmed");
  });

  it("카드 한 줄에 매체 수와 정부 문서 수를 그대로 적는다", () => {
    expect(evidenceStatusLine({ verdict: "confirmed", sourceCount: 3, docCount: 1 }, false)).toBe(
      "확인됨 · 매체 3곳 · 정부 문서 1건",
    );
    expect(evidenceStatusLine({ verdict: "likely", sourceCount: 1, docCount: 0 }, true)).toBe(
      "Partial · 1 outlet",
    );
  });

  it("매체가 없으면 0곳이라 쓰지 않고 보도 없음이라 적는다", () => {
    expect(evidenceStatusLine({ verdict: "nodata", sourceCount: 0, docCount: 2 }, false)).toBe(
      "미확인 · 매체 보도 없음 · 정부 문서 2건",
    );
    expect(evidenceStatusLine({ verdict: "nodata", sourceCount: Number.NaN, docCount: -1 }, false)).toBe(
      "미확인 · 매체 보도 없음",
    );
  });

  it("화면의 카드들을 상태별로 센다", () => {
    expect(
      evidenceTally([{ verdict: "confirmed" }, { verdict: "likely" }, { verdict: "likely" }]),
    ).toEqual({ confirmed: 1, partial: 2, unconfirmed: 0 });
  });
});

describe("왜 이 상태인가요 — 카드가 들고 온 숫자만 말한다", () => {
  it("확인: 서로 다른 매체 수를 그대로 말한다", () => {
    const ko = verdictEvidenceHint({ verdict: "confirmed", sourceCount: 3, docCount: 0 }, false);
    expect(ko).toBe("서로 다른 매체 3곳이 같은 일을 따로 보도했어요.");
    const en = verdictEvidenceHint({ verdict: "confirmed", sourceCount: 3, docCount: 0 }, true);
    expect(en).toBe("3 different outlets each reported it.");
  });

  it("확인: 정부 문서가 붙었으면 몇 건인지 말한다", () => {
    expect(verdictEvidenceHint({ verdict: "confirmed", sourceCount: 2, docCount: 1 }, false)).toContain(
      "정부 문서 1건도 붙어 있고요.",
    );
    expect(verdictEvidenceHint({ verdict: "confirmed", sourceCount: 2, docCount: 2 }, true)).toContain(
      "2 official government documents attached.",
    );
  });

  it("유력: 한 곳뿐이면 다음에 무엇이면 확인이 되는지 알려 준다", () => {
    const ko = verdictEvidenceHint({ verdict: "likely", sourceCount: 1, docCount: 0 }, false);
    expect(ko).toContain("한 매체만");
    expect(ko).toContain("확인");
    expect(verdictEvidenceHint({ verdict: "likely", sourceCount: 1, docCount: 0 }, true)).toContain(
      "Only one outlet",
    );
  });

  it("자료 없음: 매체 보도가 없다는 것과 남은 근거를 나눠 말한다", () => {
    const withDoc = verdictEvidenceHint({ verdict: "nodata", sourceCount: 0, docCount: 1 }, false);
    expect(withDoc).toBe("매체 보도는 아직 없고, 정부 문서 1건만 붙어 있어요.");
    const bare = verdictEvidenceHint({ verdict: "nodata", sourceCount: 0, docCount: 0 }, false);
    expect(bare).toBe("매체 보도는 아직 없어요. 당사자나 그 나라 정부 쪽 말만 있는 상태예요.");
  });

  it("없는 숫자를 만들지 않는다 — 0은 문장에 쓰지 않는다", () => {
    for (const verdict of ["confirmed", "likely", "nodata"] as const) {
      const ko = verdictEvidenceHint({ verdict, sourceCount: 0, docCount: 0 }, false);
      const en = verdictEvidenceHint({ verdict, sourceCount: 0, docCount: 0 }, true);
      expect(ko).not.toMatch(/0곳|0건/);
      expect(en).not.toMatch(/\b0 (outlets?|documents?|government)/);
    }
  });

  it("이상한 수는 0으로 낮춰 읽는다", () => {
    const ko = verdictEvidenceHint({ verdict: "confirmed", sourceCount: Number.NaN, docCount: -3 }, false);
    expect(ko).toBe("서로 다른 매체가 같은 일을 따로 보도했어요.");
  });
});
