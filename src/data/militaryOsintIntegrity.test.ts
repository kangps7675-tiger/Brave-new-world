/**
 * 군사 OSINT 자료 공용 검사 (2026-12-23).
 *
 * 컨셉: 출처 URL과 확인일이 없는 값은 화면에 올리지 않는다. 자료마다 따로 있던 검사를
 * 항모용 `validateNavalEvidence` 하나로 모아, 새 값을 넣다 빠뜨리면 CI가 잡게 한다.
 * 새 군사 자료 파일을 만들면 아래 `SETS`에 한 줄을 더한다.
 */
import { describe, expect, it } from "vitest";
import { validateNavalEvidence } from "@/lib/maritime/navalEvidenceValidator";
import { CRINK_BASES } from "@/data/crinkBases";
import { STRATEGIC_NUCLEAR_SITES } from "@/data/strategicNuclearSites";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import {
  NUCLEAR_SUB_PLACES,
  NUCLEAR_SUB_VERIFIED_SEEDS,
  nuclearSubPlaceById,
} from "@/data/nuclearSubs";

type Row = {
  id: string;
  evidenceUrl?: string;
  asOf?: string;
  lat?: number;
  lng?: number;
};

type SetDef = { name: string; rows: Row[]; requireAsOf: boolean };

const SETS: SetDef[] = [
  {
    name: "CRINK 기지",
    requireAsOf: true,
    rows: CRINK_BASES.map((b) => ({
      id: b.id,
      evidenceUrl: b.sourceUrl,
      asOf: b.asOf,
      lat: b.lat,
      lng: b.lng,
    })),
  },
  {
    name: "해외 항모 시드",
    requireAsOf: true,
    rows: FOREIGN_CARRIERS_SEED.map((c) => ({
      id: c.id,
      evidenceUrl: c.foreign.evidenceUrl,
      asOf: c.foreign.asOf,
      lat: c.lat,
      lng: c.lng,
    })),
  },
  {
    name: "핵잠 검증 시드",
    requireAsOf: true,
    rows: NUCLEAR_SUB_VERIFIED_SEEDS.map((s) => {
      const place = nuclearSubPlaceById(s.placeId);
      return {
        id: s.id,
        evidenceUrl: s.sourceUrl,
        asOf: s.confirmedAt,
        lat: place?.lat,
        lng: place?.lng,
      };
    }),
  },
  {
    // 이 자료에는 확인일 칸이 없다. 아래 `it.todo`가 그 구멍을 적어 둔다.
    name: "전략 핵시설",
    requireAsOf: false,
    rows: STRATEGIC_NUCLEAR_SITES.map((s) => ({
      id: s.id,
      evidenceUrl: s.sourceUrl,
      lat: s.lat,
      lng: s.lng,
    })),
  },
];

describe("군사 OSINT 자료 공용 검사", () => {
  for (const set of SETS) {
    describe(set.name, () => {
      it("자료가 비어 있지 않다", () => {
        expect(set.rows.length).toBeGreaterThan(0);
      });

      it("id가 겹치지 않는다", () => {
        const seen = new Set<string>();
        for (const r of set.rows) {
          expect(seen.has(r.id), r.id).toBe(false);
          seen.add(r.id);
        }
      });

      it("출처 URL·좌표(·확인일)가 모두 유효하다", () => {
        for (const r of set.rows) {
          const res = validateNavalEvidence({
            evidenceUrl: r.evidenceUrl,
            asOf: r.asOf,
            lat: r.lat,
            lng: r.lng,
          });
          const missing = res.missingFields.filter(
            (f) => set.requireAsOf || f !== "asOf",
          );
          expect(missing, `${r.id} 빠진 항목`).toEqual([]);
        }
      });
    });
  }

  it("핵잠 기항지(placeId)가 모두 좌표 있는 장소를 가리킨다", () => {
    const ids = new Set(NUCLEAR_SUB_PLACES.map((p) => p.id));
    for (const s of NUCLEAR_SUB_VERIFIED_SEEDS) {
      expect(ids.has(s.placeId), s.id).toBe(true);
    }
  });

  it.todo("전략 핵시설에 확인일(asOf) 칸을 더하고 위 requireAsOf를 켠다");
});
