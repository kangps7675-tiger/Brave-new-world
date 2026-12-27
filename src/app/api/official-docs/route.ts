import { and, desc, eq, gte, inArray, isNull, like, lte, or, sql } from "drizzle-orm";
import { DPRK_GIST_EN, DPRK_GIST_KO, isKrBlockedDprkUrl } from "@/lib/dprkMedia";
import { isDefensePhotoBlocked } from "@/lib/officialDocs/defensePhotoPolicy";
import { NextResponse } from "next/server";
import { getDb, isD1Unavailable } from "@/db";
import { officialDocFeed, officialDocPoll } from "@/db/schema";
import { isApiStubMode } from "@/lib/apiStubMode";
import { isValidIssuerId } from "@/data/officialDocs";
import { buildFeedStatus } from "@/lib/officialDocs/health";
import { fileDisplayAllowed, isRenderedFileType } from "@/lib/officialDocs/capture";
import { CURATED_DOC_FEED } from "@/lib/officialDocs/curatedDocs";
import { DEFAULT_DOC_ROWS, MAX_DOC_DAYS, MAX_DOC_ROWS, STANDING_DOC_KIND_LIST } from "@/lib/officialDocs/docWindows";
import { serverDocTranslator, translateTitlesOnRead } from "@/lib/officialDocs/translateOnRead";
import { isPublishableStoredDoc } from "@/lib/officialDocs/federalRegister";
import { partyStatementOf } from "@/lib/officialDocs/partyStatements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 갈래(kind) 이름 — `gazette`는 관보 원문을 가리키는 우리 쪽 이름(법령 문서) */
const DOC_KINDS = new Set([
  "factsheet", "joint-statement", "readout", "statement", "press-release", "remarks", "treaty", "gazette",
]);

/**
 * D1이 없는 환경(Vercel) 안내 문구.
 *
 * 빈 배열을 그대로 내보내면 화면은 「문서 없음」으로 읽는다. 그건 거짓이다 —
 * 우리가 못 읽은 것이다. 그래서 같은 빈 목록이라도 이유를 응답에 실어 보낸다.
 */
const DB_UNAVAILABLE_NOTE =
  "공식 문서 저장소(D1)가 연결되지 않은 환경입니다 — 문서가 없다는 뜻이 아니라 읽지 못했습니다.";

/** 이 프로세스에서 D1 없음 경고를 한 번만 남긴다(요청마다 찍으면 로그만 쌓인다) */
let dbMissingWarned = false;
function warnD1MissingOnce(): void {
  if (dbMissingWarned) return;
  dbMissingWarned = true;
  console.warn("[official-docs] D1 바인딩이 없다 — 빈 목록으로 응답한다(이 프로세스에서 한 번만 남긴다)");
}

/** URL 파라미터에서 갈래 목록을 읽는다 — 모르는 이름은 버리고, 비면 null(전체) */
function kindsParam(raw: string | null): string[] | null {
  if (!raw) return null;
  const kinds = raw
    .split(",")
    .map((k) => k.trim().toLowerCase())
    .filter((k) => DOC_KINDS.has(k));
  return kinds.length > 0 ? Array.from(new Set(kinds)) : null;
}

/**
 * GET /api/official-docs?issuer=us&days=30&kinds=treaty,joint-statement&limit=200
 * 각국 정부·기구가 새로 낸 성명·공동성명·팩트시트·회담 요약 목록(제목·링크·요약). cron 적재분(D1)을 읽기만 한다.
 * 원문 전체가 아니라 링크 목록이다. 테이블 미마이그레이션 시 빈 배열로 폴백.
 *
 * `days`는 최대 10년(3650일)까지 — 오래된 조약·관보를 오늘 사건의 배경으로 찾을 때 쓴다.
 * `kinds`로 갈래를 좁히면 10년 창에서도 드문 문서(조약 등)가 최근 문서 더미에 밀리지 않는다.
 *
 * `standing=1`은 「서 있는 규범」(조약·공동성명)을 **나이 제한 없이** 받는다. 유엔해양법협약(1982)·몽트뢰 협약(1936)·
 * 한미상호방위조약(1953)처럼 몇십 년 전에 맺어졌어도 오늘 사건의 배경이 되는 문서가 있어서다. `kinds`를 주지 않으면
 * 조약·공동성명으로 좁힌다(창이 없으면 최근 문서 더미에 섞여 사라진다).
 *
 * `q`는 상단 통합 검색창이 쓴다. 제목·번역제목·요약·태그·발행처를 부분 일치로 훑고, 이때는 날짜 창을 열지 않는다
 * — 몇십 년 전 조약이 「최근 30일」 창에 걸려 사라지면 검색이 거짓말을 한다.
 */
