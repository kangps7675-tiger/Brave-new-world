import { readFileSync, copyFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * 임시 캡처용 스펙 — 지구본 톤/라벨 확인용 스크린샷을 테스트 아티팩트로 남긴다.
 * PR 본문에 올릴 그림을 만들기 위한 것이고, 확인이 끝나면 지운다.
 * (아티팩트 업로드가 실패 시에만 돌기 때문에 마지막에 일부러 실패시킨다.)
 */

/**
 * e2e 웹서버는 `npm run build:next`로 띄운다 — prebuild가 없어 MapLibre 워커가 public/에 없다.
 * 워커가 404면 벡터 타일이 한 장도 안 그려져 지구본이 바탕색 원판이 된다.
 * next start는 public/을 디스크에서 바로 서빙하므로, 테스트 시작 시 복사해두면 그 요청부터 살아난다.
 */
test.beforeAll(() => {
  const root = process.cwd();
  const dist = join(root, "node_modules/maplibre-gl/dist");
  const version = JSON.parse(
    readFileSync(join(root, "node_modules/maplibre-gl/package.json"), "utf8"),
  ).version as string;
  const dest = join(root, "public/maplibre-gl", version);
  mkdirSync(dest, { recursive: true });
  for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
    if (existsSync(join(dist, file))) copyFileSync(join(dist, file), join(dest, file));
  }
  console.log("maplibre worker ->", dest);
});

test.use({ viewport: { width: 1920, height: 945 }, trace: "off", video: "off", screenshot: "off" });

async function stubNoisyApis(page: Page) {
  const emptyNewsStream = {
    fetchedAt: new Date().toISOString(),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, theaters: {} },
  };
  await page.route("**/api/news-stream**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(emptyNewsStream),
    }),
  );
  await page.route("**/api/briefing-stats**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, stubbed: true, featuredNews: [], macroTable: [] }),
    }),
  );
  await page.route("**/api/hapi-conflict-casualties**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, data: [], stubbed: true }),
    }),
  );
}

/** 처음 열리면 예측시장 카드가 지구본을 덮는다 — 캡처 전에 닫는다 */
async function closePolymarketCard(page: Page) {
  for (let i = 0; i < 3; i += 1) {
    const close = page.getByRole("button", { name: /^(Close|닫기)$/ }).first();
    if (!(await close.isVisible({ timeout: 1_500 }).catch(() => false))) return;
    await close.click({ timeout: 3_000 }).catch(() => {});
    await page.waitForTimeout(1_500);
  }
}

async function shot(page: Page, testInfo: { outputPath: (name: string) => string; attach: Function }, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

test("globe tone capture", async ({ page }, testInfo) => {
  test.setTimeout(280_000);
  await stubNoisyApis(page);
  page.on("console", (m) => {
    if (m.type() === "error") console.log("console:", m.text().slice(0, 160));
  });

  await page.addInitScript(() => {
    try {
      localStorage.setItem("straitdesk-first-visit-tour-v1", "1");
      localStorage.setItem("straitdesk-lang-choice-v1", "1");
      localStorage.setItem("straitdesk-welcome-gate-v1", "1");
      localStorage.setItem("straitdesk-sources-gate-v1", "1");
      localStorage.setItem("straitdesk-purpose-job-v1", "1");
      localStorage.setItem("cv-ux-guide-brief-v1", "1");
      localStorage.setItem(
        "straitdesk-view-config-v1",
        JSON.stringify({
          version: 1,
          packages: ["frontline-live"],
          theater: "auto",
          economyHub: "auto",
          appliedAt: new Date().toISOString(),
          viewerMode: "history",
        }),
      );
      const pad2 = (n: number) => String(n).padStart(2, "0");
      const now = new Date();
      const day = `daily-${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
      for (let s = 0; s < 4; s += 1) {
        for (const viewerMode of ["conflict", "economy"]) {
          localStorage.setItem(`cv-periodic-brief-folded-v2-${day}-s${s}-${viewerMode}`, "1");
        }
      }
    } catch {
      /* ignore */
    }
  });

  await page.goto("/?lang=en&landing=0");
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible({ timeout: 120_000 });

  // 부트 로더·게이트가 걷힐 때까지 (smoke 스펙과 같은 신호)
  for (const label of ["로딩 중", "버퍼링", "Buffering", "Loading"]) {
    await expect(page.locator(`[aria-label*="${label}"]`))
      .toHaveCount(0, { timeout: 120_000 })
      .catch(() => console.log("still busy:", label));
  }
  const browse = page.getByRole("button", { name: /그냥 둘러보기|Just explore/i });
  if (await browse.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await browse.click().catch(() => {});
  }
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(25_000);
  await closePolymarketCard(page);
  await page.waitForTimeout(8_000);

  console.log(
    "global text:",
    await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 180)),
  );
  await shot(page, testInfo, "globe-global");

  // 부트 궤도는 호르무즈 정면 — 화면 가운데를 기준으로 들어가면 중동 육지가 잡힌다
  const zoomTo = async (steps: number, label: string) => {
    await page.mouse.move(960, 470);
    for (let i = 0; i < steps; i += 1) {
      await page.mouse.wheel(0, -240);
      await page.waitForTimeout(1_300);
    }
    await page.waitForTimeout(14_000);
    await closePolymarketCard(page);
    await page.waitForTimeout(4_000);
    await shot(page, testInfo, label);
  };

  await zoomTo(2, "globe-continent");
  await zoomTo(2, "globe-region");

  // 캡처만 목적 — 실패로 만들어 테스트 결과 아티팩트를 올린다.
  expect(false, "capture only — 아티팩트 업로드용").toBe(true);
});
