import type {
  PolymarketHolderNote,
  PolymarketHolderPosition,
} from "@/lib/polymarket/types";

/**
 * 실제 포지션을 들고 있는 사람들의 코멘트.
 *
 * Gamma comments API에 `holders_only=true&get_positions=true`를 붙이면, 코멘트를 쓴
 * 사람이 그 사건에서 어떤 토큰을 얼마나 들고 있는지(profile.positions) 같이 온다.
 * 여기서는 이 질문의 Yes/No 토큰을 들고 있는 코멘트만 골라, 많이 건 순서로 보여 준다.
 * 글은 손대지 않고 그대로 인용한다. 요약하거나 평가를 붙이지 않는다.
 *
 * positionSize는 USDC 6자리 소수로 온다(6434781532 → 6,434.78주).
 */

type RawPosition = { tokenId?: unknown; positionSize?: unknown };

type RawComment = {
  id?: unknown;
  body?: unknown;
  createdAt?: unknown;
  reactionCount?: unknown;
  profile?: {
    name?: unknown;
    pseudonym?: unknown;
    positions?: unknown;
  };
};

const SHARE_DECIMALS = 1e6;
const MIN_BODY = 20;
const MAX_BODY = 260;

function sharesOf(raw: unknown): number {
  const n = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round((n / SHARE_DECIMALS) * 100) / 100;
}

function cleanBody(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const text = raw.replace(/\s+/g, " ").trim();
  return text.length > MAX_BODY ? `${text.slice(0, MAX_BODY - 1).trimEnd()}…` : text;
}

function authorOf(comment: RawComment): string {
  const name = typeof comment.profile?.name === "string" ? comment.profile.name.trim() : "";
  if (name) return name;
  const pseudonym = typeof comment.profile?.pseudonym === "string" ? comment.profile.pseudonym.trim() : "";
  return pseudonym || "anonymous";
}

export type HolderParseOptions = {
  yesTokenId: string;
  noTokenId: string | null;
  /** 이 질문의 현재 Yes 확률 — 달러 환산에 쓴다 */
  yesPrice: number | null;
  /** 코멘트가 달린 사건 페이지 */
  url: string;
  limit?: number;
};

export type HolderParseResult = {
  notes: PolymarketHolderNote[];
  holderCount: number;
  totalShares: number;
};

function positionOf(
  rawPositions: unknown,
  options: HolderParseOptions,
): { position: PolymarketHolderPosition; shares: number } | null {
  if (!Array.isArray(rawPositions)) return null;
  let yes = 0;
  let no = 0;
  for (const row of rawPositions) {
    if (!row || typeof row !== "object") continue;
    const pos = row as RawPosition;
    const tokenId = typeof pos.tokenId === "string" ? pos.tokenId : "";
    const shares = sharesOf(pos.positionSize);
    if (shares <= 0) continue;
    if (tokenId === options.yesTokenId) yes += shares;
    else if (options.noTokenId && tokenId === options.noTokenId) no += shares;
  }
  if (yes <= 0 && no <= 0) return null;

  const side: PolymarketHolderPosition["side"] = yes >= no ? "yes" : "no";
  const price = options.yesPrice;
  const usd =
    price == null
      ? null
      : Math.round(yes * price + no * (1 - price));
  return {
    position: { side, shares: Math.round((yes + no) * 100) / 100, usd },
    shares: yes + no,
  };
}

/** Gamma comments 응답 → 화면에 올릴 보유자 코멘트 */
export function parseHolderComments(json: unknown, options: HolderParseOptions): HolderParseResult {
  const rows: unknown[] = Array.isArray(json) ? json : [];
  const limit = options.limit ?? 3;

  const held: Array<{ note: PolymarketHolderNote; shares: number; usd: number }> = [];
  let holderCount = 0;
  let totalShares = 0;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const comment = row as RawComment;
    const found = positionOf(comment.profile?.positions, options);
    if (!found) continue;
    // 글 길이와 상관없이 「이 질문에 돈을 건 사람」으로 센다
    holderCount += 1;
    totalShares += found.shares;
    const body = cleanBody(comment.body);
    if (body.length < MIN_BODY) continue;
    const id = typeof comment.id === "string" ? comment.id : String(comment.id ?? "");
    const at = typeof comment.createdAt === "string" ? comment.createdAt : "";
    if (!id || !Number.isFinite(Date.parse(at))) continue;
    held.push({
      note: {
        id,
        body,
        author: authorOf(comment),
        at,
        reactions: typeof comment.reactionCount === "number" ? comment.reactionCount : 0,
        position: found.position,
        url: options.url,
      },
      shares: found.shares,
      usd: found.position.usd ?? 0,
    });
  }

  // 이 질문 쪽에 많이 건 사람 → 반응이 많은 사람 순. 짧은 글만 있는 사람은 위에서 걸러졌다.
  held.sort((a, b) => (b.usd - a.usd) || (b.note.reactions - a.note.reactions) || (Date.parse(b.note.at) - Date.parse(a.note.at)));

  return {
    notes: held.slice(0, limit).map((row) => row.note),
    holderCount,
    totalShares: Math.round(totalShares * 100) / 100,
  };
}
