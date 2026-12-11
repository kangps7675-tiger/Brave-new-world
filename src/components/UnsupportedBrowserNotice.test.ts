import { describe, expect, it } from "vitest";
import { toBriefRows } from "@/components/UnsupportedBrowserNotice";

describe("toBriefRows", () => {
  it("같은 제목은 한 줄만 두고, 시각은 한국 시간 한 가지로 적고, 최근 것을 먼저 둔다", () => {
    const rows = toBriefRows(
      [
        { title: "Strike on Odesa port", source: "Ukrinform", pubDate: "Thu, 10 Dec 2026 23:00:00 +0200" },
        { title: "Strike on Odesa port", source: "Ukrinform", pubDate: "Thu, 10 Dec 2026 23:00:00 +0200" },
        { title: "Tanker hit near Aden", source: "UKMTO", pubDate: "Fri, 11 Dec 2026 07:30:00 GMT", verdict: { verdict: "likely" } },
      ],
      "ko",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ title: "Tanker hit near Aden", source: "UKMTO", at: "12월 11일 16:30 KST", verdict: "likely" });
    expect(rows[1].at).toBe("12월 11일 06:00 KST");
    expect(rows[1].verdict).toBeNull();
  });

  it("한국어 화면이면 번역 제목을 쓴다", () => {
    const rows = toBriefRows([{ title: "Blast", titleKo: "폭발", source: "BBC" }], "ko");
    expect(rows[0].title).toBe("폭발");
    expect(rows[0].at).toBeNull();
  });
});
