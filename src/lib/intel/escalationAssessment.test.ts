import { describe, expect, it } from "vitest";
import {
  assessEscalation,
  bodyForTiering,
  escalationAxisText,
  intelSignalsFromCrossAxes,
  type EscalationAssessment,
} from "@/lib/intel/escalationAssessment";

function assess(title: string, body?: string) {
  return assessEscalation({ title, body });
}

function nuclear(a: EscalationAssessment) {
  return a.kind === "nuclear";
}

/* ── 핵·전략 오탐 차단 ───────────────────────────────────────── */

describe("핵·전략 — 붙이면 안 되는 글", () => {
  it("원자력 발전 확대 계획은 핵 등급이 아니다", () => {
    const a = assess("정부, 원자력 발전 확대 계획 발표");
    expect(nuclear(a)).toBe(false);
    expect(a.level).toBe(1);
  });

  it("평화적 핵에너지 협력은 핵 등급이 아니다", () => {
    const a = assess("한국-미국, 평화적 핵에너지 협력 확대");
    expect(nuclear(a)).toBe(false);
  });

  it("JCPOA 회고 기사는 핵 등급이 아니다", () => {
    const a = assess("이란 핵합의(JCPOA) 2015년 체결 회고", "당시 핵무기 개발 우려가 컸다.");
    expect(nuclear(a)).toBe(false);
  });

  it("비핵화 협상 재개는 핵 등급이 아니다", () => {
    const a = assess("비핵화 2단계 협상 재개");
    expect(nuclear(a)).toBe(false);
  });

  it("핵추진잠수함 진수식은 핵무기 등급이 아니다", () => {
    const a = assess("한국, 핵추진잠수함 진수식 개최");
    expect(nuclear(a)).toBe(false);
  });

  it("원전 정상 가동 확인은 시설 단계가 아니다", () => {
    const a = assess("IAEA, 자포리자 원전 정상 가동 확인");
    expect(nuclear(a)).toBe(false);
  });

  it("핵연료 재처리 시설 준공 소식은 교전·사찰 중단이 아니면 핵 등급이 아니다", () => {
    const a = assess("원자력연, 재처리 시설 준공");
    expect(nuclear(a)).toBe(false);
  });
});

describe("핵·전략 — 3단계 판별", () => {
  it("핵무기 사용 경고는 수사 단계", () => {
    const a = assess("북한 김정은, 핵무기 사용 경고");
    expect(a.kind).toBe("nuclear");
    expect(a.nuclearStage).toBe("rhetoric");
    expect(a.level).toBe(1);
    expect(a.label.ko).toBe("핵·전략 · 수사");
    expect(a.label.en).toBe("Nuclear/Strategic · Rhetoric");
  });

  it("핵무기 개발 지속 보도는 수사 단계", () => {
    const a = assess("이란, 핵무기 개발 계속");
    expect(a.nuclearStage).toBe("rhetoric");
  });

  it("원전 포격·정전은 시설 단계", () => {
    const a = assess("자포리자 원전 포격으로 정전");
    expect(a.nuclearStage).toBe("facility");
    expect(a.level).toBe(2);
  });

  it("IAEA 사찰 중단은 시설 단계", () => {
    const a = assess("IAEA, 이란 핵시설 사찰 중단");
    expect(a.nuclearStage).toBe("facility");
  });

  it("ICBM 발사는 시설/훈련 단계", () => {
    const a = assess("북한, ICBM 발사");
    expect(a.nuclearStage).toBe("facility");
  });

  it("ICBM 시험 발사는 시설/훈련 단계", () => {
    const a = assess("북한, ICBM 시험 발사");
    expect(a.nuclearStage).toBe("facility");
    expect(a.label.ko).toBe("핵·전략 · 시설/훈련");
  });

  it("핵전력 훈련은 시설/훈련 단계", () => {
    const a = assess("러시아, 핵전력 훈련 실시");
    expect(a.nuclearStage).toBe("facility");
  });

  it("핵교리 개정 서명은 시설/훈련 단계", () => {
    const a = assess("러시아, 핵교리 개정 서명");
    expect(a.nuclearStage).toBe("facility");
  });

  it("핵실험 실시는 시설/훈련 단계", () => {
    const a = assess("북한, 핵실험 실시");
    expect(a.nuclearStage).toBe("facility");
  });

  it("핵탄두 TEL 분산 배치는 태세 변화", () => {
    const a = assess("북한, 핵탄두 TEL 분산 배치");
    expect(a.nuclearStage).toBe("posture");
    expect(a.level).toBe(3);
  });

  it("핵무기 배치는 태세 변화", () => {
    const a = assess("미국, 유럽에 핵무기 배치 확대");
    expect(a.nuclearStage).toBe("posture");
  });

  it("전술핵 배치는 태세 변화", () => {
    const a = assess("러시아, 벨라루스에 전술핵 배치 확대");
    expect(a.nuclearStage).toBe("posture");
  });

  it("핵 사용 준비 발언만으로는 태세 변화로 올리지 않는다", () => {
    const a = assessEscalation({
      title: "북한, 핵무기 사용 준비 언급",
      signals: { heat: "hit", sea: "hit", network: "hit" },
    });
    expect(a.nuclearStage).toBe("rhetoric");
    expect(a.physicalLit).toBe(3);
  });

  it("핵실험장 폐쇄 합의는 낮은 단계로 남긴다", () => {
    const a = assess("북한, 핵실험장 폐쇄 합의");
    expect(a.kind).toBe("nuclear");
    expect(a.nuclearStage).toBe("rhetoric");
    expect(a.level).toBe(1);
  });

  it("핵시설 주변 교전은 시설 단계", () => {
    const a = assess("자포리자 원전 주변 교전 격화");
    expect(a.nuclearStage).toBe("facility");
  });
});

