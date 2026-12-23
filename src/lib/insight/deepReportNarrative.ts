import { josa } from "../koreanJosa";

/**
 * 심층 보고서 메일의 7단 줄글 — 사건 하나를 종이 보고서처럼 읽는 순서.
 *
 * 차례: 안내 상자 → 한 문단 요약 → 1. 무슨 일이 있었나 → 2. 독립 분석은 무엇이라고 하나 →
 * 3. 큰 그림에서 기관들이 갈리는 곳 → 4. 어디까지가 합의이고 어디부터가 쟁점인가 →
 * 5. 이 보고서를 쓴 쪽의 분석 → 6. 이 보고서의 한계 → 출처.
 *
 * 원칙
 *  - 받아 온 자료 밖의 사실·날짜·인물·수치를 만들지 않는다. 없는 자리는 비우고 그 사실을 적는다.
 *  - 보도는 "일어났다"가 아니라 "보도했다"로 쓴다. 공식 문서는 "발행처가 냈다"까지만 말한다.
 *  - 인용문은 기관이 공개한 요약에서 그대로 온 문장만 쓴다(서버가 이미 대조한 것). 본문을 읽은 척하지 않는다.
 *  - 기관이 갈리는지, 어느 쪽이 맞는지는 자료만으로 판단하지 않는다. 문장을 나란히 놓고 한계를 밝힌다.
 *  - 제목과 요약을 나열하지 않는다. 어떤 자료가 무엇을 말하고 무엇을 말하지 않는지, 어디서 원문을 봐야 하는지 풀어 쓴다.
 *  - 인용문은 원문 언어로 두고, 그 문장이 이 보고서에서 하는 일과 원문에서 확인할 지점을 앞뒤 문장에 적는다.
 *
 * 이 파일은 순수 함수만 둔다(네트워크·시각·환경 변수 없음). 시간은 부르는 쪽이 넘긴다.
 */

export type NarrativeLang = "ko" | "en";

export type NarrativeNews = {
  title: string;
  source: string;
  link: string;
  at: number;
  summary?: string;
};

export type NarrativeDoc = {
  title: string;
  issuer: string;
  kind: string;
  date: string;
  link: string;
  summary?: string;
};

/** 연구기관 글에서 확인된 인용 한 문장 — 글마다 둘까지 온다 */
export type NarrativeResearchQuote = {
  org: string;
  title: string;
  url: string;
  /** ISO 시각 */
  at: string;
  quote: string;
  /** 발행처가 붙인 글 요약 — 모델이 문장의 앞뒤 맥락을 읽는 재료다(인용문이 아니다) */
  summary?: string | null;
};

export type NarrativeResearch = {
  /** ok: 인용을 받았다, empty: 같은 사안을 다룬 기관 글이 모자란다, unavailable: 이번에 못 받았다 */
  state: "ok" | "empty" | "unavailable";
  quotes: readonly NarrativeResearchQuote[];
  /** 기관 한 곳의 글만 붙은 경우 — 교차 비교를 못 했다는 사실을 메일이 밝힌다 */
  singleOrg?: boolean;
};

export type NarrativeInput = {
  lang: NarrativeLang;
  categoryLabel: string;
  /** 기준일을 셀 시각(ms) — 한국시간으로 적는다 */
  now: number;
  /** "지난 7일" / "지난 72시간" / "the last 7 days" */
  windowLabel: string;
  windowDays: number | null;
  /** 72시간에 없어 7일로 넓혔는가 */
  widened: boolean;
  news: readonly NarrativeNews[];
  docs: readonly NarrativeDoc[];
  research: NarrativeResearch;
  /**
   * 자동 해설(모델 글)을 쓰지 못한 이유 — 규칙 조립으로 내려간 보고서는 그 사실을 5번 절에 적는다.
   * off: 이 배포에 모델이 없다, failed: 호출·점검이 실패했다
   */
  assist?: "off" | "failed";
};

export type NarrativeSection = {
  n: string;
  heading: string;
  paragraphs: string[];
};

export type NarrativeSource = {
  n: number;
  org: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  url: string;
  note: string;
  /** 연구기관 글에서 서버가 대조한 원문 문장 — 본문이 아니라 주석에 실린다 */
  quote?: string | null;
  /** 매체·발행처가 붙인 요약 원문 — 주석에 실린다 */
  summary?: string | null;
};

export type DeepNarrative = {
  notice: string;
  summaryHeading: string;
  summary: string;
  sections: NarrativeSection[];
  sourcesHeading: string;
  sources: NarrativeSource[];
  researchOrgs: number;
  researchQuotes: number;
};

const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Day = { ko: string; en: string; iso: string };

function kstDay(iso: string | number): Day {
  const ms = typeof iso === "number" ? iso : Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (!Number.isFinite(ms)) return { ko: "날짜 미상", en: "date unknown", iso: "" };
  const d = new Date(ms + 9 * 3_600_000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    ko: `${m}월 ${day}일`,
    en: `${MONTH_EN[m - 1]} ${day}`,
    iso: `${y}-${pad(m)}-${pad(day)}`,
  };
}

