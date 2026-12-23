/**
 * 엠블럼 심볼(VerdictGlobeEmblemSymbol)을 정적 SVG 파일로 굽는다.
 * 앱 아이콘 스크립트(generate-app-icons.js)가 이 파일을 읽어 PNG로 만든다.
 * 실행: npx tsx scripts/render-emblem-svg.tsx
 */
import fs from "node:fs";
import path from "node:path";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// tsx는 tsconfig의 jsx: preserve를 고전 변환으로 읽으므로 React를 전역에 둔다.
(globalThis as { React?: unknown }).React = React;

async function main() {
  const { VerdictGlobeEmblemSymbol } = await import("../src/components/VerdictGlobeEmblem");
const out = path.join(__dirname, "..", "public", "brand", "emblem-symbol.svg");
const markup = renderToStaticMarkup(createElement(VerdictGlobeEmblemSymbol, { variant: "compact" }));
const svg = markup.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" ');
fs.writeFileSync(out, `${svg}\n`);
console.log("[render-emblem-svg]", out, `${svg.length} bytes`);
}

main();
