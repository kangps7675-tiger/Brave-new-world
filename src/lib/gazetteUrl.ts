/**
 * 관보 원문 링크 정규화 — govinfo/GPO의 원문 파일(.txt·.htm)을 사람이 읽는 화면으로 올린다.
 *
 * 왜 필요한가: 연방관보(FR) 문서를 `govinfo.gov/content/pkg/FR-YYYY-MM-DD/txt/2025-16735.txt`
 * 같은 **원문 파일 주소**로 걸어 두면 브라우저가 서식 없는 글자 덩어리로 보여 준다.
 * 화면이 깨진 것처럼 보이지만 실제로는 정부가 올린 원문이 맞다. 그래서 두 가지를 한다.
 *  1. FR Doc No를 알면 `federalregister.gov/d/{docNo}`(정식 문서 화면)과,
 *     날짜까지 알면 `govinfo.gov/.../pdf/{docNo}.pdf`(관보 3단 PDF)로 올려 준다.
 *  2. 올릴 수 없는 텍스트 원문은 "깨진 페이지"가 아니라 **아카이브**라고 이름 붙인다.
 *
 * 없는 주소를 만들지 않는다. 날짜나 Doc No가 없으면 그 링크는 만들지 않고 원본을 그대로 둔다.
 */

const FEDERAL_REGISTER_HOST = "federalregister.gov";
const GOVINFO_HOSTS: ReadonlySet<string> = new Set(["govinfo.gov", "gpo.gov"]);

/**
 * FR Doc No — 현행 2025-16735, 정정본 C1-2025-16735, 구 형식 E9-12345.
 * 날짜(2025-08-15)를 Doc No로 잘못 읽지 않도록 두 번째 숫자 덩어리가 `-`로 이어지면 제외한다.
 */
const DOC_NO_SOURCE =
  "(?:[A-Z]\\d{1,2}-\\d{4}-\\d{1,6}|[A-Z]\\d{1,2}-\\d{1,6}|\\d{4}-(?!\\d{2}-)\\d{1,6})";
const DOC_NO_IN_TEXT = new RegExp(`\\b${DOC_NO_SOURCE}\\b`);
const DOC_NO_WHOLE = new RegExp(`^${DOC_NO_SOURCE}$`);

/** 패키지 이름에 박힌 발행일 — FR-2025-08-15 */
const FR_DATE_IN_TEXT = /FR-(\d{4}-\d{2}-\d{2})/i;

export type GazetteFormat = "pdf" | "html" | "text" | "web" | "other";

export type GazetteTarget = {
  /** 입력 주소(정규화 전) */
  sourceUrl: string;
  /** FR Doc No. 모르면 null */
  docNo: string | null;
  /** FR-YYYY-MM-DD의 발행일. 모르면 null */
  date: string | null;
  /** 원본이 어떤 형식이었나 */
  format: GazetteFormat;
  /** 정식 문서 화면 https://www.federalregister.gov/d/{docNo}. docNo가 없으면 null */
  webUrl: string | null;
  /** 관보 3단 PDF. 날짜와 Doc No가 모두 있을 때만 만든다 */
  pdfUrl: string | null;
  /** 화면이 실제로 걸 링크 — webUrl → pdfUrl → 원본 순서 */
  href: string;
  /** 원본이 텍스트 파일이고 더 나은 화면이 없어 아카이브로 남는 경우 */
  textArchive: boolean;
  /** 관보·정부기관 주소인가 — 텍스트 파일을 "정부 원문 아카이브"로 부를 수 있는지 */
  official: boolean;
  /** 원본 주소와 달라졌는가(사람이 읽는 화면으로 올라갔는가) */
  upgraded: boolean;
};

/** 정부·공공기관 도메인 — 텍스트 원문을 "정부 원문 아카이브"로 불러도 되는 곳 */
const OFFICIAL_HOST_SUFFIXES = [
  ".gov",
  ".mil",
  ".gov.uk",
  ".go.kr",
  ".gc.ca",
  ".gov.au",
  ".govt.nz",
  ".gouv.fr",
  ".bund.de",
  ".go.jp",
  ".gov.cn",
  ".europa.eu",
  ".un.org",
  ".nato.int",
  ".oecd.org",
  ".imf.org",
  ".worldbank.org",
  ".who.int",
];

function isOfficialHost(host: string): boolean {
  if (host === FEDERAL_REGISTER_HOST || GOVINFO_HOSTS.has(host)) return true;
  // `.gov.uk` 같은 두 단계 접미사는 꼭대기 도메인(gov.uk)도 같은 기관으로 본다
  return OFFICIAL_HOST_SUFFIXES.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
}

function parseHttpUrl(raw: string | null | undefined): URL | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url;
  } catch {
    return null;
  }
}

function bareHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

function formatOf(pathname: string): GazetteFormat {
  const lower = pathname.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".txt")) return "text";
  if (lower.endsWith(".htm") || lower.endsWith(".html")) return "html";
  if (/\/(d|documents)\//.test(lower)) return "web";
  return "other";
}

function lastSegment(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : "";
}

function stripExtension(name: string): string {
  return name.replace(/\.(pdf|txt|html?)$/i, "");
}

/** 주소 안의 FR Doc No. 여러 개면 마지막 것(파일 이름 쪽)을 쓴다. */
export function frDocNoFromUrl(raw: string | null | undefined): string | null {
  const url = parseHttpUrl(raw);
  if (!url) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const name = stripExtension(segments[i]);
    if (DOC_NO_WHOLE.test(name)) return name;
    const found = name.match(DOC_NO_IN_TEXT);
    if (found) return found[0];
  }
  const queryDocNo = url.searchParams.get("docno") ?? url.searchParams.get("document_number");
  return queryDocNo && DOC_NO_WHOLE.test(queryDocNo) ? queryDocNo : null;
}

