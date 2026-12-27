# Shipping Lanes (third-party)

## Dataset

- **Name:** Global Shipping Lanes
- **Author:** Benden, P. (georeferenced from CIA Map of the World's Oceans, Oct 2012, with edits)
- **Upstream:** https://github.com/newzealandpaul/Shipping-Lanes
- **Citation:** Benden, P. (2022). Global Shipping Lanes [Data set]. Zenodo. https://doi.org/10.5281/zenodo.6361763
- **License:** Creative Commons Attribution 4.0 International (CC BY 4.0), with upstream LICENSE note that **excludes Statista** reuse

## How we use it

- Build: `scripts/build-static-extras.js` → `public/data/{lite,full}/shipping-lanes.json`
- Snapshot: `public/data/shipping-lanes.json` (239구간) — 서버 `viewport-paths` API가 파일을 직접 읽으므로,
  빌드 산출물이 배포에 없으면 레이어가 빈 화면이 된다. 그래서 같은 빌더로 만든 압축 스냅샷을 저장소에 둔다.
  업스트림이 갱신되면 `DATA_PROFILE=full node scripts/build-static-extras.js --only-shipping` 으로 다시 만든다.
- Map layer pref: `showShippingLanes` (UI: 해상 항로)
- Coordinates: **upstream GeoJSON vertices preserved** (no ocean A* reroute / no intentional reshape)
- Style only: Major / Middle / Minor stroke weight + chokepoint tint — not a modification of geometry for license purposes beyond technical format conversion (GeoJSON → compact JSON)
- Display-time continuity (`src/lib/shippingLaneSmooth.ts`, 2026-12-27 「해상항로 레이어는 끊어지게 말고 부드럽게」): the stored coordinates are untouched; only at render time
  1. dense subdivision of the existing long straight segments (≤0.5°, linear in lng/lat with antimeridian wrap) so the line follows the globe instead of a straight chord,
  2. quadratic-Bezier corner fillets (16°~140° corners, ≤0.08° radius) — kept only when the fillet stays over ocean in the shared 1° land mask (`src/lib/landMask1deg.ts` · `oceanRoute.segmentCrossesLand`), otherwise the original vertex is kept,
  3. bridging of tiny chain gaps (mutual-nearest endpoints 0.002°~0.15° apart, land-free only).
  No new route or waypoint is invented; attribution stays `Benden 2022, CC BY 4.0`.

## Attribution (in-app)

- Map attribution bar when layer is on: `Shipping Lanes (Benden 2022, CC BY 4.0)`
- `src/data/sourceCatalog.ts` → `trade-routes`
- `src/lib/layerAttribution.ts` → `showShippingLanes`
