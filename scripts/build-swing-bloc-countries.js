/**
 * 스윙 · BRICS+ 핵심국 국토 폴리곤 — countries.json(베이스 국가 폴리곤)에서 뽑아
 * `swing-bloc-countries.json`(+ .json.gz)으로 저장한다.
 *
 * 대상 ISO는 `src/data/swingBlocs.ts`의 SWING_BLOC_COUNTRIES와 같아야 한다
 * (swingBlocs.test.ts가 이 스크립트의 ISO 목록과 자료 파일을 대조한다).
 *
 * Usage: node scripts/build-swing-bloc-countries.js
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.join(__dirname, "..");

/** 대상: 인도·사우디·UAE·튀르키예·브라질·인도네시아·남아공·이집트 */
const SWING_ISOS = ["IND", "SAU", "ARE", "TUR", "BRA", "IDN", "ZAF", "EGY"];

function build(profile) {
  const srcPath = path.join(ROOT, "public", "data", profile, "countries.json");
  const countries = JSON.parse(fs.readFileSync(srcPath, "utf8"));
  const features = SWING_ISOS.map((iso) => {
    const row = countries.find((c) => c && (c.id === iso || c.isoA3 === iso));
    if (!row || !row.geometry) throw new Error(`${profile}: missing geometry for ${iso}`);
    return {
      type: "Feature",
      id: iso,
      properties: { iso, id: iso, name: row.name },
      geometry: row.geometry,
    };
  });
  const fc = { type: "FeatureCollection", features };
  const outPath = path.join(ROOT, "public", "data", profile, "swing-bloc-countries.json");
  const raw = Buffer.from(JSON.stringify(fc));
  fs.writeFileSync(outPath, raw);
  fs.writeFileSync(`${outPath}.gz`, zlib.gzipSync(raw, { level: 9 }));
  console.log(
    `${profile}: ${features.length} countries · ${(raw.length / 1024).toFixed(0)}KB → ${(fs.statSync(`${outPath}.gz`).size / 1024).toFixed(0)}KB gz`,
  );
}

for (const profile of ["lite", "full"]) build(profile);
