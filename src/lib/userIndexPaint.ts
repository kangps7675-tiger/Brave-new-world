/**
 * 형광펜 칠하기 — 저장된 따옴표를 본문 글자 위에 다시 올린다.
 *
 * 본문을 다시 그리지 않고(React가 그린 DOM을 그대로 두고) 글자 노드만 감싼다.
 * 그래야 사건 파일이 열릴 때마다 내용을 복제하거나, 읽던 스크롤이 튀지 않는다.
 *
 * 순서
 *  1. 이전에 그린 표시(`mark[data-cv-index-id]`)를 글자로 되돌린다
 *  2. 문단 목록을 만들고, 각 항목의 저장된 자리(블록 번호·따옴표·몇 번째)를 찾는다
 *  3. 찾은 자리를 `<mark>`로 감싼다
 * 찾지 못한 항목은 아무것도 하지 않는다 — 형광펜이 사라지는 대신 원문은 그대로 남는다.
 */

import { INDEX_COLOR_FILL, type IndexEntry } from "@/lib/userIndexStore";
import { locateQuote } from "@/lib/userIndexAnchor";

/** 형광펜을 그을 수 있는 문단 상자 — 이 목록이 저장할 때와 복원할 때 같아야 번호가 맞는다 */
export const INDEX_BLOCK_SELECTOR =
  "p, li, blockquote, dd, dt, figcaption, h1, h2, h3, h4, h5, td, th";

export function collectBlocks(root: HTMLElement): HTMLElement[] {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>(INDEX_BLOCK_SELECTOR));
  return nodes.filter((node) => {
    if (node.closest("[data-cv-index-ignore]")) return false;
    return (node.textContent ?? "").trim().length > 0;
  });
}

/** 선택이 걸친 문단의 번호 — 없으면 -1 */
export function blockIndexOf(root: HTMLElement, node: Node | null): number {
  if (!node) return -1;
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  const block = element?.closest<HTMLElement>(INDEX_BLOCK_SELECTOR) ?? null;
  if (!block) return -1;
  return collectBlocks(root).indexOf(block);
}

/** 문단 안에서 선택이 차지하는 글자 자리 */
export function offsetsInBlock(block: HTMLElement, range: Range): { start: number; end: number } | null {
  if (!block.contains(range.startContainer) || !block.contains(range.endContainer)) return null;
  const measure = (container: Node, offset: number): number => {
    const probe = document.createRange();
    probe.selectNodeContents(block);
    try {
      probe.setEnd(container, offset);
    } catch {
      return -1;
    }
    return probe.toString().length;
  };
  const start = measure(range.startContainer, range.startOffset);
  const end = measure(range.endContainer, range.endOffset);
  if (start < 0 || end < 0 || end <= start) return null;
  return { start, end };
}

/** 이전에 그린 형광펜을 글자로 되돌린다 — 다시 칠하기 전에 부른다 */
export function clearIndexMarks(root: HTMLElement): void {
  const marks = Array.from(root.querySelectorAll<HTMLElement>("mark[data-cv-index-id]"));
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  }
}

/** 글자 노드를 훑어 [start,end)를 감쌀 수 있는 조각들을 모은다 */
function textNodesIn(block: HTMLElement): Text[] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      (node.textContent ?? "").length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
  });
  const out: Text[] = [];
  let node = walker.nextNode();
  while (node) {
    out.push(node as Text);
    node = walker.nextNode();
  }
  return out;
}

/**
 * 문단 안 [start,end)를 mark 하나로 감싼다.
 * 선택이 여러 글자 노드에 걸치면 첫 노드부터 차례로 잘라 하나의 Range로 묶는다.
 */
export function wrapRange(
  block: HTMLElement,
  start: number,
  end: number,
  entry: Pick<IndexEntry, "id" | "color">,
): HTMLElement | null {
  const nodes = textNodesIn(block);
  if (nodes.length === 0) return null;
  let consumed = 0;
  let first: { node: Text; offset: number } | null = null;
  let last: { node: Text; offset: number } | null = null;
  for (const node of nodes) {
    const length = node.textContent?.length ?? 0;
    const nodeStart = consumed;
    const nodeEnd = consumed + length;
    if (!first && start < nodeEnd) first = { node, offset: Math.max(0, start - nodeStart) };
    if (end <= nodeEnd) {
      last = { node, offset: Math.max(0, end - nodeStart) };
      break;
    }
    consumed = nodeEnd;
  }
  if (!first || !last) return null;

  const range = document.createRange();
  try {
    range.setStart(first.node, Math.min(first.offset, first.node.textContent?.length ?? 0));
    range.setEnd(last.node, Math.min(last.offset, last.node.textContent?.length ?? 0));
  } catch {
    return null;
  }
  if (range.collapsed) return null;

  const mark = document.createElement("mark");
  mark.setAttribute("data-cv-index-id", entry.id);
  mark.setAttribute("data-cv-index-color", entry.color ?? "yellow");
  if (entry.color) {
    mark.style.background = INDEX_COLOR_FILL[entry.color];
    mark.style.color = "inherit";
    mark.style.padding = "0";
    mark.style.borderRadius = "2px";
  }
  mark.style.cursor = "pointer";
  try {
    range.surroundContents(mark);
  } catch {
    // 문단 경계를 넘는 선택(여러 상자)은 감싸지 못한다 — 원문을 건드리지 않고 넘어간다
    return null;
  }
  return mark;
}

/**
 * 이 문서에 달린 형광펜을 본문에 칠한다. 칠한 개수를 돌려준다.
 * 같은 문단에 여러 개가 겹치면 나중 것이 안쪽에 들어가는데, 그대로 둔다(글자는 그대로다).
 */
export function paintHighlights(root: HTMLElement, entries: readonly IndexEntry[]): number {
  clearIndexMarks(root);
  if (entries.length === 0) return 0;
  const blocks = collectBlocks(root);
  if (blocks.length === 0) return 0;
  const texts = blocks.map((block) => block.textContent ?? "");
  let painted = 0;
  // 뒤에서부터 칠한다 — 앞쪽을 감싸면 뒤쪽 글자 노드 참조가 바뀐다
  const targets: { block: number; start: number; end: number; entry: IndexEntry }[] = [];
  for (const entry of entries) {
    const at = locateQuote(texts, entry.quote, entry.anchor);
    if (!at) continue;
    targets.push({ ...at, entry });
  }
  targets.sort((a, b) => b.block - a.block || b.start - a.start);
  for (const target of targets) {
    const block = blocks[target.block];
    if (!block) continue;
    const mark = wrapRange(block, target.start, target.end, target.entry);
    if (mark) painted += 1;
  }
  return painted;
}

/** 누른 형광펜의 id — 상위로 거슬러 올라가며 찾는다 */
export function indexIdFromNode(node: Node | null): string | null {
  const element = node?.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node?.parentElement ?? null;
  const mark = element?.closest<HTMLElement>("mark[data-cv-index-id]") ?? null;
  return mark?.getAttribute("data-cv-index-id") ?? null;
}