function kstStamp(now: number, lang: NarrativeLang): string {
  const d = kstDay(now);
  return lang === "ko" ? `${new Date(now + 9 * 3_600_000).getUTCFullYear()}년 ${d.ko}` : `${d.en}, ${new Date(now + 9 * 3_600_000).getUTCFullYear()}`;
}

/** 인용 번호와 출처 목록을 한 곳에서 매긴다 — 같은 주소는 한 번만 센다 */
function sourceLedger(lang: NarrativeLang) {
  const rows: NarrativeSource[] = [];
  const byUrl = new Map<string, number>();
  const note = {
    news: lang === "ko" ? "제목·요약만 확인" : "headline and summary only",
    doc: lang === "ko" ? "제목·요약만 확인" : "headline and summary only",
    research: lang === "ko" ? "요약에서 인용, 본문 미확인" : "quoted from summary; full text not read",
  };
  return {
    add(row: { org: string; title: string; date: string; url: string; note: string; quote?: string | null; summary?: string | null }): number {
      const seen = byUrl.get(row.url);
      if (seen) return seen;
      const n = rows.length + 1;
      byUrl.set(row.url, n);
      rows.push({ n, ...row });
      return n;
    },
    rows,
    note,
  };
}

/** 연구기관 인용문을 기관별로 묶는다 — 한 기관이 두 문장을 말해도 한 곳으로 센다 */
function byOrg(quotes: readonly NarrativeResearchQuote[]): { org: string; quotes: NarrativeResearchQuote[] }[] {
  const out: { org: string; quotes: NarrativeResearchQuote[] }[] = [];
  for (const q of quotes) {
    const row = out.find((r) => r.org === q.org);
    if (row) row.quotes.push(q);
    else out.push({ org: q.org, quotes: [q] });
  }
  return out;
}

function joinSentences(lines: readonly string[]): string {
  return lines.filter((line) => line.trim()).join(" ");
}

/** 1~6번 절의 제목 — 모든 보고서가 같은 차례를 쓴다 */
export function narrativeHeadings(lang: NarrativeLang): string[] {
  return lang === "ko"
    ? [
        "1. 무슨 일이 있었나",
        "2. 독립 분석은 무엇이라고 하나",
        "3. 큰 그림에서 기관들이 갈리는 곳",
        "4. 어디까지가 합의이고 어디부터가 쟁점인가",
        "5. 이 보고서를 쓴 쪽의 분석 (인용이 아니라 작성자의 추론)",
        "6. 이 보고서의 한계",
      ]
    : [
        "1. What happened",
        "2. What independent analysis says",
        "3. Where the institutes part ways on the bigger picture",
        "4. Where agreement ends and the dispute starts",
        "5. The writer's analysis (inference, not quotation)",
        "6. Limits of this report",
      ];
}

/** 회담 결과·합의로 읽어야 하는 공식 문서 갈래 — 그 자리에 참여한 국가·세력만 입장을 말할 수 있다 */
export const TALKS_DOC_KINDS: readonly string[] = ["readout", "joint-statement", "treaty"];

/**
 * 주석에 싣는 매체·발행처 요약의 길이.
 * 본문은 900자까지 받은 요약으로 해설하지만, 주석은 원문을 찾아갈 수 있을 만큼만 싣는다(메일 길이를 지킨다).
 */
export const NOTE_SUMMARY_CHARS = 600;

const KIND_LABEL: Record<string, { ko: string; en: string }> = {
  factsheet: { ko: "팩트시트", en: "fact sheet" },
  "joint-statement": { ko: "공동성명", en: "joint statement" },
  readout: { ko: "회담 요약", en: "readout" },
  statement: { ko: "성명", en: "statement" },
  "press-release": { ko: "보도자료", en: "press release" },
  remarks: { ko: "발언", en: "remarks" },
  treaty: { ko: "조약", en: "treaty" },
  gazette: { ko: "관보", en: "gazette" },
  report: { ko: "보고서", en: "report" },
  briefing: { ko: "조사 브리핑", en: "briefing" },
};

function kindLabel(kind: string, lang: NarrativeLang): string {
  return KIND_LABEL[kind]?.[lang] ?? (lang === "ko" ? "문서" : "document");
}

/**
 * 7단 줄글을 만든다.
 * 자료가 비면 그 자리에 "없다"고 적고, 다른 자료로 메우지 않는다.
 */