/** 내부 칸(R2 키·시도 횟수)은 빼고, 원본 파일을 열 수 있는지(우리 서버에서 직접 보여 줘도 되는 나라인지)만 알려 준다 */
function publicDoc(row: Record<string, unknown>): Record<string, unknown> {
  const { fileKey, fileTries, archiveTries, fileType, ...rest } = row;
  void fileTries;
  void archiveTries;
  // 교전국·당사자 발행처 문서는 판정을 확인(confirmed)으로 올리지 않는다 — 같은 라벨로 분리한다
  const party = partyStatementOf({ url: String(row.url ?? "") });
  // 북한 매체(조선중앙통신 등) — 국내 접속 차단. 요약·보관본·파일은 내보내지 않고 거리 두기 한 줄과 차단 표시만 싣는다(`dprkMedia.ts`)
  const krBlocked = isKrBlockedDprkUrl(String(row.url ?? ""));
  if (krBlocked) {
    return {
      ...rest,
      summary: DPRK_GIST_EN,
      summaryEn: DPRK_GIST_EN,
      summaryKo: DPRK_GIST_KO,
      archiveUrl: "",
      pdfUrl: "",
      mediaUrl: "",
      mediaType: "",
      mediaThumbUrl: "",
      fileAvailable: false,
      fileSaved: false,
      fileRendered: false,
      krBlocked: true,
      partyOnly: party !== null,
      partyVerdict: party ? party.verdict : null,
      partySide: party ? party.side : null,
    };
  }
  // 상업 이용이 허용된 6곳(미·일·대만·한국·노르웨이·러시아 mil.ru) 밖의 국방부·군 사진은 내보내지 않는다(`defensePhotoPolicy.ts`)
  const photoBlocked = isDefensePhotoBlocked(String(row.url ?? ""), String(row.mediaUrl ?? ""));
  return {
    ...rest,
    ...(photoBlocked ? { mediaUrl: "", mediaType: "", mediaThumbUrl: "", photoWithheld: true } : {}),
    fileAvailable: Boolean(fileKey) && fileDisplayAllowed(String(row.issuerId ?? "")),
    /** 우리 보관소에는 있는지(A) — fileAvailable과 별개다. 이용 조건 확인 전 나라의 문서도 화면에 사본이 있다고 밝힐 수 있게 */
    fileSaved: Boolean(fileKey),
    /** 기관이 올린 파일이 아니라 우리가 웹페이지를 PDF로 찍은 사본 */
    fileRendered: isRenderedFileType(fileType),
    partyOnly: party !== null,
    partyVerdict: party ? party.verdict : null,
    partySide: party ? party.side : null,
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const issuerRaw = url.searchParams.get("issuer");
  const issuer = issuerRaw && isValidIssuerId(issuerRaw) ? issuerRaw : null;
  const days = Math.min(MAX_DOC_DAYS, Math.max(1, Number(url.searchParams.get("days")) || 30));
  /**
   * `q` — 통합 검색창이 쓰는 제목·요약·태그 부분 일치. 있으면 날짜 창을 열지 않는다:
   * "유엔해양법협약"을 찾았는데 30일 창 때문에 1982년 문서가 빠지면 검색이 거짓말을 한다.
   */
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const standing = url.searchParams.get("standing") === "1";
  const kinds = kindsParam(url.searchParams.get("kinds")) ?? (standing ? [...STANDING_DOC_KIND_LIST] : null);
  const maxRows = Math.min(MAX_DOC_ROWS, Math.max(1, Number(url.searchParams.get("limit")) || DEFAULT_DOC_ROWS));
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  /**
   * 발행일이 아직 오지 않은 문서는 내보내지 않는다. 연방관보는 다음 호를 발행 전날 오후(미국 동부)에 먼저 싣기 때문에
   * 한국 시각으로 오늘인데 12-14자 문서가 목록 맨 위에 `NEW 12-14`로 앉는 일이 생긴다. 날짜가 오면 그때 보인다.
   * 날짜가 없는 문서(발행일 미상)는 이 상한에서 빼지 않는다.
   */
  const todayKst = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

  if (isApiStubMode()) return NextResponse.json({ docs: [], stub: true });

  // ?status=1 — 피드별 마지막 수집 결과(어느 사이트가 막혔는지). 접속 확인을 PC 없이 하려는 용도.
  if (url.searchParams.get("status")) {
    try {
      const db = await getDb();
      const polls = await db.select().from(officialDocPoll).orderBy(desc(officialDocPoll.checkedAt));
      const stored = await db
        .select({ feed: officialDocFeed.feed, count: sql<number>`count(*)`, newestPublishedAt: sql<string | null>`max(${officialDocFeed.publishedAt})` })
        .from(officialDocFeed)
        .groupBy(officialDocFeed.feed);
      // 수집 성공 여부만이 아니라, 실제로 문서가 쌓이는지까지 겹쳐 본다(조용히 0건이 된 소스를 가려내려고)
      const health = buildFeedStatus(polls, stored);
      return NextResponse.json(
        {
          feeds: health.feeds,
          ok: polls.filter((f) => f.ok === 1).length,
          failed: polls.filter((f) => f.ok !== 1).length,
          counts: health.counts,
          needsAttention: health.needsAttention.map((f) => ({ feed: f.feed, health: f.health, reason: f.reason, error: f.error })),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (e) {
      if (isD1Unavailable(e)) {
        warnD1MissingOnce();
        return NextResponse.json(
          { feeds: [], ok: 0, failed: 0, counts: {}, needsAttention: [], dbUnavailable: true, note: DB_UNAVAILABLE_NOTE },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json({ feeds: [], ok: 0, failed: 0, counts: {}, needsAttention: [] });
    }
  }

  try {
    const db = await getDb();
    // 서 있는 규범(standing=1)은 나이로 자르지 않는다 — 몇십 년 전 조약도 오늘 사건의 배경이다
    const filters = standing || q ? [] : [gte(officialDocFeed.publishedAt, since)];
    if (q) {
      const needle = `%${q.replace(/[%_]/g, "")}%`;
      const matched = or(
        like(officialDocFeed.title, needle),
        like(officialDocFeed.titleKo, needle),
        like(officialDocFeed.summary, needle),
        like(officialDocFeed.tags, needle),
        like(officialDocFeed.agency, needle),
      );
      if (matched) filters.push(matched);
    }
    const notFuture = or(isNull(officialDocFeed.publishedAt), lte(officialDocFeed.publishedAt, todayKst));
    if (notFuture) filters.push(notFuture);
    if (issuer) filters.push(eq(officialDocFeed.issuerId, issuer));
    if (kinds) filters.push(inArray(officialDocFeed.kind, kinds));
    const where = filters.length > 0 ? and(...filters) : undefined;

    /** 전체 칸을 읽다 실패하면(0044 이전 DB) 옛 칸만 읽는다 — 번역이 없어도 문서 목록은 계속 나와야 한다 */
    const selectRows = async (cond: ReturnType<typeof and>, limit: number): Promise<Array<Record<string, unknown>>> => {
      try {
        return await db.select().from(officialDocFeed).where(cond).orderBy(desc(officialDocFeed.publishedAt)).limit(limit);
      } catch (e) {
        // D1이 없는 환경에서는 옛 칸으로 다시 읽어도 똑같이 실패한다 — 한 번 더 찍지 않고 그대로 올린다
        if (isD1Unavailable(e)) throw e;
        console.error("[official-docs] 전체 칸 조회 실패, 옛 칸으로 재시도:", e instanceof Error ? e.message : e);
        return await db
          .select({
            id: officialDocFeed.id, issuerId: officialDocFeed.issuerId, kind: officialDocFeed.kind, weight: officialDocFeed.weight,
            title: officialDocFeed.title, url: officialDocFeed.url, publishedAt: officialDocFeed.publishedAt, summary: officialDocFeed.summary,
            tags: officialDocFeed.tags, feed: officialDocFeed.feed, agency: officialDocFeed.agency, ingestedAt: officialDocFeed.ingestedAt,
          })
          .from(officialDocFeed)
          .where(cond)
          .orderBy(desc(officialDocFeed.publishedAt))
          .limit(limit);
      }
    };

    let rows = await selectRows(where, maxRows);
    if (standing) {
      /**
       * 손으로 고른 과거 조약(0047)은 날짜순 상한(maxRows)에 밀려 빠지지 않게 따로 더한다.
       * 조약은 해마다 쌓이는데 상한을 넘으면 가장 오래된 문서(유엔해양법협약·몽트뢰 협약…)부터 사라지기 때문이다.
       * 걸러 낸 갈래·발행처(issuer·kinds)는 이 목록에도 그대로 적용한다.
       */
      const curatedFilters = [eq(officialDocFeed.feed, CURATED_DOC_FEED)];
      if (issuer) curatedFilters.push(eq(officialDocFeed.issuerId, issuer));
      if (kinds) curatedFilters.push(inArray(officialDocFeed.kind, kinds));
      const curated = await selectRows(and(...curatedFilters), MAX_DOC_ROWS);
      const seen = new Set(rows.map((r) => String(r.id)));
      rows = [...rows, ...curated.filter((r) => !seen.has(String(r.id)))].sort((a, b) =>
        String(b.publishedAt ?? "").localeCompare(String(a.publishedAt ?? "")),
      );
    }
    /**
     * 규칙을 고치기 전에 적재된 관보 잡음 행(DFARS 정보수집·직무 승계·안전수역 등)은 DB에 남아 있다.
     * 같은 판정을 읽는 쪽에서도 걸어 두어야 화면·메일 어디에도 올라오지 않는다. 손으로 고른 문서(feed=curated)는 건드리지 않는다.
     */
    rows = rows.filter(
      (r) =>
        String(r.feed ?? "") === CURATED_DOC_FEED ||
        isPublishableStoredDoc({ url: String(r.url ?? ""), title: String(r.title ?? ""), summary: String(r.summary ?? "") }),
    );
    /**
     * 아직 제목 번역이 없는 문서(워커가 손대기 전 새 문서, 또는 gtx가 막혀 비어 있던 문서)는
     * 제목만 그 자리에서 채운다. 워커가 요약까지 채우는 본 경로이고, 이건 화면이 영어 제목으로 남지 않게 하는
     * 보조 경로다. 키가 없으면 아무것도 하지 않고 원문 제목을 그대로 둔다.
     */
    rows = await translateTitlesOnRead(rows, {
      translator: serverDocTranslator(),
      save: async (id, t) => {
        await db.update(officialDocFeed).set({ titleKo: t.titleKo, titleEn: t.titleEn }).where(eq(officialDocFeed.id, id));
      },
      log: (message) => console.warn(`[official-docs] ${message}`),
    });
    return NextResponse.json(
      { docs: rows.map(publicDoc), fetchedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800" } },
    );
  } catch (e) {
    // 빈 목록으로 숨기되 원인은 남긴다(런타임 로그). ?debug=1이면 응답에도 에러 문구를 싣는다.
    const message = e instanceof Error ? e.message : String(e);
    // D1이 붙지 않은 환경 — 요청마다 같은 실패가 반복되므로 error 대신 안내 플래그로 넘긴다
    if (isD1Unavailable(e)) {
      warnD1MissingOnce();
      return NextResponse.json(
        {
          docs: [],
          fetchedAt: new Date().toISOString(),
          dbUnavailable: true,
          note: DB_UNAVAILABLE_NOTE,
          ...(url.searchParams.get("debug") ? { error: message } : {}),
        },
        { status: 200, headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } },
      );
    }
    console.error("[official-docs] 조회 실패:", message);
    return NextResponse.json(
      { docs: [], fetchedAt: new Date().toISOString(), ...(url.searchParams.get("debug") ? { error: message } : {}) },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } },
    );
  }
}
