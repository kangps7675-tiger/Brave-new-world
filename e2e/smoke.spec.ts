import { test, expect, type Page } from "@playwright/test";

/**
 * 크로스브라우저 스모크 3종 (P0-3).
 *
 * 이 3개가 초록이면 "앱이 이 브라우저에서 최소한 쓸 수는 있다"가 보장된다.
 * 반대로 하나라도 빨간색이면 그 브라우저 사용자는 사실상 못 쓴다.
 *
 * 특히 **WebKit**을 반드시 포함한다. maplibre-gl v5는 WebGL2를 요구하고,
 * Safari의 WebGL 구현은 Chromium과 다르게 실패한다. 지금까지 이 프로젝트의
 * 테스트는 `environment: "node"`뿐이라 이 영역이 통째로 사각지대였다.
 */

/** 외부 API·속보 타전이 CI 스모크를 가리지 않도록 stub */
async function stubNoisyApis(page: Page) {
  const emptyNewsStream = {
    fetchedAt: new Date().toISOString(),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, theaters: {} },
  };

  await page.route("**/api/news-stream**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(emptyNewsStream),
    });
  });

  await page.route("**/api/briefing-stats**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        stubbed: true,
        featuredNews: [],
        macroTable: [],
      }),
    });
  });
}

/** 데이터 출처 양피지(입장 게이트) — 8개 책갈피 열람·확인 후 통과 */
async function completeSourcesGateIfVisible(page: Page) {
  const title = page.locator("#data-source-parchment-title");
  if (!(await title.isVisible({ timeout: 2_000 }).catch(() => false))) return;

  const nav = page.getByRole("navigation", { name: /출처 책갈피|Source bookmarks/i });
  const bookmarks = nav.getByRole("button");
  const count = await bookmarks.count();
  for (let i = 0; i < count; i++) {
    await bookmarks.nth(i).click();
  }

  const dialog = page.locator('[aria-labelledby="data-source-parchment-title"]');
  const checkbox = dialog.locator('input[type="checkbox"]').first();
  await checkbox.check();

  const ack = page.getByRole("button", {
    name: /확인 · 지정학|Acknowledge · choose/i,
  });
  await expect(ack).toBeEnabled({ timeout: 5_000 });
  await ack.click();
  await expect(title).toHaveCount(0, { timeout: 15_000 });
}

