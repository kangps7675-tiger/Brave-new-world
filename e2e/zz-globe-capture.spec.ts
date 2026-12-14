import { expect, test, type Page } from "@playwright/test";

/**
 * 임시 캡처용 스펙 — 지구본 톤/라벨 확인용 스크린샷을 테스트 아티팩트로 남긴다.
 * PR 본문에 올릴 그림을 만들기 위한 것이고, 확인이 끝나면 지운다.
 * (아티팩트 업로드가 실패 시에만 돌기 때문에 마지막에 일부러 실패시킨다.)
 */

test.use({ viewport: { width: 1920, height: 945 } });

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

/** 열려 있는 카드·양피지·게이트를 닫는다. 지구본 캔버스만 남기는 게 목적. */
async function clearOverlays(page: Page) {
  for (let i = 0; i < 12; i += 1) {
    const dialog = page.locator('[role="dialog"]:visible');
    const dialogCount = await dialog.count().catch(() => 0);
    if (dialogCount === 0) {
      const anyPad = await page.locator("#data-source-parchment-title, #purpose-job-title, #domain-gate-title, #lang-gate-title").count();
      if (anyPad === 0) return;
    } else {
      // 카드 안의 닫기 버튼(×)을 누른다
      const closeCandidate = dialog.first().getByRole("button", { name: /close|닫기|×/i }).first();
      if (await closeCandidate.count().catch(() => 0)) {
        await closeCandidate.click({ timeout: 2_000 }).catch(() => {});
      } else {
        await page.keyboard.press("Escape").catch(() => {});
      }
    }
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(1_200);
  }
}

test("globe tone capture", async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await stubNoisyApis(page);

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
  await page.waitForTimeout(20_000);
  await clearOverlays(page);
  await page.waitForTimeout(3_000);
  await clearOverlays(page);
  await page.waitForTimeout(10_000);

  const globalShot = testInfo.outputPath("globe-global.png");
  await page.screenshot({ path: globalShot });
  await testInfo.attach("globe-global", { path: globalShot, contentType: "image/png" });

  const probe = await page.evaluate(() => ({
    dialogs: document.querySelectorAll('[role="dialog"]').length,
    pills: [...document.querySelectorAll(".strategic-posture-marker")].map((el) =>
      (el.textContent || "").trim().slice(0, 32),
    ),
    text: document.body.innerText.replace(/\s+/g, " ").slice(0, 220),
  }));
  console.log("probe:", JSON.stringify(probe));

  // 유럽·중동 위로 줌인 — 붉은 면이 빠지고 산맥 음영이 드러나는 화면
  await page.mouse.move(980, 430);
  for (let i = 0; i < 6; i += 1) {
    await page.mouse.wheel(0, -240);
    await page.waitForTimeout(1_200);
  }
  await page.waitForTimeout(14_000);
  await clearOverlays(page);
  await page.waitForTimeout(3_000);

  const regionShot = testInfo.outputPath("globe-region.png");
  await page.screenshot({ path: regionShot });
  await testInfo.attach("globe-region", { path: regionShot, contentType: "image/png" });

  // 캡처만 목적 — 실패로 만들어 테스트 결과 아티팩트(playwright-report/test-results)를 올린다.
  expect(false, "capture only — 아티팩트 업로드용").toBe(true);
});
