/**
 * 옵시디언 볼트 → 가벼운 검색 색인(RAG).
 *
 * 왜 필요한가: CrossCheckGlobe는 검증을 "우리가 모은 원문"에 기대는데, 그 원문을 사람이 옵시디언에서 읽고
 * 골라 둔 뒤(원문 금고) 다시 기계가 찾을 수 있어야 한다. 외부 DB·임베딩 없이, 파일만 있으면 돌아가는
 * 결정적(deterministic) 검색을 붙인다 — 같은 볼트·같은 질문이면 언제나 같은 순서의 답이 나온다.
 *
 * 구조
 *  1. `parseObsidianNote`  — frontmatter(YAML 부분집합) + 본문 + 위키링크 + 원문 주소를 읽는다.
 *  2. `chunkNote`          — 제목(#)·소제목(##/###) 단위로 자르고, 긴 절은 글자 수로 나눈다.
 *  3. `searchObsidianNotes`— BM25( TF·IDF·길이 정규화 )로 점수를 매긴다. 한국어는 음절 2-gram도 함께 색인해
 *                            "호르무즈"가 "호르무즈해협" 절을 찾게 한다. 동점은 경로·절 순서로 고정한다.
 *
 * 이 모듈은 순수 함수만 둔다. 파일을 읽고 쓰는 일은 부르는 쪽이 한다.
 */

export type ObsidianDoc = {
  /** 볼트 안 상대 경로 — "사건/중동/hormuz-01.md" */
  path: string;
  markdown: string;
};

export type ObsidianLink = { target: string; alias?: string };

export type ParsedObsidianNote = {
  path: string;
  id: string | null;
  title: string;
  date: string | null;
  region: string | null;
  verdict: string | null;
  tags: string[];
  sourceUrls: string[];
  links: ObsidianLink[];
  /** 본문에서 찾은 http(s) 주소(마크다운 링크 + 맨 주소) + frontmatter sources */
  urls: string[];
  frontmatter: Record<string, unknown>;
  body: string;
  headings: string[];
};

export type NoteChunk = {
  /** 볼트 안에서 유일한 절 id — "path#3" */
  id: string;
  path: string;
  title: string;
  heading: string;
  /** 노트 안에서 몇 번째 절인가 (0부터) */
  order: number;
  text: string;
  urls: string[];
};

export type ObsidianSearchHit = {
  path: string;
  title: string;
  heading: string;
  score: number;
  snippet: string;
  urls: string[];
};

export type ObsidianIndex = {
  chunks: NoteChunk[];
  /** 단어 → (절 번호 → 그 절에서 나온 횟수) */
  postings: Map<string, Map<number, number>>;
  /** 절마다 색인한 단어 수 */
  lengths: number[];
  avgLength: number;
};

const BM25_K1 = 1.2;
const BM25_B = 0.75;
const DEFAULT_CHUNK_CHARS = 900;
const DEFAULT_OVERLAP = 120;