/** 입장 게이트·부트 스플래시 통과 — 레이어 패널 등 클릭 가능 상태까지 */
async function enterGlobe(
  page: Page,
  domain: "conflict" | "economy" = "conflict",
  /** landing: "off" — 첫 방문 랜딩 막 없이 바로 지구본으로(다른 화면에서 「지구본으로 나가기」로 돌아온 길) */
  options: { landing?: "off"; mode?: "observe" | "tactical" | "trader" } = {},
) {
  await stubNoisyApis(page);

  // 재방문·언어·도메인 확정 — lang/domain 게이트와 첫 방문 투어를 건너뜀
  await page.addInitScript(
    ([mode]) => {
      try {
        localStorage.setItem("straitdesk-first-visit-tour-v1", "1");
        localStorage.setItem("straitdesk-lang-choice-v1", "1");
        localStorage.setItem("straitdesk-welcome-gate-v1", "1");
        localStorage.setItem("straitdesk-sources-gate-v1", "1");
        // Purpose Job 게이트가 뜨면 DashboardTopChrome(레이어 토글)이 통째로 숨겨짐
        localStorage.setItem("straitdesk-purpose-job-v1", "1");
        // 레이어 패널 첫 오픈 UX 양피지 — 스모크가 체크박스를 가리지 않게
        localStorage.setItem("cv-ux-guide-brief-v1", "1");
        localStorage.setItem(
          "straitdesk-view-config-v1",
          JSON.stringify({
            version: 1,
            packages: mode === "economy" ? ["geo-trader"] : ["frontline-live"],
            theater: "auto",
            economyHub: "auto",
            appliedAt: new Date().toISOString(),
            // conflict는 resolveViewerModeFromConfig에서 history로 정규화됨
            viewerMode: mode === "economy" ? "economy" : "history",
          }),
        );
        const pad2 = (n: number) => String(n).padStart(2, "0");
        const now = new Date();
        const day = `daily-${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
        const foldedPrefix = "cv-periodic-brief-folded-v2-";
        for (let s = 0; s < 4; s++) {
          for (const viewerMode of ["conflict", "economy"]) {
            localStorage.setItem(foldedPrefix + `${day}-s${s}-${viewerMode}`, "1");
          }
        }
      } catch {
        /* ignore */
      }
    },
    [domain],
  );

  const query: string[] = [];
  if (options.landing === "off") query.push("landing=0");
  // 첫 화면 기본이 1번 시장(트레이딩 창)이라(2026-12-30) 지구본 스모크는 모드를 늘 주소로 정한다
  query.push(`mode=${options.mode ?? "observe"}`);
  await page.goto(`/${query.length > 0 ? `?${query.join("&")}` : ""}`);

  // WebGL 미지원이면 P0-1 안내 화면이 뜬다.
  // Chromium/WebKit 스모크는 실패. Firefox는 CI·헤드리스에서 WebGL2가 없는
  // 경우가 많아 스모크가 성립하지 않으므로 skip (GPU 있는 로컬 Firefox는 통과).
  const unsupported = page.getByText(/지구본을 표시할 수 없습니다|can't display the globe/i);
  try {
    await expect(
      unsupported,
      "WebGL2 미지원 — 이 브라우저에서는 지도가 렌더되지 않는다 (P0-1 안내 화면 노출)",
    ).toHaveCount(0, { timeout: 15_000 });
  } catch (err) {
    if (test.info().project.name === "firefox") {
      test.skip(true, "Firefox has no WebGL2 in this environment (typical on GitHub Actions)");
    }
    throw err;
  }

  // 게이트가 뜨면 순서대로 닫는다 (localStorage 시드 실패·?entry=1 재생 시 대비)
  const langGate = page.locator("#lang-gate-title");
  if (await langGate.isVisible({ timeout: 8_000 }).catch(() => false)) {
    // 히어로 하단 바의 「한국어로 들어가기」와 스크롤 영역의 「한국어로 터미널 열기」가
    // 둘 다 '한국어'를 품고 있어, 첫 화면 입장 버튼(또는 모바일의 「한국어」)만 콕 집는다
    await page
      .getByRole("button", { name: /한국어로 들어가기|^한국어$/ })
      .click();
    await expect(langGate).toHaveCount(0, { timeout: 10_000 });
  }

  const skip = page.getByRole("button", { name: /스킵 · 도메인|SKIP · DOMAIN/i });
  if (await skip.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await skip.click();
  }

  if (
    await page
      .locator("#data-source-parchment-title")
      .isVisible({ timeout: 3_000 })
      .catch(() => false)
  ) {
    await completeSourcesGateIfVisible(page);
  }

  const domainGate = page.locator("#domain-gate-title");
  if (await domainGate.isVisible({ timeout: 8_000 }).catch(() => false)) {
    const label = domain === "conflict" ? /전쟁·안보|Conflict/ : /경제·물류|Economy/;
    await page.getByRole("button", { name: label }).click();
    await expect(domainGate).toHaveCount(0, { timeout: 15_000 });
  }
}

/** maplibre가 실제로 캔버스를 붙였는지 */
function mapCanvas(page: Page) {
  return page.locator("canvas.maplibregl-canvas");
}

/** 부트 스플래시·게이트·양피지(z-900)가 pointer-events를 막지 않을 때까지 */
async function waitForInteractiveChrome(page: Page) {
  await expect(mapCanvas(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[aria-label*="로딩 중"]')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator('[aria-label*="버퍼링"]')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator('[aria-label*="Buffering"]')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator("#domain-gate-title")).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator("#lang-gate-title")).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator("#entry-caution-title")).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator("#data-source-parchment-title")).toHaveCount(0, { timeout: 5_000 });
  await expect(page.locator("#purpose-job-title")).toHaveCount(0, { timeout: 5_000 });

  // news-stream load then parchment dismiss poll
  await expect
    .poll(async () => {
      await completeSourcesGateIfVisible(page);
      await dismissBlockingParchmentOverlays(page);
      // Purpose Job이 남아 있으면 "그냥 둘러보기"로 닫아 크롬을 연다
      const purposeBrowse = page.getByRole("button", {
        name: /그냥 둘러보기|Just explore/i,
      });
      if (await purposeBrowse.isVisible({ timeout: 500 }).catch(() => false)) {
        await purposeBrowse.click().catch(() => {});
      }
      const blocking =
        (await page.locator(".welcome-letter-scrim[role='dialog']").count()) +
        (await page.locator("#data-source-parchment-title").count()) +
        (await page.locator("#purpose-job-title").count());
      return blocking;
    }, { timeout: 45_000 })
    .toBe(0);

  // 지구본 위 하단 기둥 — 기본은 한 줄 요약으로 접혀 있다(2026-12-26). 펼침 단추가 보이면 준비됐다
  await expect(page.locator("[data-bottom-slim-toggle]")).toBeVisible({ timeout: 20_000 });
}


/** 등불·속보·기타 양피지 — CTA(접기/확인 등)로 닫는다 */
async function dismissBlockingParchmentOverlays(page: Page) {
  const scrims = page.locator(".welcome-letter-scrim[role='dialog']");
  const count = await scrims.count();
  for (let i = count - 1; i >= 0; i--) {
    const scrim = scrims.nth(i);
    if (!(await scrim.isVisible().catch(() => false))) continue;
    const cta = scrim
      .getByRole("button", {
        name: /^(접기|Fold|확인|Understood|Continue|계속|알겠어요|Got it|완료|Done|다음|Next|접고 뉴스 패널로|Fold → news panel|타자 건너뛰기|Skip typing)$/i,
      })
      .first();
    if (await cta.isVisible({ timeout: 2_000 }).catch(() => false)) {
      // The outer poll retries if React replaces the CTA while it is animating.
      await cta.evaluate((el) => (el as HTMLButtonElement).click(), undefined, { timeout: 2_000 }).catch(() => {});
    } else {
      // Parchment dialogs share useDialog's Escape handler, including custom CTAs.
      await page.keyboard.press("Escape").catch(() => {});
    }
  }
}

/** 지구본 아래 레이어 칩 줄 — 레이어 서랍 단추를 대신한다(2026-12-15) */
function layerChipStrip(page: Page) {
  return page.locator("#external-layer-chips");
}

/**
 * 하단 기둥 펴기 — 2026-12-26부터 기본은 한 줄 요약으로 접혀 있고, 레이어 칩·시간 막대는
 * 「레이어 · 상태」 단추(`[data-bottom-slim-toggle]`)를 눌러야 나온다.
 */
async function ensureBottomDockExpanded(page: Page) {
  const toggle = page.locator("[data-bottom-slim-toggle]");
  await expect(toggle).toBeVisible({ timeout: 20_000 });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.evaluate((el) => (el as HTMLButtonElement).click());
  }
  await expect(page.locator("#external-layer-chips")).toBeVisible({ timeout: 10_000 });
}

/** 그중 한 칩 (전선·군용기·민항기·선박·구름) */
function layerChip(page: Page, id: "frontline" | "milair" | "civair" | "vessels" | "clouds" | "nightside") {
  return layerChipStrip(page).locator(`[data-layer-chip="${id}"]`);
}

test.describe("스모크", () => {
  // 부트 스플래시(최대 ~60s) + 게이트 + 레이어 조작 — CI 90s 기본 타임아웃은 부족
  test.describe.configure({ timeout: 150_000 });

  test("① 부팅 — 지도 캔버스가 렌더된다", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await enterGlobe(page);

    const canvas = mapCanvas(page);
    await expect(canvas).toBeVisible({ timeout: 60_000 });

    // 0×0 캔버스는 "붙긴 했지만 안 그려진" 상태 — 검은 화면과 구분이 안 된다
    const box = await canvas.boundingBox();
    expect(box, "지도 캔버스에 크기가 없다").not.toBeNull();
    expect(box!.width).toBeGreaterThan(100);
    expect(box!.height).toBeGreaterThan(100);

    // WebGL 컨텍스트 생성 실패는 콘솔에만 남고 화면에는 티가 안 난다
    const webglErrors = consoleErrors.filter((e) =>
      /webgl|context lost|failed to create/i.test(e),
    );
    expect(webglErrors, `WebGL 관련 콘솔 에러: ${webglErrors.join(" | ")}`).toHaveLength(0);

    // 투영 진단 훅(있으면) — 부팅 직후 missing 은 허용하되, mercator 고착은 실패
    const proj = await page
      .evaluate(() => {
        const fn = (
          window as unknown as { __STRAITDESK_MAP_PROJECTION?: () => { type?: string } }
        ).__STRAITDESK_MAP_PROJECTION;
        if (typeof fn !== "function") return null;
        const type = fn()?.type;
        return typeof type === "string" ? type : null;
      })
      .catch(() => null);
    if (proj != null) {
      expect(proj).toMatch(/vertical-perspective|globe/);
    }
  });

  test("② 레이어 칩 — 누르면 바로 켜지고 다시 누르면 꺼진다", async ({ page }) => {
    await enterGlobe(page);
    await waitForInteractiveChrome(page);
    await ensureBottomDockExpanded(page);

    const chip = layerChip(page, "vessels");
    await expect(chip).toBeVisible({ timeout: 20_000 });

    const before = await chip.getAttribute("aria-pressed");
    await chip.evaluate((el) => (el as HTMLButtonElement).click());

    /**
     * 칩의 켜짐 표시는 사용자가 방금 누른 값(draft)에서 바로 온다 — 지도(layerPrefs)만
     * startTransition 에 남아 있다. 그래서 이 1초는 "기다려 주는" 시간이 아니라
     * 클릭 이벤트가 도착했는지 보는 여유일 뿐이다. 웹킷 CI 에서 상태 갱신이 통째로
     * 미뤄져 1초를 넘긴 적이 있다(2026-12-16, run 49687450847).
     */
    await expect(chip).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true", {
      timeout: 1_000,
    });

    // 두 번째 누름은 화면에 보이는 값에서 뒤집혀야 한다 — 늦게 도착한 값에 덮여
    // 같은 값을 한 번 더 보내면 꺼지지 않고 그대로 켜져 있게 된다
    await chip.evaluate((el) => (el as HTMLButtonElement).click());
    await expect(chip).toHaveAttribute("aria-pressed", before ?? "false", { timeout: 1_000 });

    // 토글 후에도 지도가 살아 있어야 한다 (레이어 추가로 컨텍스트가 죽는 회귀 방지)
    await expect(mapCanvas(page)).toBeVisible();
  });

  test("③ 레이어 칩 — 검색 줄·왼쪽 독·오른쪽 속보 창과 겹치지 않는다", async ({ page }) => {
    await enterGlobe(page);
    await waitForInteractiveChrome(page);
    await ensureBottomDockExpanded(page);

    const strip = layerChipStrip(page);
    await expect(strip).toBeVisible({ timeout: 20_000 });

    const box = await strip.boundingBox();
    expect(box, "칩 줄에 크기가 없다").not.toBeNull();
    expect(box!.width).toBeGreaterThan(120);
    // 칸 여섯과 「UI 숨김」이 25rem 안에서 두 줄로 접힌다(2026-12-19). 한 줄 폭은 오른쪽 도크 쪽으로 넘어가 겹친다.
    expect(box!.height).toBeLessThan(112);

    /**
     * 2026-12-15 사용자 지시 — "UI 깔끔하게 배치해야해".
     * 칩 줄은 지구본 아래 가운데에 서고, 위 검색 줄·왼쪽 독·오른쪽 도크 어느 것과도
     * 사각형이 겹치지 않아야 한다. 겹침은 눈으로만 보면 놓치므로 좌표로 잰다.
     */
    const overlaps = async (selector: string) => {
      const other = page.locator(selector);
      if (!(await other.count())) return false;
      const b = await other.first().boundingBox();
      if (!b) return false;
      return !(
        box!.x + box!.width <= b.x ||
        b.x + b.width <= box!.x ||
        box!.y + box!.height <= b.y ||
        b.y + b.height <= box!.y
      );
    };

    expect(await overlaps("#app-hover-nav"), "검색 줄과 겹친다").toBe(false);
    expect(await overlaps("[data-left-icon-dock]"), "왼쪽 독과 겹친다").toBe(false);
    // 2026-12-26 대개편: 우측 도크는 하단 서랍으로 내려갔고 우측에는 「속보」 창만 남는다
    expect(await page.locator("[data-right-dock]").count(), "우측 도크는 더 이상 서지 않는다").toBe(0);
    expect(await overlaps("[data-live-flash-desk]"), "오른쪽 속보 창과 겹친다").toBe(false);

    // 화면 밖으로 나가지 않는다
    const viewport = page.viewportSize()!;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);

    // 상시 면책 한 줄은 칩 줄 바로 아래 같은 기둥에 서고, 도크·화면 아래 끝과 겹치지 않는다(2026-12-19)
    const disclaimer = page.locator("[data-legal-disclaimer]");
    await expect(disclaimer).toBeVisible();
    const d = (await disclaimer.boundingBox())!;
    expect(d.y, "면책 줄이 칩 줄보다 위에 있다").toBeGreaterThanOrEqual(box!.y + box!.height);
    expect(d.y + d.height).toBeLessThanOrEqual(viewport.height + 1);
    // 관측창(기본)에서는 뉴스 속보창이 서지 않는다 — 있을 때만 겹침을 본다(없으면 그 자체로 통과)
    const flashDeskLoc = page.locator("[data-live-flash-desk]");
    const flashDesk = (await flashDeskLoc.count()) ? await flashDeskLoc.first().boundingBox() : null;
    if (flashDesk) {
      const hit = !(
        d.x + d.width <= flashDesk.x ||
        flashDesk.x + flashDesk.width <= d.x ||
        d.y + d.height <= flashDesk.y ||
        flashDesk.y + flashDesk.height <= d.y
      );
      expect(hit, "면책 줄이 오른쪽 속보 창과 겹친다").toBe(false);
    }
  });

  /**
   * ④ 오른쪽 한 줄 — 2026-12-26 대개편: 우측 8개 탭 도크는 하단 서랍으로 내려갔고 우측에는
   * 「속보」 창 하나만 남는다. 닫아도 오른쪽에 다른 도크가 뜨지 않고 「속보」 여는 단추만 남는다.
   *
   * 예전에는 수신함이 열리면 도크가 밀리거나 덮였다 — 이제 도크가 없으니 그 자리를 속보 창이
   * 단독으로 지키는지(오른쪽 끝 여백 12px 안쪽), 닫고 다시 여는 흐름이 끊기지 않는지를 본다.
   */
  /**
   * 2026-12-27 — 관측창 우측은 토글 범례 자리이고 뉴스 속보창은 지형·전술창 몫이다.
   * 전술창(`?mode=tactical`)으로 들어가 속보 창을 본다.
   */
  test("④ 오른쪽 한 줄 — 지형·전술창에서는 속보 창만 서고, 닫으면 속보 여는 단추가 남는다(우측 도크 없음)", async ({ page }) => {
    /**
     * 랜딩 막 없이 들어온다(`?landing=0`) — /leadership·/korea에서 「지구본으로 나가기」로 돌아온 길과 같다.
     * 속보 창은 부팅 로딩 화면이 걷히기 전에는 서지 않으므로(lib/deskInboxVisibility), 막이 덮인
     * 첫 방문 대신 이 길로 들어와야 속보 창을 볼 수 있다.
     */
    await enterGlobe(page, "conflict", { landing: "off", mode: "tactical" });
    await waitForInteractiveChrome(page);

    const desk = page.locator("[data-live-flash-desk]");
    const rightDock = page.locator("[data-right-dock]");
    // 헤드리스 CI는 지구본 첫 프레임이 늦어 로딩이 45초 상한에서 풀린다 — 그때까지 기다린다
    await expect(desk).toBeVisible({ timeout: 90_000 });
    // 우측 도크는 없다 — 하단 서랍(트레이딩·시그널·자료·보고서·원문)으로 옮겼다
    await expect(rightDock).toHaveCount(0);

    const viewport = page.viewportSize();
    expect(viewport, "뷰포트 크기를 읽지 못했다").not.toBeNull();
    const box = await desk.boundingBox();
    expect(box, "속보 창 상자가 없다").not.toBeNull();
    // 오른쪽 끝 여백(12px)만 남는다. 스크롤바가 있어도 통과하도록 24px까지는 봐준다
    expect(viewport!.width - (box!.x + box!.width)).toBeLessThanOrEqual(24);

    // 2026-12-27 겹침 핫픽스 — 속보 창이 열려 있는 동안 전술 범례는 수신함 왼쪽으로 비켜 선다
    const legend = page.locator("[data-tactical-legend-host]");
    await expect(legend).toBeVisible({ timeout: 30_000 });
    const legendLeft = (await legend.boundingBox())!;
    expect(legendLeft.x + legendLeft.width, "전술 범례가 열린 속보 창과 겹친다").toBeLessThanOrEqual(box!.x + 1);

    // ① 닫기 — 속보 창이 빠지고 「속보」 여는 단추가 우측에 선다. 우측에 다른 도크는 뜨지 않는다
    await desk.getByRole("button", { name: /속보 창 닫기|Close the flash panel/i }).dispatchEvent("click");
    await expect(desk).toHaveCount(0, { timeout: 10_000 });
    const toggle = page.locator("[data-desk-inbox-toggle]");
    await expect(toggle).toBeVisible({ timeout: 10_000 });
    await expect(rightDock).toHaveCount(0);

    // 2026-12-27 겹침 핫픽스 — 전술 범례·확대/축소·시그널 데스크 단추·속보 알림은 우측 한 기둥에서 겹침 0px
    const zoom = page.locator("[data-tactical-zoom-slot] [data-floating-obstacle='map-zoom']");
    const tracking = page.locator(
      '[role="group"][aria-label="위치 추적"], [role="group"][aria-label="Position tracking"]',
    );
    await expect(zoom).toBeVisible({ timeout: 10_000 });
    await expect(tracking).toBeVisible({ timeout: 10_000 });
    const boxes = await Promise.all([
      legend.boundingBox(),
      zoom.boundingBox(),
      toggle.boundingBox(),
      tracking.boundingBox(),
    ]);
    for (const b of boxes) expect(b, "우측 기둥 요소 상자가 없다").not.toBeNull();
    const [legendBox, zoomBox, toggleBox, trackingBox] = boxes as NonNullable<(typeof boxes)[number]>[];
    const intersects = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
    expect(intersects(legendBox, toggleBox), "전술 범례가 시그널 데스크 단추와 겹친다").toBe(false);
    expect(intersects(legendBox, zoomBox), "전술 범례가 확대/축소와 겹친다").toBe(false);
    expect(intersects(toggleBox, zoomBox), "시그널 데스크 단추가 확대/축소와 겹친다").toBe(false);
    expect(intersects(legendBox, trackingBox), "전술 범례가 속보 알림과 겹친다").toBe(false);
    expect(intersects(toggleBox, trackingBox), "시그널 데스크 단추가 속보 알림과 겹친다").toBe(false);
    // 같은 기둥 — 위에서부터 전술 범례 → 확대/축소 → 시그널 데스크 → 속보 알림
    expect(legendBox.y + legendBox.height).toBeLessThanOrEqual(zoomBox.y + 1);
    expect(zoomBox.y + zoomBox.height).toBeLessThanOrEqual(toggleBox.y + 1);
    expect(toggleBox.y + toggleBox.height).toBeLessThanOrEqual(trackingBox.y + 1);
    // 오른쪽 끝 정렬
    for (const b of [legendBox, zoomBox, toggleBox]) {
      expect(viewport!.width - (b.x + b.width)).toBeGreaterThanOrEqual(0);
      expect(viewport!.width - (b.x + b.width)).toBeLessThanOrEqual(40);
    }

    // ② 다시 열기 — 속보 창이 돌아오고 여는 단추는 보이지 않게 된다(자리는 잡아 둔 채 invisible)
    await toggle.dispatchEvent("click");
    await expect(desk).toBeVisible({ timeout: 10_000 });
    await expect(toggle).toBeHidden({ timeout: 10_000 });
  });
});
