import { describe, expect, it } from "vitest";
import type { StaticPoint } from "@/data/geoTypes";
import { filterStaticPointsForView } from "@/lib/staticGlobe";
import {
  createGeoDataWorkerClient,
  type GeoWorkerLike,
} from "@/lib/workers/geoDataWorkerClient";
import {
  createGeoDatasetStore,
  handleGeoWorkerRequest,
  type GeoDatasetStore,
} from "@/lib/workers/geoDataWorkerCore";
import type { GeoWorkerRequest } from "@/lib/workers/geoDataWorkerProtocol";

/** 메시지를 코어에 그대로 넘기는 가짜 워커 — 실제 워커 스레드 없이 클라이언트를 검증한다. */
class FakeWorker implements GeoWorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onmessageerror: ((event: unknown) => void) | null = null;
  terminated = false;
  posts: GeoWorkerRequest[] = [];
  store: GeoDatasetStore = createGeoDatasetStore();
  breakOnType: string | null = null;
  silent = false;

  postMessage(message: unknown): void {
    const req = message as GeoWorkerRequest;
    this.posts.push(req);
    if (this.silent) return;
    queueMicrotask(() => {
      if (this.terminated) return;
      if (this.breakOnType === req.type) {
        this.onerror?.(new Error("worker exploded"));
        return;
      }
      this.onmessage?.({ data: handleGeoWorkerRequest(req, this.store) });
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}

function makePoints(n: number): StaticPoint[] {
  const kinds: StaticPoint["kind"][] = ["airport", "military-base", "resource", "chokepoint"];
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    kind: kinds[i % kinds.length],
    name: `Point ${i}`,
    lat: -60 + ((i * 37) % 120),
    lng: -170 + ((i * 53) % 340),
    tier: 1,
  }));
}

const VIEW = { lat: 20, lng: 30 };

describe("지오 워커 클라이언트 — 워커 경로", () => {
  it("데이터셋을 한 번 올리고, 질의 결과가 메인 스레드 계산과 정확히 같다", async () => {
    const worker = new FakeWorker();
    const client = createGeoDataWorkerClient({ createWorker: () => worker, timeoutMs: 1000 });
    const points = makePoints(800);

    await client.setDataset("d1", points);
    await client.setDataset("d1", points); // 같은 참조 → 다시 보내지 않는다
    expect(worker.posts.filter((p) => p.type === "setData")).toHaveLength(1);

    const viaWorker = await client.staticPointsForView("d1", VIEW, "regional", 30);
    const expected = filterStaticPointsForView(points, VIEW, "regional", 30);
    expect(viaWorker).toEqual(expected);
    expect(client.mode).toBe("worker");
    expect(client.isWorkerActive()).toBe(true);
    client.dispose();
    expect(worker.terminated).toBe(true);
  });

  it("클러스터·시간창 집계도 워커가 답한다", async () => {
    const worker = new FakeWorker();
    const client = createGeoDataWorkerClient({ createWorker: () => worker, timeoutMs: 1000 });
    await client.setDataset("d", makePoints(50));
    const cells = await client.gridCluster("d", 10);
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.reduce((n, c) => n + c.count, 0)).toBe(50);
    const kinds = await client.timeWindowAggregate("d", { now: 10_000, windowMs: 5_000 });
    expect(kinds).toEqual([]); // StaticPoint에는 at이 없어 창 안 점 0
    client.dispose();
  });

  it("cancel(AbortSignal)은 대기 중 약속을 AbortError로 거절하고 클라이언트는 살아 있다", async () => {
    const worker = new FakeWorker();
    const client = createGeoDataWorkerClient({ createWorker: () => worker, timeoutMs: 1000 });
    await client.setDataset("d", makePoints(10));
    worker.silent = true; // 응답을 붙잡아 둔다
    const ac = new AbortController();
    const p = client.staticPointsForView("d", VIEW, "global", 0, { signal: ac.signal });
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: "AbortError" });

    worker.silent = false;
    const ok = await client.staticPointsForView("d", VIEW, "global", 0);
    expect(ok.length).toBe(10);
    client.dispose();
  });
});

describe("지오 워커 클라이언트 — 폴백(SSR·미지원·오류·타임아웃)", () => {
  it("Worker가 없으면(SSR·미지원) 같은 순수 함수로 메인 스레드 즉시 계산한다", async () => {
    const client = createGeoDataWorkerClient({ createWorker: () => null });
    const points = makePoints(30);
    await client.setDataset("d", points);
    expect(client.mode).toBe("main-thread");
    const result = await client.staticPointsForView("d", VIEW, "continent", 20);
    expect(result).toEqual(filterStaticPointsForView(points, VIEW, "continent", 20));
    const cells = await client.gridCluster("d", 30);
    expect(cells.reduce((n, c) => n + c.count, 0)).toBe(30);
    client.dispose();
  });

  it("워커 생성이 던져도 폴백으로 계속 동작한다", async () => {
    const client = createGeoDataWorkerClient({
      createWorker: () => {
        throw new Error("no worker");
      },
    });
    const points = makePoints(10);
    await client.setDataset("d", points);
    const result = await client.staticPointsForView("d", VIEW, "global", 0);
    expect(result.length).toBe(10);
    client.dispose();
  });

  it("워커가 오류를 내면 대기 중 요청을 메인 스레드 결과로 답하고 워커를 내린다", async () => {
    const worker = new FakeWorker();
    const client = createGeoDataWorkerClient({ createWorker: () => worker, timeoutMs: 1000 });
    const points = makePoints(20);
    await client.setDataset("d", points);
    worker.breakOnType = "staticPointsForView";
    const result = await client.staticPointsForView("d", VIEW, "global", 0);
    expect(result).toEqual(filterStaticPointsForView(points, VIEW, "global", 0));
    expect(worker.terminated).toBe(true);
    expect(client.mode).toBe("main-thread");
    // 다음 호출도 메인 스레드로 계속 답한다
    const again = await client.staticPointsForView("d", VIEW, "global", 0);
    expect(again.length).toBe(result.length);
    client.dispose();
  });

  it("요청 타임아웃이면 워커를 내리고 폴백 결과로 답한다", async () => {
    const worker = new FakeWorker();
    worker.silent = true;
    const client = createGeoDataWorkerClient({ createWorker: () => worker, timeoutMs: 25 });
    const points = makePoints(15);
    const setP = client.setDataset("d", points);
    await setP; // setData도 응답이 없다 → 타임아웃 폴백
    expect(worker.terminated).toBe(true);
    const result = await client.staticPointsForView("d", VIEW, "global", 0);
    expect(result.length).toBe(15);
    client.dispose();
  });

  it("모르는 데이터셋은 오류로 거절한다", async () => {
    const client = createGeoDataWorkerClient({ createWorker: () => null });
    await expect(client.staticPointsForView("nope", VIEW, "global", 0)).rejects.toThrow(
      /unknown dataset/,
    );
    client.dispose();
  });

  it("dispose는 워커를 terminate하고 대기 중 요청을 AbortError로 거절한다", async () => {
    const worker = new FakeWorker();
    worker.silent = true;
    const client = createGeoDataWorkerClient({ createWorker: () => worker, timeoutMs: 5000 });
    const pending = client.setDataset("d", makePoints(5));
    client.dispose();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(worker.terminated).toBe(true);
    await expect(client.staticPointsForView("d", VIEW, "global", 0)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(worker.posts.filter((p) => p.type === "staticPointsForView")).toHaveLength(0);
  });
});