// ───────── frontmatter (YAML 부분집합) ─────────

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function unquoteDouble(raw: string): string {
  const map: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", n: "\n", t: "\t", r: "\r" };
  return raw.replace(/\\(["\\/ntr])/g, (_, ch: string) => map[ch] ?? ch);
}

function splitInlineList(raw: string): string[] {
  const parts: string[] = [];
  let buffer = "";
  let quote: string | null = null;
  for (const ch of raw) {
    if (quote) {
      buffer += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buffer += ch;
      continue;
    }
    if (ch === ",") {
      parts.push(buffer);
      buffer = "";
      continue;
    }
    buffer += ch;
  }
  if (buffer.trim()) parts.push(buffer);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseScalar(raw: string): unknown {
  const s = raw.trim();
  if (!s) return "";
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) return unquoteDouble(s.slice(1, -1));
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  if (s.startsWith("[") && s.endsWith("]")) return splitInlineList(s.slice(1, -1)).map(parseScalar);
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

/** `key: value` — 값 안의 콜론(`https:`)은 키로 읽지 않는다 */
function splitKeyValue(text: string): { key: string; value: string } | null {
  const m = /^([A-Za-z0-9_.-]+):(?:\s+(.*))?$/.exec(text);
  if (!m) return null;
  return { key: m[1], value: (m[2] ?? "").trim() };
}

function parseYamlBlock(lines: readonly string[]): unknown {
  const meaningful = lines.filter((line) => line.trim() && !line.trimStart().startsWith("#"));
  if (meaningful.length === 0) return null;
  const base = Math.min(...meaningful.map(indentOf));
  const isList = meaningful.some((line) => indentOf(line) === base && /^-\s?/.test(line.trimStart()));

  if (isList) {
    const items: unknown[] = [];
    let current: Record<string, unknown> | null = null;
    for (const line of meaningful) {
      const indent = indentOf(line);
      const text = line.trim();
      if (indent === base && /^-\s?/.test(text)) {
        const rest = text.replace(/^-\s?/, "");
        const kv = splitKeyValue(rest);
        if (kv) {
          current = { [kv.key]: kv.value ? parseScalar(kv.value) : null };
          items.push(current);
        } else {
          current = null;
          items.push(parseScalar(rest));
        }
      } else if (indent > base && current) {
        const kv = splitKeyValue(text);
        if (kv) current[kv.key] = kv.value ? parseScalar(kv.value) : null;
      }
    }
    return items;
  }

  const map: Record<string, unknown> = {};
  let key: string | null = null;
  let nested: string[] = [];
  const flush = () => {
    if (key) map[key] = nested.length ? parseYamlBlock(nested) : null;
    nested = [];
  };
  for (const line of meaningful) {
    if (indentOf(line) === base) {
      const kv = splitKeyValue(line.trim());
      if (!kv) continue;
      flush();
      key = kv.key;
      if (kv.value) {
        map[key] = parseScalar(kv.value);
        key = null;
      }
    } else if (key) {
      nested.push(line);
    }
  }
  flush();
  return map;
}

/** frontmatter 본문(--- 사이)을 객체로. 모르는 줄은 건너뛰고 던지지 않는다 — 볼트에는 손으로 쓴 노트도 있다 */
export function parseFrontmatterYaml(raw: string): Record<string, unknown> {
  const parsed = parseYamlBlock(raw.split(/\r?\n/));
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
}

/** `---`로 감싼 frontmatter와 본문을 가른다. 닫는 `---`가 없으면 frontmatter 없는 노트로 본다 */
export function splitFrontmatter(markdown: string): { raw: string | null; body: string } {
  const text = (markdown ?? "").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/);
  if (lines.length === 0 || lines[0].trim() !== "---") return { raw: null, body: text };
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === "---") {
      return { raw: lines.slice(1, i).join("\n"), body: lines.slice(i + 1).join("\n") };
    }
  }
  return { raw: null, body: text };
}

// ───────── 노트 읽기 ─────────

const WIKILINK_RE = /\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g;
const MD_LINK_RE = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g;
const BARE_URL_RE = /https?:\/\/[^\s<>()"'[\]]+/g;
/** 문자열 한 개에서 주소 하나 — frontmatter sources가 문자열로만 적힌 노트용 */
const BARE_URL_PATTERN = /https?:\/\/[^\s<>()"'[\]]+/;

/** 목록을 그대로 둔다(태그처럼 칸으로 나뉘지 않은 위키링크 목록에 쓴다) */
function asStringArray(value: unknown): string[] {
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  return [];
}

function stringList(value: unknown): string[] {
  if (typeof value === "string") return value.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  return [];
}

function sourcesOf(frontmatter: Record<string, unknown>): string[] {
  const value = frontmatter.sources;
  const urls: string[] = [];
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string") {
        const found = entry.match(BARE_URL_PATTERN);
        if (found) urls.push(found[0]);
        continue;
      }
      if (entry && typeof entry === "object") {
        const url = (entry as Record<string, unknown>).url;
        if (typeof url === "string" && url.trim()) urls.push(url.trim());
      }
    }
  } else if (typeof value === "string") {
    const found = value.match(BARE_URL_PATTERN);
    if (found) urls.push(found[0]);
  }
  return urls;
}

function unique(list: readonly string[]): string[] {
  return [...new Set(list)];
}