/* ── 일반 미사일·드론은 핵이 아니다 ─────────────────────────── */

describe("일반 미사일·드론 — 두개골을 붙이지 않는다", () => {
  it("일반 탄도미사일 공습은 일반 국지 교전", () => {
    const a = assess("러시아, 키이우에 탄도미사일 공습");
    expect(nuclear(a)).toBe(false);
    expect(a.tier).toBe("local");
    expect(a.level).toBe(2);
  });

  it("순항미사일 요격은 일반 국지 교전", () => {
    const a = assess("방공망, 순항미사일 요격");
    expect(nuclear(a)).toBe(false);
    expect(a.tier).toBe("local");
  });

  it("항만 미사일 타격은 일반 인프라·항로", () => {
    const a = assess("오데사 항만 미사일 타격");
    expect(nuclear(a)).toBe(false);
    expect(a.tier).toBe("infrastructure");
    expect(a.level).toBe(3);
  });

  it("일반 발전소 피격은 인프라·항로", () => {
    const a = assess("우크라이나 발전소 미사일 피격");
    expect(nuclear(a)).toBe(false);
    expect(a.tier).toBe("infrastructure");
  });

  it("원자력 발전소 피격은 핵 시설 단계", () => {
    const a = assess("자포리자 원자력 발전소 미사일 피격");
    expect(a.kind).toBe("nuclear");
    expect(a.nuclearStage).toBe("facility");
  });
});

/* ── 일반 확전 계단 ─────────────────────────────────────────── */