export function buildDeepNarrative(input: NarrativeInput): DeepNarrative {
  const { lang, news, docs, research } = input;
  const ko = lang === "ko";
  const orgs = byOrg(research.quotes);
  const quoteCount = research.quotes.length;
  const ledger = sourceLedger(lang);
  const headings = narrativeHeadings(lang);
  const labels = {
    summary: ko ? "한 문단 요약" : "Summary in one paragraph",
    sources: ko ? "주석 (원문 제목·문장 출처)" : "Notes (original headlines and sentences)",
  };

  /* ── 안내 상자 ─────────────────────────────────────────────── */
  const noticeParts: string[] = [];
  const materialKo = `원문 주소가 확인된 보도 ${news.length}건, 공식 문서 ${docs.length}건`;
  const materialEn = `${news.length} report${news.length === 1 ? "" : "s"} with a working link and ${docs.length} official document${docs.length === 1 ? "" : "s"}`;
  noticeParts.push(
    quoteCount > 0
      ? ko
        ? `이 보고서는 ${input.windowLabel} ${input.categoryLabel} 분야에서 ${materialKo}, 연구기관 ${orgs.length}곳이 남긴 인용문 ${quoteCount}개로 썼습니다.`
        : `This report was written from ${materialEn}, and ${quoteCount} quoted sentence${quoteCount === 1 ? "" : "s"} from ${orgs.length} research institute${orgs.length === 1 ? "" : "s"} in ${input.categoryLabel} over ${input.windowLabel}.`
      : ko
        ? `이 보고서는 ${input.windowLabel} ${input.categoryLabel} 분야에서 ${materialKo}으로 썼습니다.`
        : `This report was written from ${materialEn} in ${input.categoryLabel} over ${input.windowLabel}.`,
  );
  if (research.state === "unavailable") {
    noticeParts.push(ko ? "연구기관 글은 이번에 받아 오지 못해 독립 분석 자리가 비어 있습니다." : "Research institute feeds could not be read this time, so the independent analysis section is empty.");
  } else if (research.state === "empty") {
    noticeParts.push(
      ko
        ? "같은 사안을 다룬 연구기관 글이 서로 다른 두 곳 이상 모이지 않아 독립 분석 자리가 비어 있습니다."
        : "Fewer than two institutes wrote about the same matter, so the independent analysis section is empty.",
    );
  }
  noticeParts.push(
    ko
      ? "보도와 문서는 제목과 요약까지만 봤고 본문 전체를 읽지는 않았습니다."
      : "Headlines and summaries were read; full texts were not.",
  );
  if (quoteCount > 0) {
    noticeParts.push(
      ko
        ? "연구기관 인용문은 그 기관이 공개한 요약에서 문장 그대로 따왔고, 보내기 전에 원문 요약과 대조해 확인했습니다."
        : "Quoted sentences were taken word for word from summaries the institutes published and checked against those summaries before sending.",
    );
  }
  noticeParts.push(ko ? `기준일은 ${kstStamp(input.now, lang)}입니다.` : `The cut-off date is ${kstStamp(input.now, lang)}.`);

  /* ── 한 문단 요약 ──────────────────────────────────────────── */
  const summaryParts: string[] = [];
  const topNews = news[0];
  const topDoc = docs[0];
  if (topNews) {
    summaryParts.push(
      ko
        ? `가장 최근에 확인된 보도는 ${josa(topNews.source, "이/가")} ${kstDay(topNews.at).ko}에 낸 것입니다. 제목과 원문 요약은 아래 주석에 있습니다.`
        : `The most recent report with a working link is from ${topNews.source} on ${kstDay(topNews.at).en}. Its headline and original summary are in the notes below.`,
    );
  } else {
    summaryParts.push(
      ko
        ? `이 기간에 원문 주소가 확인된 보도는 없습니다.`
        : `No report with a working link came in this window.`,
    );
  }
  if (topDoc) {
    summaryParts.push(
      ko
        ? `공식 문서로는 ${josa(topDoc.issuer, "이/가")} ${kstDay(topDoc.date).ko}에 낸 ${kindLabel(topDoc.kind, lang)}가 있습니다.`
        : `Among official documents, ${topDoc.issuer} issued a ${kindLabel(topDoc.kind, lang)} on ${topDoc.date.slice(0, 10)}.`,
    );
  } else {
    summaryParts.push(ko ? "공식 문서는 이번에 확인된 것이 없습니다." : "No official document was confirmed this time.");
  }
  if (orgs.length >= 2 && quoteCount > 0) {
    summaryParts.push(
      ko
        ? `독립 기관 ${orgs.length}곳이 같은 사안을 다뤘고, 그 가운데 문장 ${quoteCount}개를 원문 그대로 아래 주석에 실었습니다.`
        : `${orgs.length} institutes covered the same matter; ${quoteCount} of their sentences are given word for word in the notes below.`,
    );
  } else if (research.state === "unavailable") {
    summaryParts.push(ko ? "연구기관 글은 이번에 받아 오지 못했습니다." : "Research institute feeds could not be read this time.");
  } else {
    summaryParts.push(
      ko
        ? "같은 사안을 다룬 독립 기관 글은 아직 붙이지 못했습니다."
        : "No independent institute piece on the same matter could be attached yet.",
    );
  }
  if (orgs.length >= 2) {
    summaryParts.push(
      ko
        ? "기관마다 다른 문장을 내놓았습니다. 어느 쪽이 더 맞는지는 이 보고서에서 판단하지 않습니다."
        : "The institutes put out different sentences. This report does not decide which is right.",
    );
  }

  /* ── 1. 무슨 일이 있었나 ───────────────────────────────────── */
  const happened: string[] = [];
  if (news.length > 0) {
    const days = news.map((item) => item.at).filter(Number.isFinite).sort((a, b) => a - b);
    const spanKo =
      days.length > 1 && kstDay(days[0]!).iso !== kstDay(days[days.length - 1]!).iso
        ? `${kstDay(days[0]!).ko}부터 ${kstDay(days[days.length - 1]!).ko}까지`
        : days.length > 0
          ? `${kstDay(days[days.length - 1]!).ko}에`
          : "";
    const spanEn =
      days.length > 1 && kstDay(days[0]!).iso !== kstDay(days[days.length - 1]!).iso
        ? `between ${kstDay(days[0]!).en} and ${kstDay(days[days.length - 1]!).en}`
        : days.length > 0
          ? `on ${kstDay(days[days.length - 1]!).en}`
          : "";
    happened.push(
      ko
        ? `이번 ${input.windowLabel} ${input.categoryLabel} 분야에서 원문 주소가 확인된 보도는 ${news.length}건입니다.${spanKo ? ` ${spanKo} 나왔고, 아래는 최근 것부터입니다.` : ""} 제목과 매체가 붙인 원문 요약은 아래 주석에 그대로 옮겼고, 여기서는 그 요약이 말하는 내용을 풀어 적습니다.`
        : `${news.length} report${news.length === 1 ? "" : "s"} with a working link came in for ${input.categoryLabel} over ${input.windowLabel}${spanEn ? `, dated ${spanEn}` : ""}. They are listed newest first. Each headline and the summary the outlet attached are given word for word in the notes below; this section states what those summaries say.`,
    );
    // 자료마다 "…가 보도했습니다"를 세우지 않고, 요약이 전한 속 내용을 한 문단으로 엮는다
    const substance: string[] = [];
    const bareNews: string[] = [];
    for (const item of news) {
      const summary = (item.summary ?? "").trim();
      const n = ledger.add({
        org: item.source,
        title: item.title,
        date: kstDay(item.at).iso,
        url: item.link,
        note: ledger.note.news,
        summary: summary.slice(0, NOTE_SUMMARY_CHARS) || null,
      });
      if (summary) substance.push(`${summary.replace(/[.。]\s*$/, "")} [${n}].`);
      else bareNews.push(`${item.source}[${n}]`);
    }
    if (substance.length > 0) {
      happened.push(
        ko
          ? `보도가 전한 속 내용은 이렇습니다. 매체가 붙인 요약에서 온 것이고, 기사 본문을 읽은 것은 아닙니다. ${substance.join(" ")}`
          : `What the reports carry is this. It comes from the summaries the outlets attached; the article texts were not read. ${substance.join(" ")}`,
      );
    }
    if (bareNews.length > 0) {
      happened.push(
        ko
          ? `요약이 붙지 않은 보도는 ${bareNews.join(", ")}입니다. 제목만 주석에 있고, 무엇을 전했는지는 원문에서 확인해야 합니다.`
          : `No summary came with ${bareNews.join(", ")}, so the notes hold only the headline. What they reported has to be read at the original.`,
      );
    }
  }
  if (docs.length > 0) {
    const substance: string[] = [];
    const bareDocs: string[] = [];
    for (const doc of docs) {
      const summary = (doc.summary ?? "").trim();
      const n = ledger.add({
        org: doc.issuer,
        title: doc.title,
        date: doc.date.slice(0, 10),
        url: doc.link,
        note: ledger.note.doc,
        summary: summary.slice(0, NOTE_SUMMARY_CHARS) || null,
      });
      if (summary) substance.push(`${summary.replace(/[.。]\s*$/, "")} [${n}].`);
      else bareDocs.push(ko ? `${doc.issuer}의 ${kindLabel(doc.kind, lang)}[${n}]` : `${doc.issuer} ${kindLabel(doc.kind, lang)}[${n}]`);
    }
    if (substance.length > 0) {
      happened.push(
        ko
          ? `문서가 밝힌 요지는 이렇습니다. 발행처가 붙인 요약에서 온 것입니다. ${substance.join(" ")}`
          : `What the documents state is this, taken from the summaries their issuers attached. ${substance.join(" ")}`,
      );
    }
    if (bareDocs.length > 0) {
      happened.push(
        ko
          ? `발행처가 붙인 요지를 받지 못한 문서는 ${bareDocs.join(", ")}입니다. 제목만 주석에 있고, 내용은 원문에서 확인해야 합니다.`
          : `No issuer summary came with ${bareDocs.join(", ")}, so the notes hold only the titles. What they state has to be read at the original.`,
      );
    }
    happened.push(
      ko
        ? "정부·국제기구 문서는 당사자가 자기 입장을 적은 글입니다. 무엇을 약속했고 무엇을 주장하는지는 이 문서들로 확인되지만, 약속이 지켜졌는지, 주장이 사실인지는 따로 확인해야 합니다."
        : "An official document is the issuer writing its own position. It shows what was promised and claimed; whether the promise was kept and the claim is true has to be checked separately.",
    );
    // 회담 결과·공동성명은 그 자리에 참여한 당사자의 말만 담는다 — 제3국의 반응을 문서에 기대어 쓰지 않는다
    const talks = docs.filter((doc) => TALKS_DOC_KINDS.includes(doc.kind));
    if (talks.length > 0) {
      const list = talks.map((doc) => `${doc.issuer}의 ${kindLabel(doc.kind, lang)}`).join(", ");
      happened.push(
        ko
          ? `${list}${josa(list, "은/는")} 회담 결과·합의 문서라, 그 자리에 참여한 나라와 세력의 말만 적혀 있습니다. 이 보고서는 문서에 이름이 있는 당사자까지만 쓰고, 참여하지 않은 나라의 입장은 문서에 없는 것으로 둡니다.`
          : `${list} ${talks.length === 1 ? "is a readout or agreement" : "are readouts or agreements"}, so ${talks.length === 1 ? "it carries" : "they carry"} only the words of the states and factions that took part. This report stays with the parties named in the document and treats the position of any other country as absent from it.`,
      );
    }
  }
  if (news.length === 0 && docs.length === 0) {
    happened.push(
      ko
        ? "이 기간에 원문 주소가 확인된 보도나 공식 문서가 없습니다."
        : "No report or official document with a working link came from this window. That means material is missing, not that nothing happened.",
    );
  } else {
    happened.push(
      ko
        ? "여기서 확인한 것은 어떤 보도와 문서가 나왔는지까지입니다. 제목과 요약에는 사건의 경위와 책임 소재가 빠지는 일이 많아, 그 부분은 원문과 후속 보도에서 이어서 봐야 합니다."
        : "What is confirmed here ends at which reports and documents came out. Headlines and summaries often leave out how an event unfolded and who is responsible, so that part has to be read in the original and in later reporting.",
    );
    happened.push(
      ko
        ? "적어 둔 것은 보도와 발표이고, 확인된 사실은 아닙니다. '일어났다'와 '일어났다고 전했다'를 구분해 읽어야 합니다."
        : "What is written here is reports and statements, not confirmed fact. “It happened” and “it was reported to have happened” are different sentences.",
    );
  }

  /* ── 2. 독립 분석은 무엇이라고 하나 ──────────────────────── */
  const analysis: string[] = [];
  if (orgs.length > 0) {
    // 기관마다 같은 짜임의 문장을 세우지 않고, 누가 언제 썼는지를 한 문장으로 묶는다
    const lines: string[] = [];
    for (const org of orgs.slice(0, 3)) {
      const first = org.quotes[0];
      if (!first) continue;
      const sameUrl = org.quotes.filter((q) => q.url === first.url);
      const n = ledger.add({
        org: first.org,
        title: first.title,
        date: kstDay(first.at).iso,
        url: first.url,
        note: ledger.note.research,
        quote: sameUrl.map((q) => q.quote).join(" "),
        // 글이 실어 온 요약이 있으면 주석에 함께 싣는다. 문장의 앞뒤 맥락이다
        summary: (sameUrl.find((q) => q.summary?.trim())?.summary ?? "").trim().slice(0, NOTE_SUMMARY_CHARS) || null,
      });
      lines.push(ko ? `${org.org}(${kstDay(first.at).ko})[${n}]` : `${org.org} (${kstDay(first.at).en})[${n}]`);
    }
    analysis.push(
      ko
        ? `이 사안을 다룬 연구기관은 ${lines.filter(Boolean).join(", ")}입니다. 각 기관이 남긴 문장은 주석에 원문 그대로 실었습니다.`
        : `The institutes that took up this matter are ${lines.filter(Boolean).join(", ")}. The sentences each left are given word for word in the notes.`,
    );
    analysis.push(
      ko
        ? "이 기관들의 글은 보도가 전한 내용을 독립 기관이 어떻게 받아들이는지 보여 줍니다. 원문 문장은 기관이 공개한 요약에서 그대로 따와 원문 언어로 아래 주석에 두었습니다. 문장이 무엇을 근거로 하는지와 글 전체의 논지는 주석의 원문 주소에서 이어서 읽어야 합니다."
        : "These pieces show how independent institutes take up what the reports said. The sentences are taken word for word from the summaries the institutes published and kept in their original language in the notes below, so what each rests on, and the argument around it, has to be read at the original linked there.",
    );
    if (orgs.length === 1) {
      analysis.push(
        ko
          ? "한 곳의 분석이므로 다른 기관과 교차 비교는 아직 못 했습니다."
          : "This is one institute's reading; no second institute is attached yet to compare it with.",
      );
    }
  } else if (research.state === "unavailable") {
    analysis.push(
      ko
        ? "연구기관 글을 이번에 받아 오지 못했습니다. 다음 보고서에서 다시 시도합니다."
        : "Research institute feeds could not be read this time. The next report will try again.",
    );
  } else {
    analysis.push(
      ko
        ? "이 분야에서 같은 사안을 다룬 연구기관 글이 서로 다른 두 곳 이상 모이지 않았습니다. 기관 한 곳만으로는 독립 분석이라 부르지 않습니다."
        : "Fewer than two research institutes wrote about the same matter in this field. One institute alone is not called independent analysis here.",
    );
  }

  /* ── 3. 큰 그림에서 기관들이 갈리는 곳 ────────────────────── */
  const divergence: string[] = [];
  if (orgs.length >= 2) {
    const listed = orgs.slice(0, 3);
    const orgList = listed
      .map((org) => {
        const first = org.quotes[0]!;
        return ko
          ? `${org.org}(${kstDay(first.at).ko})`
          : `${org.org} (${kstDay(first.at).en})`;
      })
      .join(ko ? ", " : ", ");
    divergence.push(
      ko
        ? `같은 사안을 다룬 기관은 ${orgList}입니다.`
        : `The institutes that covered the same matter are ${orgList}.`,
    );
    const days = listed.map((org) => Date.parse(org.quotes[0]!.at)).filter(Number.isFinite).sort((a, b) => a - b);
    if (days.length >= 2 && days[days.length - 1]! - days[0]! >= 86_400_000) {
      const span = Math.round((days[days.length - 1]! - days[0]!) / 86_400_000);
      divergence.push(
        ko
          ? `인용한 글의 날짜가 ${kstDay(days[0]!).ko}부터 ${kstDay(days[days.length - 1]!).ko}까지 ${span}일 차이입니다.`
          : `The quoted pieces are dated between ${kstDay(days[0]!).en} and ${kstDay(days[days.length - 1]!).en}, a ${span}-day spread.`,
      );
    }
    divergence.push(
      ko
        ? "기관이 갈리는지는 같은 질문에 서로 다른 답이 나올 때 드러납니다. 같은 사안을 어느 기관은 확인된 사실로, 다른 기관은 아직 확인되지 않은 주장으로 다루면 그 차이가 곧 쟁점입니다."
        : "A split shows up when two institutes answer the same question differently. When one treats something as established and another as an unconfirmed claim, that difference is the dispute.",
    );
    divergence.push(
      ko
        ? "기관들이 남긴 문장은 아래 주석에 그대로 실었습니다. 어느 기관이 무엇을 더 강조하는지, 결론이 어디서 갈리는지는 요약 문장만으로 단정하지 않습니다. 각 기관이 원문에서 붙인 근거를 비교해야 합니다."
        : "The sentences the institutes left are given in the notes below. Which institute stresses what, and where their conclusions part, is not decided from summary sentences alone. That needs the evidence each attached in the original.",
    );
  } else if (orgs.length === 1) {
    divergence.push(
      ko
        ? "이 사안을 다룬 기관이 한 곳뿐이라 기관 사이의 시각 차이를 비교할 수 없습니다. 한 곳의 분석이므로 다른 기관과 교차 비교는 아직 못 했고, 그 기관의 문장은 아래 주석에 실었습니다."
        : "Only one institute covered this matter, so there is no second view to compare. Its sentence is given in the notes below, and no cross-check against another institute has been done yet.",
    );
  } else {
    divergence.push(ko ? "비교할 독립 기관 글이 없습니다." : "There is no independent institute piece to compare.");
  }

  /* ── 4. 어디까지가 합의이고 어디부터가 쟁점인가 ───────────── */
  const agreement: string[] = [];
  let agreedMaterial: string;
  if (ko) {
    if (news.length > 0 && docs.length > 0) agreedMaterial = `원문으로 확인된 보도 ${news.length}건과 공식 문서 ${docs.length}건이 있었다는 데까지입니다.`;
    else if (news.length > 0) agreedMaterial = `원문으로 확인된 보도 ${news.length}건이 있었다는 데까지입니다.`;
    else if (docs.length > 0) agreedMaterial = `원문으로 확인된 공식 문서 ${docs.length}건이 있었다는 데까지입니다.`;
    else agreedMaterial = "원문으로 확인된 보도나 공식 문서가 아직 없다는 데까지입니다.";
  } else if (news.length > 0 && docs.length > 0) {
    agreedMaterial = `that ${news.length} report${news.length === 1 ? "" : "s"} and ${docs.length} official document${docs.length === 1 ? "" : "s"} with working links exist.`;
  } else if (news.length > 0) {
    agreedMaterial = `that ${news.length} report${news.length === 1 ? "" : "s"} with a working link ${news.length === 1 ? "exists" : "exist"}.`;
  } else if (docs.length > 0) {
    agreedMaterial = `that ${docs.length} official document${docs.length === 1 ? "" : "s"} with a working link ${docs.length === 1 ? "exists" : "exist"}.`;
  } else {
    agreedMaterial = "that no report or official document with a working link exists yet.";
  }
  agreement.push(ko ? `합의로 볼 수 있는 것은 ${agreedMaterial}` : `What can be called agreed is ${agreedMaterial}`);
  if (orgs.length >= 2) {
    agreement.push(
      ko
        ? `연구기관 ${orgs.length}곳이 같은 사안을 다뤘다는 점도 확인됩니다.`
        : `It is also confirmed that ${orgs.length} institutes covered the same matter.`,
    );
  }
  agreement.push(
    ko
      ? "쟁점은 그 보도가 말한 내용이 사실인지, 문서가 한 약속이 지켜졌는지입니다. 이 보고서는 그 부분을 확인하지 않았습니다."
      : "The dispute is whether what the reports said is true and whether the promises in the documents were kept. This report did not check that.",
  );
  agreement.push(
    ko
      ? "확인된 것과 주장에 머문 것을 나눠 두는 이유는, 다음 보도가 나왔을 때 무엇이 새로 확인됐는지 알아보기 위해서입니다."
      : "Confirmed material is kept apart from claims so that, when the next report comes, a reader can see which part actually moved.",
  );
  if (docs.length === 0) {
    agreement.push(ko ? "공식 문서가 없어 당사자 쪽 발표가 비어 있습니다." : "With no official document, the parties' own statements are missing.");
  }
  if (news.length === 0) {
    agreement.push(ko ? "보도가 없어 매체 쪽 확인이 비어 있습니다." : "With no report, the press side is missing.");
  }
  if (orgs.length === 1) {
    agreement.push(
      ko
        ? "기관 한 곳의 문장만으로는 해석이 갈리는 지점을 가릴 수 없습니다."
        : "One institute's sentence cannot show where interpretations divide.",
    );
  }

  /* ── 5. 이 보고서를 쓴 쪽의 분석 ──────────────────────────── */
  const inference: string[] = [];
  // 모델이 쓴 해설이 없는 보고서다. 무엇이 빠졌는지 먼저 밝히고, 자료에서 바로 읽히는 것만 적는다.
  inference.push(
    input.assist === "failed"
      ? ko
        ? "이번 메일은 첨부한 보도·공식 문서·연구기관 인용만 묶어 보냈습니다. 자동 해설을 만드는 호출이 실패해 이번에는 넣지 못했습니다."
        : "This email gathers the attached reports, official documents and research quotations only. The call that writes the automated reading failed, so none is included this time."
      : ko
        ? "이번 메일은 첨부한 보도·공식 문서·연구기관 인용만 묶어 보냈습니다. 자동 해설은 넣지 않았습니다."
        : "This email gathers the attached reports, official documents and research quotations only. No automated reading is added.",
  );
  if (orgs.length >= 2) {
    inference.push(
      ko
        ? `같은 사안을 다룬 독립 기관은 ${orgs.length}곳입니다. 각 기관의 문장은 아래 주석에 원문 그대로 실었으니, 어느 쪽이 더 맞는지는 원문을 견주어 판단할 몫입니다.`
        : `${orgs.length} independent institutes wrote on the same matter. Their sentences are given in the notes below, and which of them is closer to right is left to the originals.`,
    );
  } else if (orgs.length === 1) {
    inference.push(
      ko
        ? "독립 기관은 한 곳입니다. 다른 기관과 견줄 자료가 아직 없어 해석의 폭이 좁습니다."
        : "Only one independent institute is attached, so there is no second reading to weigh against it.",
    );
  } else {
    inference.push(
      ko
        ? "독립 기관 글이 붙지 않아 해석에 쓸 바깥 시선이 없습니다. 보도와 발표만으로는 사안의 무게를 가늠하기 어렵습니다."
        : "No independent institute piece is attached, so there is no outside reading to draw on. Reports and statements alone make the weight of the matter hard to judge.",
    );
  }
  if (docs.length === 0) {
    inference.push(
      ko
        ? "공식 문서가 비어 있어 당사자 발언을 원문으로 확인하는 일이 먼저입니다."
        : "With the official document slot empty, checking the parties' words in the original comes first.",
    );
  } else if (news.length > 0) {
    const newsLatest = Math.max(...news.map((item) => item.at).filter(Number.isFinite));
    const docLatest = Math.max(
      ...docs
        .map((doc) => Date.parse(doc.date.length <= 10 ? `${doc.date}T00:00:00Z` : doc.date))
        .filter(Number.isFinite),
    );
    if (Number.isFinite(newsLatest) && Number.isFinite(docLatest)) {
      inference.push(
        ko
          ? `보도는 ${kstDay(newsLatest).ko}까지, 문서는 ${kstDay(docLatest).ko}까지 나와 있습니다. 문서가 보도보다 뒤에 나왔다면 발표가 보도를 따라간 것으로, 앞섰다면 보도가 발표를 받아 쓴 것으로 읽힙니다. 다만 순서만으로 원인을 가릴 수는 없습니다.`
          : `The reports run to ${kstDay(newsLatest).en} and the documents to ${kstDay(docLatest).en}. A document issued after the reports reads as a response to them; one issued before reads as material the reports drew on. Order alone does not settle cause.`,
      );
    }
  }
  inference.push(
    ko
      ? "해석은 독자가 원문을 견주어 내리도록 남겨 두었습니다. 다음 보고서에 기관이 늘거나 문서가 후속 조치로 이어지면 근거가 달라집니다."
      : "The reading is left to the reader who compares the originals. It changes when another institute takes the matter up or a document is followed by action.",
  );

  /* ── 6. 이 보고서의 한계 ──────────────────────────────────── */
  const limits: string[] = [];
  limits.push(
    quoteCount > 0
      ? ko
        ? `이번 보고서의 근거는 보도 ${news.length}건, 공식 문서 ${docs.length}건, 연구기관 ${orgs.length}곳의 인용문 ${quoteCount}개입니다.`
        : `The material for this report is ${news.length} report${news.length === 1 ? "" : "s"}, ${docs.length} official document${docs.length === 1 ? "" : "s"}, and ${quoteCount} quoted sentence${quoteCount === 1 ? "" : "s"} from ${orgs.length} institute${orgs.length === 1 ? "" : "s"}.`
      : ko
        ? `이번 보고서의 근거는 보도 ${news.length}건과 공식 문서 ${docs.length}건입니다. 연구기관 인용문은 없습니다.`
        : `The material for this report is ${news.length} report${news.length === 1 ? "" : "s"} and ${docs.length} official document${docs.length === 1 ? "" : "s"}. There are no research institute quotations.`,
  );
  limits.push(
    ko
      ? "자료가 비는 기간이 있습니다. 빠진 자료는 그 일이 없었다는 뜻이 아닙니다."
      : "There are gaps in the material. Missing material does not mean nothing happened.",
  );
  if (quoteCount > 0) {
    limits.push(
      ko
        ? "주석의 원문 문장은 원문 언어 그대로 두었습니다. 뜻은 원문에서 마저 읽어야 하고, 본문은 그 문장을 옮겨 적지 않고 설명만 합니다."
        : "The sentences in the notes are kept in their original language. Their meaning has to be read at the original, and the body explains them without copying them.",
    );
  }
  limits.push(
    ko
      ? "연구기관 인용문은 피드가 준 요약에서만 따왔습니다. 글 전체를 읽고 고른 문장이 아닙니다."
      : "Institute quotations come only from the summaries in their feeds. They were not chosen after reading the whole piece.",
  );
  limits.push(
    ko
      ? "같은 사안으로 묶은 기관 글은 낱말이 겹치는 범위에서 골랐습니다. 같은 사건을 다룬다는 보장은 없습니다."
      : "Institute pieces were grouped by shared wording. That is not a guarantee they cover the same event.",
  );
  if (input.windowDays) {
    limits.push(
      ko
        ? `확인 창은 최근 ${input.windowDays}일입니다. 이 기간 밖의 소식은 넣지 않았습니다.`
        : `The window is the last ${input.windowDays} days. Nothing older was included.`,
    );
  } else if (input.widened) {
    limits.push(
      ko
        ? "최근 72시간에 이 분야 소식이 없어 지난 7일까지 넓혀서 봤습니다."
        : "There was nothing in this field over 72 hours, so the window was widened to the last 7 days.",
    );
  } else {
    limits.push(ko ? "확인 창은 최근 72시간입니다." : "The window is the last 72 hours.");
  }
  limits.push(
    ko
      ? "한 곳만 보도한 내용은 확인으로 세지 않았습니다. 이 메일은 확인 등급을 매기지 않고, 무엇을 근거로 봤는지만 적습니다."
      : "A claim reported by a single outlet is not counted as confirmed. This email does not grade claims; it lists what it looked at.",
  );
  const paragraphs = [happened, analysis, divergence, agreement, inference, limits];
  const sections: NarrativeSection[] = headings.map((heading, i) => ({
    n: String(i + 1),
    heading,
    paragraphs: paragraphs[i] ?? [],
  }));

  return {
    notice: joinSentences(noticeParts),
    summaryHeading: labels.summary,
    summary: joinSentences(summaryParts),
    sections,
    sourcesHeading: labels.sources,
    sources: ledger.rows,
    researchOrgs: orgs.length,
    researchQuotes: quoteCount,
  };
}
