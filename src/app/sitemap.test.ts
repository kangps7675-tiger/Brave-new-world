import { describe, expect, it } from "vitest";
import { CHOKEPOINTS } from "@/data/chokepoints";
import { absoluteUrl } from "@/lib/siteUrl";
import sitemap from "./sitemap";

describe("sitemap.ts", () => {
  const entries = sitemap();
  const urls = entries.map((e) => e.url);

  it("/korea 를 싣는다", () => {
    const korea = entries.find((e) => e.url === absoluteUrl("/korea"));
    expect(korea).toBeTruthy();
    expect(korea?.changeFrequency).toBe("daily");
    expect(korea?.priority).toBe(0.9);
  });

  it("정적 페이지와 모든 초크포인트 상세를 그대로 싣는다", () => {
    for (const p of ["/", "/investigate", "/leadership", "/sources", "/chokepoints"]) {
      expect(urls).toContain(absoluteUrl(p));
    }
    for (const cp of CHOKEPOINTS) {
      expect(urls).toContain(absoluteUrl(`/chokepoints/${cp.slug}`));
    }
  });

  it("같은 URL을 두 번 싣지 않는다", () => {
    expect(new Set(urls).size).toBe(urls.length);
  });
});
