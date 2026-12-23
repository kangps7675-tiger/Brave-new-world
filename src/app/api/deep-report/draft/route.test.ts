import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/cronAuth", () => ({ authorizeCronRequest: vi.fn(() => false) }));

import { POST } from "./route";

describe("POST /api/deep-report/draft", () => {
  it("크론 비밀값이 없으면 모델을 부르지 않고 거절한다", async () => {
    const res = await POST(new Request("http://x/api/deep-report/draft", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
  });
});