describe("일반 확전 계단 — 조심해야 하는 글", () => {
  it("발전소 복구 지원 회의는 1단계", () => {
    const a = assess("정부, 발전소 복구 지원 회의 개최");
    expect(a.tier).toBe("diplomatic");
    expect(a.level).toBe(1);
  });

  it("유조선 공격 비판 성명은 1단계", () => {
    const a = assess("외교부, 홍해 유조선 공격 비판 성명");
    expect(a.tier).toBe("diplomatic");
  });

  it("항로 안전 회의는 1단계", () => {
    const a = assess("한국-일본, 항로 안전 회의");
    expect(a.tier).toBe("diplomatic");
  });

  it("과거 송유관 사건 언급은 1단계", () => {
    const a = assess("관계자, 과거 송유관 사건 언급");
    expect(a.tier).toBe("diplomatic");
  });

  it("휴전 회담 속 포격 중단 촉구는 1단계", () => {
    const a = assess("휴전 회담 속 포격 중단 촉구");
    expect(a.tier).toBe("diplomatic");
  });

  it("전쟁 전망 보고서는 1단계", () => {
    const a = assess("연구원, 전쟁 전망 보고서 발간");
    expect(a.tier).toBe("diplomatic");
  });

  it("호르무즈 봉쇄 경고는 1단계", () => {
    const a = assess("이란, 호르무즈 해협 봉쇄 경고");
    expect(a.tier).toBe("diplomatic");
  });

  it("대만해협 봉쇄 훈련은 1단계", () => {
    const a = assess("중국, 대만해협 봉쇄 훈련");
    expect(a.tier).toBe("diplomatic");
  });

  it("대사관 폐쇄는 인프라 피해가 아니다", () => {
    const a = assess("이란, 주 이라크 대사관 폐쇄");
    expect(a.tier).toBe("diplomatic");
  });

  it("안전 회의는 1단계", () => {
    const a = assess("한국, 항로 안전 회의 개최");
    expect(a.tier).toBe("diplomatic");
  });
});

describe("일반 확전 계단 — 실제 행동", () => {
  it("홍해 화물선 피격은 3단계", () => {
    const a = assess("후티, 홍해 화물선 피격");
    expect(a.tier).toBe("infrastructure");
    expect(a.level).toBe(3);
  });

  it("호르무즈 해협 봉쇄는 3단계", () => {
    const a = assess("이란, 호르무즈 해협 봉쇄");
    expect(a.tier).toBe("infrastructure");
  });

  it("해협 상공 군용 드론 나포는 국지 교전", () => {
    const a = assess("이란, 호르무즈 해협 상공에서 미군 드론 나포");
    expect(a.tier).toBe("local");
  });

  it("항로 운항 중단은 3단계", () => {
    const a = assess("홍해 항로 운항 중단");
    expect(a.tier).toBe("infrastructure");
  });

  it("해저케이블 절단은 3단계", () => {
    const a = assess("발트해 해저케이블 절단");
    expect(a.tier).toBe("infrastructure");
  });

  it("영공 폐쇄는 3단계", () => {
    const a = assess("이란, 영공 폐쇄");
    expect(a.tier).toBe("infrastructure");
  });

  it("전선 포격·사망은 2단계", () => {
    const a = assess("우크라이나 전선에서 포격, 3명 사망");
    expect(a.tier).toBe("local");
    expect(a.level).toBe(2);
  });

  it("전선 드론 교전은 2단계", () => {
    const a = assess("전선 드론 교전 격화");
    expect(a.tier).toBe("local");
  });

  it("드론 격추는 2단계", () => {
    const a = assess("이스라엘, 레바논 드론 격추");
    expect(a.tier).toBe("local");
  });

  it("본문 배경에 항구가 스쳐도 제목이 성명이면 1단계", () => {
    const a = assess(
      "외교부, 해상 안전 협력 확대 발표",
      "홍해 항구에서 유조선이 폭격을 당한 것은 과거 일이다.",
    );
    expect(a.tier).toBe("diplomatic");
  });

  it("분석 글 본문의 교전 표현은 계단을 올리지 않는다", () => {
    const a = assess("싱크탱크 보고서 발간", "보고서는 지난달 전선에서 포격이 벌어졌다고 평가했다.");
    expect(a.tier).toBe("diplomatic");
  });

  it("타격 사건 표지가 있으면 제목에 대상이 없어도 2단계 아래로 내리지 않는다", () => {
    const a = assessEscalation({ title: "밤사이 상황", strike: true });
    expect(a.tier).toBe("local");
  });
});

/* ── 점등 축 ────────────────────────────────────────────────── */

