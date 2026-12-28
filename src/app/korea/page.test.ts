import { describe, expect, it, vi } from "vitest";

// 메타데이터만 확인하므로 페이지 본문(클라이언트 컴포넌트)은 가볍게 비운다.
vi.mock("@/components/korea/KoreaBrief", () => ({ KoreaBrief: () => null }));

import { absoluteUrl } from "@/lib/siteUrl";
import { metadata } from "./page";

describe("/korea metadata — 홈이 아니라 자기 주소를 가리킨다", () => {
  it("canonical 은 /korea 다", () => {
    expect(String(metadata.alternates?.canonical)).toBe(absoluteUrl("/korea"));
  });

  it("og:url 은 /korea 이고 홈(/)이 아니다", () => {
    const og = metadata.openGraph as { url?: string | URL; title?: string; description?: string } | undefined;
    expect(String(og?.url)).toBe(absoluteUrl("/korea"));
    expect(String(og?.url)).not.toBe(absoluteUrl("/"));
    expect(og?.title).toBe(metadata.title);
    expect(og?.description).toBe(metadata.description);
  });

  it("OG 카드 이미지를 잃지 않는다", () => {
    const og = metadata.openGraph as { images?: unknown } | undefined;
    expect(JSON.stringify(og?.images)).toContain("/brand/og-1200x630.png?v=2");
  });
});
