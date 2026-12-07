#!/usr/bin/env node
/**
 * `drizzle/0047_seed_key_diplomatic_treaties.sql`을 `src/lib/officialDocs/curatedDocs.ts`에서 다시 만든다.
 * 목록을 고친 뒤 이 스크립트를 돌리고, 바뀐 SQL을 함께 커밋한다(`curatedDocs.test.ts`가 어긋남을 잡는다).
 *
 *   npm run docs:curated:sql        # 파일로 쓴다
 *   npm run docs:curated:sql -- -    # 표준출력으로만 본다
 */
import fs from "node:fs";
import path from "node:path";
import { curatedDocsMigrationSql } from "../../src/lib/officialDocs/curatedDocsSql";

const target = path.join(__dirname, "..", "..", "drizzle", "0047_seed_key_diplomatic_treaties.sql");
const sql = curatedDocsMigrationSql();

if (process.argv.includes("-")) {
  process.stdout.write(sql);
} else {
  fs.writeFileSync(target, sql, "utf8");
  console.log(`[docs:curated:sql] ${path.relative(process.cwd(), target)} 갱신 (${sql.length} bytes)`);
}