describe("동시 점등 지표", () => {
  it("아무 신호가 없으면 보도 1축만 확인된 것으로 센다", () => {
    const a = assess("외교부 성명 발표");
    expect(a.lit).toBe(1);
    expect(a.checked).toBe(1);
    expect(a.unknown).toBe(4);
    expect(a.axes.map((row) => row.id)).toEqual(["report", "heat", "sea", "network", "quake"]);
  });

  it("확인된 축만 분모에 넣는다", () => {
    const a = assessEscalation({
      title: "홍해 화물선 피격",
      signals: { heat: "hit", sea: "clear", network: "unknown", quake: undefined },
    });
    expect(a.lit).toBe(2);
    expect(a.checked).toBe(3);
    expect(a.unknown).toBe(2);
    expect(a.physicalLit).toBe(1);
    expect(a.multiAxis).toBe(false);
  });

  it("물리 축 둘이 켜지면 다축 점등", () => {
    const a = assessEscalation({
      title: "홍해 화물선 피격",
      signals: { heat: "hit", sea: "hit" },
    });
    expect(a.multiAxis).toBe(true);
    expect(escalationAxisText(a.lit, a.checked, "ko")).toBe("3/3축");
    expect(escalationAxisText(a.lit, a.checked, "en")).toBe("3/3 axes");
  });

  it("3축 점등은 계단이 낮아도 배지 3단계", () => {
    const a = assessEscalation({
      title: "외교 회담 개최",
      signals: { heat: "hit", sea: "hit" },
    });
    expect(a.tier).toBe("diplomatic");
    expect(a.level).toBe(3);
  });

  it("2축 점등은 배지 2단계", () => {
    const a = assessEscalation({ title: "외교 회담 개최", signals: { heat: "hit" } });
    expect(a.level).toBe(2);
  });

  it("보도를 확인하지 못하면 0축으로 남긴다", () => {
    const a = assessEscalation({ title: "외교 회담 개최", reportConfirmed: false });
    expect(a.lit).toBe(0);
    expect(a.checked).toBe(0);
  });

  it("확인된 해상 신호가 붙은 선박 폭발은 3단계로 올린다", () => {
    const a = assessEscalation({
      title: "홍해에서 선박 폭발",
      signals: { sea: "hit" },
    });
    expect(a.tier).toBe("infrastructure");
  });

  it("성명에 해상 신호가 붙어도 3단계로 올리지 않는다", () => {
    const a = assessEscalation({
      title: "외교부, 홍해 선박 공격 비판 성명",
      signals: { sea: "hit" },
    });
    expect(a.tier).toBe("diplomatic");
  });

  it("축 이름은 한국어·영어로 함께 준다", () => {
    const a = assess("외교 회담");
    expect(a.label.ko).toBe("외교·수사");
    expect(a.label.en).toBe("Diplomatic · Legal");
    expect(a.basis.ko).toContain("확인 1/1축");
  });
});

/* ── 양피지 축 옮기기 ───────────────────────────────────────── */

describe("양피지 교차검증 축 옮기기", () => {
  it("해상 두 축 중 하나만 켜져도 해운 점등", () => {
    const states = intelSignalsFromCrossAxes([
      { id: "firms", state: "hit" },
      { id: "ukmto", state: "clear" },
      { id: "ais", state: "hit" },
      { id: "ioda", state: "unknown" },
      { id: "usgs", state: "clear" },
    ]);
    expect(states).toEqual({ heat: "hit", sea: "hit", quake: "clear", network: "unknown" });
  });

  it("범위 밖 축은 세지 않는다", () => {
    const states = intelSignalsFromCrossAxes([{ id: "notam", state: "hit", outOfScope: true }]);
    expect(states).toEqual({});
  });
});

describe("본문 읽기", () => {
  it("회고 문장은 걷어낸다", () => {
    const text = bodyForTiering("지난 2015년 체결 당시의 일이다. 오늘 전선에서 포격이 발생했다.");
    expect(text).not.toContain("2015");
    expect(text).toContain("포격");
  });
});

/* ── 우크라이나 공군·총참모부 텔레그램 실글 ──────────────────── */

/**
 * @kpszsu·@suspilnenews·@uniannet·@ukrpravda_news의 실제 글(2026-12-12 수집분).
 * 이 글들은 한국어·영어가 아니라 우크라이나어 약어(БпЛА, КАБ)로만 알린다.
 * 판정기가 이 약어를 못 읽어 "계단을 가를 표현이 없다"며 외교·수사로 떨어뜨린 것이 문제였다.
 */
