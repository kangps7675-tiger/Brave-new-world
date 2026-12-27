import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  canAutoOfferFirstVisitTour,
  type FirstVisitTourOfferGate,
} from "@/components/globe/hooks/useFirstVisitTourAutoOffer";

const READY: FirstVisitTourOfferGate = {
  desktopGlobe: true,
  onboardingReady: true,
  globeReady: true,
  isLoading: false,
  loadError: null,
  entryClear: true,
  otherOverlayOpen: false,
  tourOpen: false,
};

describe("canAutoOfferFirstVisitTour", () => {
  it("offers once the desktop globe is settled", () => {
    expect(canAutoOfferFirstVisitTour(READY)).toBe(true);
  });

  it("waits for the first-impression sequence, the globe and the landing", () => {
    expect(canAutoOfferFirstVisitTour({ ...READY, onboardingReady: false })).toBe(false);
    expect(canAutoOfferFirstVisitTour({ ...READY, globeReady: false })).toBe(false);
    expect(canAutoOfferFirstVisitTour({ ...READY, isLoading: true })).toBe(false);
    expect(canAutoOfferFirstVisitTour({ ...READY, loadError: "x" })).toBe(false);
    expect(canAutoOfferFirstVisitTour({ ...READY, entryClear: false })).toBe(false);
  });

  it("never offers on phone, compact or the trader wall, or over another overlay", () => {
    expect(canAutoOfferFirstVisitTour({ ...READY, desktopGlobe: false })).toBe(false);
    expect(canAutoOfferFirstVisitTour({ ...READY, otherOverlayOpen: true })).toBe(false);
    expect(canAutoOfferFirstVisitTour({ ...READY, tourOpen: true })).toBe(false);
  });
});

describe("dashboard wiring", () => {
  const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

  it("GlobeDashboard calls the auto-offer and the menu Tour opens the same tour", () => {
    const dash = read("src/components/GlobeDashboard.tsx");
    expect(dash).toContain("useFirstVisitTourAutoOffer(");
    expect(dash).toContain("onStartFirstVisitTour={");
    const chrome = read("src/components/globe/DashboardTopChrome.tsx");
    expect(chrome).toContain("onTour={onStartFirstVisitTour}");
    expect(chrome).not.toContain('setChromeCoachStep("nav")');
  });

  it("GTS hero hides on its timer even with reduced motion", () => {
    const hero = read("src/components/GtiHeroMoment.tsx");
    expect(hero).not.toMatch(/if \(reducedMotion\) return;/);
  });

  it("first-impression phase timer does not depend on parent callbacks", () => {
    const ctl = read("src/hooks/useFirstImpressionController.ts");
    const deps = ctl.slice(ctl.lastIndexOf("}, ["), ctl.indexOf("]);", ctl.lastIndexOf("}, [")));
    expect(deps).not.toContain("onApplyHotTheaterPatch");
    expect(deps).not.toContain("onHotTheaterAutoConsumed");
  });
});
