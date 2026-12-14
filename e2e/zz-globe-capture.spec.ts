import { expect, test, type Page } from "@playwright/test";

/**
 * 임시 캡처용 스펙 — 지구본 톤/라벨 확인용 스크린샷을 테스트 아티팩트로 남긴다.
 * PR 본문에 올릴 그림을 만들기 위한 것이고, 확인이 끝나면 지운다.
 * (아티팩트 업로드가 실패 시에만 돌기 때문에 마지막에 일부러 실패시킨다.)
 */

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

  await page.goto("/?lang=en");
  await page.waitForTimeout(5_000);

  const openGlobe = page.getByRole("button", { name: /open the globe|open globe/i }).first();
  if (await openGlobe.count().catch(() => 0)) {
    await openGlobe.click({ timeout: 15_000 }).catch((e) => console.log("open globe:", e.message));
    console.log("clicked open the globe");
  } else {
    console.log("no open-the-globe button; continuing");
  }

  // 부트 로더가 사라질 때까지
  try {
    await expect(page.getByText(/지도를 그리고 있습니다|Drawing the globe/i)).toHaveCount(0, {
      timeout: 150_000,
    });
  } catch (e) {
    console.log("loader wait:", String(e).slice(0, 120));
  }
  await page.waitForTimeout(6_000);

  // 지구본 크롬이 올라왔는지
  const chrome = page.getByRole("button", { name: /layers|레이어/i }).first();
  console.log("layers button:", await chrome.count().catch(() => 0));
  await page.waitForTimeout(18_000);

  console.log(
    "global text:",
    (await page.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 200))),
  );
  await shot(page, testInfo, "globe-global");

  // 검색으로 우크라이나로 날아간다 — 휠 줌은 화면 좌표에 따라 바다로 떨어져 결과가 흔들린다.
  const search = page.getByPlaceholder(/Place, country|지역·국가|지명/i).first();
  if (await search.count().catch(() => 0)) {
    await search.click();
    await search.fill("Ukraine");
    await page.waitForTimeout(2_000);
    const firstResult = page.locator('div.absolute button[type="button"]').first();
    if (await firstResult.count().catch(() => 0)) {
      await firstResult.click({ timeout: 8_000 }).catch((e) => console.log("result click:", e.message));
      console.log("clicked first search result");
    } else {
      console.log("no search results");
    }
  } else {
    console.log("no search input");
  }
  await page.waitForTimeout(16_000);
  // 검색이 사건 창을 열면 닫는다 — 지구본만 남긴다
  for (let i = 0; i < 4; i += 1) {
    const dialog = page.locator('[role="dialog"]:visible').first();
    if (!(await dialog.count().catch(() => 0))) break;
    const closeBtn = dialog.getByRole("button", { name: /close|닫기|✕|×/i }).first();
    if (await closeBtn.count().catch(() => 0)) await closeBtn.click({ timeout: 2_000 }).catch(() => {});
    else await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(1_500);
  }
  await page.waitForTimeout(10_000);
  await shot(page, testInfo, "globe-region");

  // 캡처만 목적 — 실패로 만들어 테스트 결과 아티팩트를 올린다.
  expect(false, "capture only — 아티팩트 업로드용").toBe(true);
});
