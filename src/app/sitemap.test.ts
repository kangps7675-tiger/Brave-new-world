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

  it("영문 진입 /en·한국어 진입 /ko 를 더한다(기존 14개 + 2 = 16개)", () => {
    expect(urls).toContain(absoluteUrl("/en"));
    expect(urls).toContain(absoluteUrl("/ko"));
    expect(entries.length).toBe(16);
  });

  it("/·/en·/ko 세 URL에만 대칭 hreflang(en·ko·x-default)을 싣는다", () => {
    const cluster = {
      en: absoluteUrl("/en"),
      ko: absoluteUrl("/ko"),
      "x-default": absoluteUrl("/"),
    };
    for (const p of ["/", "/en", "/ko"]) {
      const entry = entries.find((e) => e.url === absoluteUrl(p));
      expect(entry?.alternates?.languages).toEqual(cluster);
    }
    // 대응 언어 URL이 없는 페이지에는 hreflang을 걸지 않는다(404 주소를 가리키면 안 된다)
    for (const p of ["/korea", "/chokepoints", "/investigate"]) {
      expect(entries.find((e) => e.url === absoluteUrl(p))?.alternates).toBeUndefined();
    }
    for (const cp of CHOKEPOINTS) {
      const entry = entries.find((e) => e.url === absoluteUrl(`/chokepoints/${cp.slug}`));
      expect(entry?.alternates).toBeUndefined();
    }
  });
});