export function parseObsidianNote(markdown: string, path: string): ParsedObsidianNote {
  const { raw, body } = splitFrontmatter(markdown);
  const frontmatter = raw ? parseFrontmatterYaml(raw) : {};
  const headings = [...body.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => m[1].trim());

  const links: ObsidianLink[] = [];
  for (const m of body.matchAll(WIKILINK_RE)) {
    links.push({ target: m[1].trim(), alias: m[2]?.trim() || undefined });
  }
  for (const value of asStringArray(frontmatter.related)) {
    const m = value.match(/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/);
    if (m) links.push({ target: m[1].trim(), alias: m[2]?.trim() || undefined });
  }

  const bodyUrls = [...body.matchAll(MD_LINK_RE)].map((m) => m[1]);
  for (const m of body.matchAll(BARE_URL_RE)) bodyUrls.push(m[0]);
  const sourceUrls = sourcesOf(frontmatter);

  const rawTitle = typeof frontmatter.title === "string" ? frontmatter.title.trim() : "";
  const firstHeading = body.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? "";
  const baseName = path.split("/").pop()?.replace(/\.md$/i, "") ?? path;

  const dateValue = frontmatter.date;
  const date = typeof dateValue === "string" ? dateValue : typeof dateValue === "number" ? String(dateValue) : null;

  return {
    path,
    id: typeof frontmatter.id === "string" && frontmatter.id.trim() ? frontmatter.id.trim() : null,
    title: rawTitle || firstHeading || baseName,
    date,
    region: typeof frontmatter.region === "string" ? frontmatter.region : null,
    verdict: typeof frontmatter.verdict === "string" ? frontmatter.verdict : null,
    tags: unique(stringList(frontmatter.tags).map((t) => t.replace(/^#/, ""))),
    sourceUrls: unique(sourceUrls),
    links,
    urls: unique([...sourceUrls, ...bodyUrls]),
    frontmatter,
    body,
    headings,
  };
}

// ───────── 절 나누기 ─────────

type RawSection = { heading: string; text: string };

function splitSections(body: string): RawSection[] {
  const sections: RawSection[] = [];
  const stack: string[] = [];
  let current: RawSection = { heading: "", text: "" };
  for (const line of body.split(/\r?\n/)) {
    const m = /^(#{1,6})\s+(.+)$/.exec(line.trim());
    if (m) {
      if (current.text.trim() || current.heading) sections.push(current);
      const level = m[1].length;
      stack.length = Math.max(0, level - 1);
      stack[level - 1] = m[2].trim();
      current = { heading: stack.filter(Boolean).join(" › "), text: "" };
      continue;
    }
    current.text += `${line}\n`;
  }
  if (current.text.trim() || current.heading) sections.push(current);
  return sections.filter((s) => s.text.trim() || s.heading);
}

function splitLongText(text: string, maxChars: number, overlap: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];
  const pieces: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + maxChars);
    if (end < clean.length) {
      // 문단·문장 경계로 조금 당겨 자른다 — 단어 중간에서 끊기지 않게
      const slice = clean.slice(start, end);
      const cut = Math.max(slice.lastIndexOf("\n\n"), slice.lastIndexOf(". "), slice.lastIndexOf("다. "));
      if (cut > maxChars * 0.6) end = start + cut + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) pieces.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return pieces;
}

/** 노트를 절 단위로 자른다. 긴 절은 글자 수로 나누되 앞뒤를 조금 겹쳐 문장이 끊긴 채로만 남지 않게 한다 */
export function chunkNote(
  note: ParsedObsidianNote,
  options: { maxChars?: number; overlap?: number } = {},
): NoteChunk[] {
  const maxChars = Math.max(200, options.maxChars ?? DEFAULT_CHUNK_CHARS);
  const overlap = Math.min(Math.max(0, options.overlap ?? DEFAULT_OVERLAP), Math.floor(maxChars / 2));
  const chunks: NoteChunk[] = [];
  const sections = splitSections(note.body);
  const source = sections.length > 0 ? sections : [{ heading: note.title, text: note.body }];

  for (const section of source) {
    for (const piece of splitLongText(section.text, maxChars, overlap)) {
      chunks.push({
        id: `${note.path}#${chunks.length}`,
        path: note.path,
        title: note.title,
        heading: section.heading || note.title,
        order: chunks.length,
        text: piece,
        urls: unique(piece.match(BARE_URL_RE) ?? []),
      });
    }
  }
  return chunks;
}

// ───────── 색인·검색 ─────────

const HANGUL_RE = /[\u3131-\u318E\uAC00-\uD7A3]/;

/**
 * 검색 단어 — 라틴 글자는 낱말 그대로, 한글은 낱말 + 음절 2-gram.
 * "호르무즈"로 "호르무즈해협"을 찾으려면 2-gram이 필요하고, 색인과 질문이 같은 규칙을 써야 한다.
 */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const words = (text ?? "").normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const word of words) {
    if (HANGUL_RE.test(word)) {
      if (word.length === 1) continue;
      tokens.push(word);
      for (let i = 0; i + 1 < word.length; i += 1) tokens.push(word.slice(i, i + 2));
    } else if (word.length >= 2) {
      tokens.push(word);
    } else if (/^\d$/.test(word)) {
      continue;
    }
  }
  return tokens;
}