describe("우크라이나어 공습 경보 — 외교·수사로 떨어지지 않는다", () => {
  const cases: Array<[string, string]> = [
    ["@kpszsu", "🏍 Реактивні БпЛА в напрямку Чорноморська та Лиманки/Одеси."],
    ["@kpszsu", "🏍 Реактивний БпЛА на сході Хмельниччини, курс на Хмельницький."],
    ["@kpszsu", "🚀КАБи на Донеччину та Запорізьку область."],
    ["@suspilnenews", "Російський БпЛА влучив у приватний будинок у Полтаві. На місці виникла пожежа."],
    ["@suspilnenews", "На Івано-Франківщині пролунав вибух, повідомляють кореспонденти Суспільного."],
    ["@ukrpravda_news", "Повітряні сили ЗСУ вранці зафіксували зліт чотирьох російських бомбардувальників Ту-22М3 та попередили про загрозу застосування ракет Х-22/32."],
    ["@uniannet", "Удар беспилотника по логистическим объектам врага в 112 км от линии боевого столкновения показал Сергей Бескрестнов."],
  ];

  it.each(cases)("%s: %s", (_channel, text) => {
    const a = assess(text);
    expect(a.tier).toBe("local");
    expect(a.level).toBeGreaterThanOrEqual(2);
    expect(a.basis.ko).not.toContain("계단을 가를 표현이 없어");
  });

  it("판정 근거에 우크라이나어 약어를 그대로 인용하지 않는다", () => {
    const a = assess("🏍 Реактивні БпЛА в напрямку Чорноморська");
    expect(a.basis.ko).toContain("무인기");
    expect(a.basis.ko).not.toMatch(/БпЛА|BpLA/);
    expect(a.basis.en).toContain("UAV");
  });

  it("러시아어 풀말도 한국어로 인용한다", () => {
    const a = assess("Удар беспилотника по логистическим объектам врага в 112 км от линии боевого столкновения");
    expect(a.tier).toBe("local");
    expect(a.basis.ko).not.toMatch(/беспилотник|Удар/);
    expect(a.basis.ko).toContain("무인기");
  });

  it("유도폭탄은 유도폭탄으로 인용한다", () => {
    const a = assess("🚀КАБи на Донеччину та Запорізьку область.");
    expect(a.basis.ko).toContain("유도폭탄");
    expect(a.basis.ko).not.toContain("КАБ");
  });

  it("영어·한국어로 된 제트 무인기 경보도 국지 교전", () => {
    expect(assess("Jet-powered UAV heading toward Odesa").tier).toBe("local");
    expect(assess("제트 UAV가 오데사로 접근 중").tier).toBe("local");
    expect(assess("샤헤드가 오데사로 향한다").tier).toBe("local");
  });

  it("말로만 한 위협은 여전히 1단계", () => {
    expect(assess("Russia warns of drone attacks on Ukrainian cities").tier).toBe("diplomatic");
    expect(assess("우크라이나, 동맹과 드론 지원 논의").tier).toBe("diplomatic");
  });
});

/* ── 스포츠·연예 기사의 clash는 교전이 아니다 (2026-12-13 크리켓 사례) ── */

describe("스포츠·연예 — 계단을 올리지 않는다", () => {
  const CRICKET =
    "IND vs SL: Virat Kohli's 53rd ODI ton lights up India-Sri Lanka clash";

  it("크리켓 기사의 clash는 국지 교전이 아니다", () => {
    const a = assess(CRICKET);
    expect(a.tier).not.toBe("local");
    expect(a.label.en).not.toBe("Local engagement");
    expect(a.basis.en).not.toContain("clash");
  });

  it("같은 clash라도 실제 국경 교전이면 국지 교전이다", () => {
    const a = assess("Clashes erupt along India-Pakistan border, two soldiers killed");
    expect(a.tier).toBe("local");
    expect(a.label.en).toBe("Local engagement");
  });
});
