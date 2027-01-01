import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 메일의 「CrossCheckGlobe에서 A4로 열기」 링크(/?enter=1&record=<id>)가 그 문서의 A4 창을 연다.
 * 컴포넌트를 렌더하지 않고 소스와 지구본 배치를 읽는다(BriefingSignupDialog.test.ts와 같은 방식).
 */
const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

describe("공식 원문 A4 깊은 링크", () => {
  const src = read("src/components/globe/OfficialRecordA4DeepLink.tsx");

  it("주소의 record id를 마운트 뒤에 읽는다 — 서버 그림과 어긋나지 않게", () => {
    expect(src).toContain('import { recordIdFromSearch } from "@/lib/officialRecordDeepLink"');
    expect(src).toContain('import { useOfficialRecords } from "@/hooks/useOfficialRecords"');
    expect(src).toContain("useEffect(() => {");
    expect(src).toContain("setRecordId(recordIdFromSearch(window.location.search))");
  });

  it("문서를 찾았을 때만 A4 전보 창을 연다 — 못 찾으면 빈 창을 띄우지 않는다", () => {
    expect(src).toContain("records.find((r) => r.id === recordId)");
    expect(src).toContain("if (!record || dismissed) return null;");
    expect(src).toContain("<OfficialRecordA4Modal en={lang === \"en\"} records={[record]}");
  });

  it("지구본(GlobeDashboard)이 FilingA4Host 바로 옆에 하나만 둔다", () => {
    const dashboard = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardWatchers.tsx"));
    expect(dashboard).toContain('import { OfficialRecordA4DeepLink } from "@/components/globe/OfficialRecordA4DeepLink"');
    const hostAt = dashboard.indexOf("<FilingA4Host");
    const deepAt = dashboard.indexOf("<OfficialRecordA4DeepLink");
    expect(hostAt).toBeGreaterThan(0);
    expect(deepAt).toBeGreaterThan(hostAt);
    expect(dashboard.match(/<OfficialRecordA4DeepLink/g)?.length).toBe(1);
  });
});