function chunkTokens(note: ParsedObsidianNote, chunk: NoteChunk): string[] {
  // 제목·지역·태그는 두 번 센다 — 같은 사건 노트가 본문 한 줄만 걸린 노트보다 위에 오게.
  const head = tokenize(`${note.title} ${note.region ?? ""} ${note.tags.join(" ")} ${note.sourceUrls.join(" ")}`);
  return [...tokenize(chunk.text), ...head, ...head];
}

export function buildObsidianIndex(docs: readonly ObsidianDoc[]): ObsidianIndex {
  const chunks: NoteChunk[] = [];
  const postings = new Map<string, Map<number, number>>();
  const lengths: number[] = [];

  for (const doc of docs) {
    const note = parseObsidianNote(doc.markdown, doc.path);
    for (const chunk of chunkNote(note)) {
      const at = chunks.length;
      chunks.push({ ...chunk, id: `${doc.path}#${at}` });
      const tokens = chunkTokens(note, chunk);
      lengths.push(tokens.length);
      const tf = new Map<string, number>();
      for (const token of tokens) tf.set(token, (tf.get(token) ?? 0) + 1);
      for (const [token, count] of tf) {
        const posting = postings.get(token) ?? new Map<number, number>();
        posting.set(at, count);
        postings.set(token, posting);
      }
    }
  }

  const avgLength = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
  return { chunks, postings, lengths, avgLength };
}

function makeSnippet(text: string, heading: string, tokens: readonly string[], query: string, width = 180): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const head = heading.replace(/\s+/g, " ").trim();
  const haystack = head ? `${head} — ${flat}` : flat;
  const lower = haystack.toLowerCase();
  const phrase = query.trim().toLowerCase();
  let at = phrase ? lower.indexOf(phrase) : -1;
  if (at < 0) {
    for (const token of tokens) {
      at = lower.indexOf(token);
      if (at >= 0) break;
    }
  }
  if (at < 0) return haystack.length > width ? `${haystack.slice(0, width).trim()} …` : haystack;
  const start = Math.max(0, at - Math.floor(width / 3));
  const end = Math.min(haystack.length, start + width);
  return `${start > 0 ? "… " : ""}${haystack.slice(start, end).trim()}${end < haystack.length ? " …" : ""}`;
}

/** 색인된 절에서 BM25로 찾는다. 점수가 같은 절은 점수 → 경로 → 절 순서로 고정한다 */
export function searchIndex(index: ObsidianIndex, query: string, limit = 5): ObsidianSearchHit[] {
  const terms = unique(tokenize(query));
  if (terms.length === 0 || index.chunks.length === 0) return [];
  const total = index.chunks.length;
  const scores = new Map<number, number>();

  for (const term of terms) {
    const posting = index.postings.get(term);
    if (!posting) continue;
    const df = posting.size;
    const idf = Math.log(1 + (total - df + 0.5) / (df + 0.5));
    for (const [at, tf] of posting) {
      const len = index.lengths[at] || 1;
      const norm = index.avgLength > 0 ? len / index.avgLength : 1;
      const score = idf * ((tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * norm)));
      scores.set(at, (scores.get(at) ?? 0) + score);
    }
  }

  const ranked: [number, number][] = [...scores.entries()]
    .filter(([, score]) => score > 0)
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const pa = index.chunks[a[0]].path;
      const pb = index.chunks[b[0]].path;
      if (pa !== pb) return pa < pb ? -1 : 1;
      return a[0] - b[0];
    })
    .slice(0, Math.max(0, limit));

  return ranked.map(([at, score]) => {
    const chunk = index.chunks[at];
    return {
      path: chunk.path,
      title: chunk.title,
      heading: chunk.heading,
      score: Math.round(score * 1000) / 1000,
      snippet: makeSnippet(chunk.text, chunk.heading, terms, query),
      urls: chunk.urls,
    };
  });
}

/**
 * 볼트 노트들에서 질문과 가장 가까운 절을 찾는다. 외부 DB·임베딩이 없는 결정적 BM25 검색.
 * `docs`는 `{ path, markdown }` 목록(파일 읽기는 부르는 쪽이 한다).
 */
export function searchObsidianNotes(query: string, docs: readonly ObsidianDoc[], limit = 5): ObsidianSearchHit[] {
  return searchIndex(buildObsidianIndex(docs), query, limit);
}

/** 검증 근거로 쓸 한 덩어리 — 가장 가까운 절 하나와 그 안의 원문 주소 */
export function groundingChunk(query: string, docs: readonly ObsidianDoc[]): ObsidianSearchHit | null {
  return searchObsidianNotes(query, docs, 1)[0] ?? null;
}
