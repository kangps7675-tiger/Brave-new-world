/**
 * 연례 보고서 노트 — 싱크탱크가 해마다 내는 보고서를 노트 한 장으로 정리한 정적 자료.
 *
 * 열 때마다 AI가 요약하지 않는다. 보고서마다 사람이 원문 PDF를 읽고 쓴 줄을 이 파일에 박아 둔다.
 * 줄마다 원문 PDF 쪽수를 달고, 인용은 짧게(15낱말 이하) 원문 그대로 적는다.
 * 인용이 원문에 실제로 있는지는 `scripts/verify-annual-report-quotes.py`가 PDF에서 대조한다.
 */

/** 줄의 성격. 관측은 보고서가 적은 사실·설문 결과, 주장은 발행 기관의 견해·해석, 한계는 보고서가 밝힌 범위 */
export type AnnualNoteKind = "observation" | "claim" | "limit";

/** 노트가 놓이는 묶음 */
export type AnnualNoteSection = "results" | "outlook" | "change" | "stance" | "limits";

export type AnnualReportNote = {
  id: string;
  section: AnnualNoteSection;
  kind: AnnualNoteKind;
  /** 내용을 한 줄로 말하는 제목. 보고서 제목이 아니라 보고서가 말한 것이다 */
  headline: string;
  /** 풀어 쓴 요약. 한두 문장 */
  summary: string;
  /** 원문 인용(영어, 15낱말 이하). 형광펜 칠할 대목은 `**…**`로 감싼다. 없으면 생략 */
  quote?: string;
  /** 인용과 요약의 근거가 되는 PDF 쪽(1부터, PDF 뷰어 기준) */
  pdfPage: number;
  /** 「30초 핵심」에 남길지 */
  core?: boolean;
};

export type ContingencyTier = "I" | "II" | "III";
export type ContingencyLevel = "high" | "moderate" | "low";

export type AnnualContingency = {
  id: string;
  tier: ContingencyTier;
  likelihood: ContingencyLevel;
  impact: ContingencyLevel;
  /** 우리가 줄여 쓴 이름. 보고서 문장을 옮긴 것이 아니다 */
  labelKo: string;
  pdfPage: number;
  /**
   * 지난해판 30건에서의 등급. null이면 지난해 30건에 없었다(신규). 지난해판을 안 받은 보고서는 생략한다.
   * 두 보고서의 등급 표를 맞댄 값이고, 보고서가 직접 적은 순위 변화가 아니다.
   */
  prevTier?: ContingencyTier | null;
  /** 지난해판에서 이 건이 적힌 PDF 쪽(지난해판 기준). 30건에 없었으면 「기타 우려」 쪽이거나 생략 */
  prevPdfPage?: number;
  /**
   * 지도에서 보기용 지역 중심 좌표. 사건이 일어난 정확한 지점이 아니라 우리가 고른 근사값이다.
   * 장소가 없는 건(AI 사이버공격·대형 테러)은 비운다.
   */
  geo?: { lat: number; lng: number };
};

/** 지난해판 대비 */
export type AnnualReportPrevious = {
  label: string;
  pdfUrl: string;
  pdfPages: number;
  checkedOn: string;
  /** 올해 30건에서 빠진 건 */
  dropped: { labelKo: string; prevTier: ContingencyTier; prevPdfPage: number }[];
};

export type AnnualReportMethodStep = {
  when: string;
  text: string;
  pdfPage: number;
};

/** 보고서가 나오는 주기 갈래. annual = 연례 보고서, feature = 기획 보고서(수시로 나오는 단행 보고서). 비우면 annual */
export type ReportCadence = "annual" | "feature";

export type AnnualReport = {
  id: string;
  /** 「연례·기획보고서」 안의 두 갈래 중 어디에 놓이나. 비우면 annual */
  cadence?: ReportCadence;
  /** 발행 기관 이름 (처음 한 번 풀어 쓴다) */
  org: string;
  /** 발행 부서 */
  unit: string;
  titleEn: string;
  titleKo: string;
  /** 발행일(YYYY-MM-DD). 공식 발표일을 못 찾은 것은 파일 날짜·승인일 같은 근사값이다 */
  publishedOn: string;
  /** 발행 시점 설명. 공식 발표일을 모르면 모른다고 적는다 */
  publishedNote: string;
  /** 보고서 안내 페이지 */
  reportUrl: string;
  /** 원문 PDF 주소 */
  pdfUrl: string;
  /** 노트를 원문과 대조해 확인한 날 */
  checkedOn: string;
  /** 원문 PDF의 전체 쪽수 */
  pdfPages: number;
  /** 한 줄 안내 — 선반 카드에 쓴다 */
  cardLine: string;
  method: AnnualReportMethodStep[];
  /** 평가 기준 정의(영향·가능성) */
  definitions: { label: string; text: string }[];
  notes: AnnualReportNote[];
  /** 3×3 격자에 놓을 건. 격자가 없는 보고서는 빈 배열로 두면 격자와 지난해판 표가 빠진다 */
  contingencies: AnnualContingency[];
  previous?: AnnualReportPrevious;
  /** 조사 방법 칸 제목. 비우면 「누가 어떻게 조사했나」 */
  methodTitle?: string;
  /** 누가 낸 글인지 밝히는 한 줄. 정부·기관이 직접 낸 평가면 기관 한쪽의 판단이라고 적는다 */
  authorNote?: string;
  /** 창 맨 아래 문구의 뒷부분. 비우면 설문 보고서용 문구가 나온다 */
  footerNote?: string;
};
