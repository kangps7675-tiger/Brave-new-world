import { beforeEach, describe, expect, it } from "vitest";
import {
  WS_BLOCK_MS,
  WS_FAIL_LIMIT,
  __resetWsBreaker,
  recordWsFailed,
  recordWsOpened,
  wsAllowed,
} from "./wsBreaker";

describe("wsBreaker", () => {
  beforeEach(() => __resetWsBreaker());

  it("처음에는 소켓을 시도한다", () => {
    expect(wsAllowed(0)).toBe(true);
  });

  it("열린 적 없이 연속 실패가 한도에 닿으면 10분 막는다", () => {
    for (let i = 0; i < WS_FAIL_LIMIT - 1; i += 1) recordWsFailed(1_000);
    expect(wsAllowed(1_000)).toBe(true);
    recordWsFailed(1_000);
    expect(wsAllowed(1_000 + WS_BLOCK_MS - 1)).toBe(false);
    expect(wsAllowed(1_000 + WS_BLOCK_MS)).toBe(true);
  });

  it("한 번 열리면 실패 횟수가 0으로 돌아간다", () => {
    recordWsFailed(0);
    recordWsFailed(0);
    recordWsOpened();
    recordWsFailed(0);
    recordWsFailed(0);
    expect(wsAllowed(0)).toBe(true);
  });
});