/** 주소 안의 발행일 — `FR-YYYY-MM-DD` 패키지명 또는 federalregister.gov의 `/YYYY/MM/DD/` 경로. */
export function frDateFromUrl(raw: string | null | undefined): string | null {
  const url = parseHttpUrl(raw);
  if (!url) return null;
  const path = url.pathname;
  const pkg = path.match(FR_DATE_IN_TEXT);
  if (pkg) return pkg[1];
  if (bareHost(url) === FEDERAL_REGISTER_HOST) {
    // /documents/2025/08/15/… · /documents/full_text/text/2025/08/15/… 둘 다
    const dated = path.match(/\/(\d{4})\/(\d{2})\/(\d{2})\//);
    if (dated) return `${dated[1]}-${dated[2]}-${dated[3]}`;
  }
  return null;
}

export function isFederalRegisterUrl(raw: string | null | undefined): boolean {
  const url = parseHttpUrl(raw);
  return !!url && bareHost(url) === FEDERAL_REGISTER_HOST;
}

/** 정식 문서 화면 */
export function federalRegisterDocUrl(docNo: string): string {
  return `https://www.federalregister.gov/d/${docNo}`;
}

/** 관보 3단 PDF — 날짜를 모르면 만들 수 없다 */
export function federalRegisterPdfUrl(docNo: string, date: string): string {
  return `https://www.govinfo.gov/content/pkg/FR-${date}/pdf/${docNo}.pdf`;
}

/**
 * 관보·정부 원문 주소 하나를 화면에 걸 수 있는 형태로 바꾼다.
 *
 * 다루는 것
 *  - federalregister.gov 문서·전문 텍스트(`/documents/full_text/text/YYYY/MM/DD/{docNo}.txt`)
 *  - govinfo.gov · gpo.gov(fdsys) 패키지의 pdf/htm/txt
 *  - 그 밖의 `.txt` — 올릴 화면이 없으므로 "텍스트 아카이브"로 표시만 한다
 *
 * 그 밖의 주소는 null — 관보 링크도 텍스트 원문도 아니면 화면이 손대지 않는다.
 */
export function normalizeGazetteUrl(raw: string | null | undefined): GazetteTarget | null {
  const url = parseHttpUrl(raw);
  if (!url) return null;
  const host = bareHost(url);
  const format = formatOf(url.pathname);
  const onFederalRegister = host === FEDERAL_REGISTER_HOST;
  const onGovInfo = GOVINFO_HOSTS.has(host);

  // 관보·정부 원문 주소가 아니면 .txt만 다룬다 — 아무 웹 문서나 관보로 부르지 않는다.
  if (!onFederalRegister && !onGovInfo && format !== "text") return null;

  const onGazetteHost = onFederalRegister || onGovInfo;
  // 관보 주소에서만 Doc No를 읽는다 — 다른 사이트 파일 이름을 관보 문서번호로 오해하지 않게
  const docNo = onGazetteHost ? frDocNoFromUrl(url.toString()) : null;
  const date = onGazetteHost ? frDateFromUrl(url.toString()) : null;

  const webUrl = docNo ? federalRegisterDocUrl(docNo) : null;
  let pdfUrl = docNo && date ? federalRegisterPdfUrl(docNo, date) : null;

  // Doc No 없이 날짜만 있는 패키지(관보 한 호 전체)는 같은 호의 PDF로 형제 교체한다.
  if (!pdfUrl && !docNo && date && onGovInfo) {
    const path = url.pathname;
    const name = stripExtension(lastSegment(path));
    if (name) pdfUrl = `https://www.govinfo.gov/content/pkg/FR-${date}/pdf/${name}.pdf`;
  }

  const href = webUrl ?? pdfUrl ?? url.toString();
  const textArchive = format === "text" && !webUrl && !pdfUrl;
  const upgraded = href !== url.toString();

  return {
    sourceUrl: url.toString(),
    docNo,
    date,
    format,
    webUrl,
    pdfUrl,
    href,
    textArchive,
    official: isOfficialHost(host),
    upgraded,
  };
}

/** 화면에 쓸 링크 이름 */
export function gazetteLinkLabel(target: GazetteTarget, en: boolean): string {
  if (target.textArchive) {
    if (target.official) return en ? "Official Text Archive ↗" : "정부 원문 아카이브(텍스트) ↗";
    return en ? "Text file ↗" : "텍스트 파일 ↗";
  }
  if (target.href === target.webUrl) return en ? "Official gazette ↗" : "관보 원문 열기 ↗";
  if (target.pdfUrl && target.href === target.pdfUrl) return en ? "Gazette PDF ↗" : "관보 PDF 열기 ↗";
  return en ? "Open original ↗" : "원문 열기 ↗";
}

/** 링크 아래 한 줄 — 왜 이 주소인지, 서식이 없는 이유는 무엇인지 */
export function gazetteLinkNote(target: GazetteTarget, en: boolean): string | null {
  if (target.textArchive) {
    if (target.official) {
      return en
        ? "A plain-text file released by the government — it opens without formatting by design."
        : "정부가 올린 텍스트 원문 파일입니다 — 서식이 없는 것이 정상입니다.";
    }
    return en ? "A plain-text file — it opens without formatting." : "텍스트 파일입니다 — 서식 없이 열립니다.";
  }
  if (target.upgraded) {
    return en
      ? "Opens the clean official document view instead of the raw archive file."
      : "원문 파일 대신 정식 문서 화면으로 연결합니다.";
  }
  return null;
}
