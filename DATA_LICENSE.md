# Data license policy

CrossCheckGlobe separates its data into three classes.
The catalog field is `dataLicense` in `src/data/sourceCatalog.ts`.

| Class | `dataLicense` | What it covers |
|---|---|---|
| **Own work** | `proprietary` | Judgments and records we produce: escalation signals, case-file evidence and verdicts, daily history, curated layers. Not licensed for copying, redistribution, or bulk collection without permission. |
| **Inherited ODbL** | `ODbL-1.0` | Layers derived from ODbL sources (OpenStreetMap-based infrastructure, VIINA). They keep ODbL terms — attribution and share-alike — and are shown as rendered maps only. |
| **Upstream** | `upstream` or the real ID | Third-party feeds (ACLED, MarineTraffic, NASA FIRMS, outlet RSS, adsb.fi …). They keep **their own** licenses and are never relabelled by us. |

## Rules

- **ODbL is not the default.** It permits copying and commercial reuse. We use it only where it is inherited from the source.
- Never mark third-party content as `proprietary` or `ODbL-1.0`. We cannot grant rights we do not hold.
- Do not guess a license. If unknown, leave it blank or `unknown`.
- `commercialUse` (paid-tier gate, `docs/commercial-licensing.md`) and `dataLicense` are separate axes.

| | |
|--|--|
| Default for new own-work layers | `proprietary` |
| Policy code | `src/lib/licensing/odblDataPolicy.ts` |
| Render-only gate (ODbL derivatives) | `src/lib/licensing/viinaRenderGate.ts` |
| Public notices | `OWN_WORK_NOTICE_*` / `INHERITED_ODBL_NOTICE_*` in `odblDataPolicy.ts` |

> The legal effect of the proprietary declaration and of the render-only reading of ODbL is **pending legal review**.

## Landing globe land outline

`public/data/landing-land-110m.json` (the spinning globe on the landing page) is Natural Earth 1:110m land (public domain), converted from the `world-atlas` package (ISC, © Mike Bostock) with coordinates rounded to 0.01°.

## World port list (route check)

`src/lib/ports/worldPorts.data.ts` is generated from the **NGA World Port Index (Pub. 150)**, 2025-11-21 edition, taken from the FAO catalogue mirror (`sea_ports_UpdatedPub150.csv`).

- The World Port Index is a work of the US Government (NGA) in the public domain; the mirror marks it **CC-BY-4.0**. We credit NGA where the list is used to look up ports, as NGA asks.
- We keep only port number, main and alternate name, country, UN/LOCODE, latitude/longitude and harbour size class; the other ~100 WPI fields (depths, facilities, services) are not carried into the app.
- The trimmed source stays beside the build script (`scripts/ports/source/UpdatedPub150.trimmed.csv`) so `node scripts/ports/build-world-ports.mjs` reproduces the file without a network call.
- Korean country names in `src/lib/ports/countryNamesKo.ts` are ours (translation of the WPI country field), not an NGA product.
