import { describe, expect, it } from "vitest";
import { LEADERS } from "./leadership";
import {
  KEY_ENVOYS,
  KEY_ENVOYS_AS_OF,
  KEY_ENVOY_FRONT_LABEL,
  KEY_ENVOY_KIND_LABEL,
  KEY_ENVOY_SIDE_LABEL,
} from "./keyEnvoys";

/**
 * 비공식 특사·핵심 협상 창구 시드의 회귀 가드.
 *
 * 손으로 채운 공개 자료라 틀리는 방식이 정해져 있다: 출처 URL이나 기준일을 빠뜨리거나,
 * 공식 직함과 협상 역할을 뭉개거나, 가치판단 문구를 섞거나, 같은 id를 두 번 넣는 것.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HTTP = /^https?:\/\//;

/** 주관적 레이블·단정·AI 상투어. 자료 값에는 쓰지 않는다 */
const BANNED = [
  "친러",
  "친미",
  "매파",
  "비둘기",
  "영웅",
  "배신",
  "꼭두각시",
  "극적인",
  "충격적인",
  "확실히",
  "명백히",
  "틀림없이",
  "clearly",
  "obviously",
  "proves",
  "definitely",
  "seamless",
  "delve",
  "pivotal",
  "testament",
];

function textValues(envoy: (typeof KEY_ENVOYS)[number]): string[] {
  return [
    envoy.nameKo,
    envoy.nameEn,
    envoy.officialTitleKo,
    envoy.officialTitleEn,
    envoy.negotiationRoleKo,
    envoy.negotiationRoleEn,
    envoy.noteKo ?? "",
    envoy.noteEn ?? "",
    ...envoy.aliases,
    ...envoy.sources.flatMap((source) => [source.outlet, source.title]),
  ].filter((value) => value.length > 0);
}

describe("특사 시드", () => {
  it("기준일이 YYYY-MM-DD다", () => {
    expect(KEY_ENVOYS_AS_OF).toMatch(DATE);
  });

  it("id가 겹치지 않는다", () => {
    expect(new Set(KEY_ENVOYS.map((envoy) => envoy.id)).size).toBe(KEY_ENVOYS.length);
  });

  it("미국 측 대표 창구로 위트코프와 쿠슈너를 넣었다", () => {
    const witkoff = KEY_ENVOYS.find((envoy) => envoy.id === "witkoff");
    const kushner = KEY_ENVOYS.find((envoy) => envoy.id === "kushner");
    expect(witkoff).toBeTruthy();
    expect(kushner).toBeTruthy();
    expect(witkoff!.kind).toBe("official");
    expect(kushner!.kind).toBe("unofficial");
    expect(kushner!.officialTitleKo).toContain("공식 정부 직함 없음");
    expect(witkoff!.officialTitleKo).toContain("평화 임무 특사");
  });

  it("모든 항목에 공식 직함과 협상 역할을 따로 적었다", () => {
    for (const envoy of KEY_ENVOYS) {
      expect(envoy.officialTitleKo.length, envoy.id).toBeGreaterThan(4);
      expect(envoy.officialTitleEn.length, envoy.id).toBeGreaterThan(4);
      expect(envoy.negotiationRoleKo.length, envoy.id).toBeGreaterThan(20);
      expect(envoy.negotiationRoleEn.length, envoy.id).toBeGreaterThan(20);
      expect(envoy.negotiationRoleKo, envoy.id).not.toBe(envoy.officialTitleKo);
      expect(envoy.negotiationRoleEn, envoy.id).not.toBe(envoy.officialTitleEn);
    }
  });

  it("쪽과 전선·종류 라벨이 시드 값과 맞는다", () => {
    for (const envoy of KEY_ENVOYS) {
      expect(KEY_ENVOY_KIND_LABEL[envoy.kind], envoy.id).toBeTruthy();
      expect(KEY_ENVOY_SIDE_LABEL[envoy.side], envoy.id).toBeTruthy();
      expect(envoy.fronts.length, envoy.id).toBeGreaterThan(0);
      for (const front of envoy.fronts) expect(KEY_ENVOY_FRONT_LABEL[front], envoy.id).toBeTruthy();
    }
  });

  it("항목마다 asOf와 출처 URL(http/https)을 두 곳 이상 붙였다", () => {
    for (const envoy of KEY_ENVOYS) {
      expect(envoy.asOf, envoy.id).toMatch(DATE);
      expect(envoy.asOf <= KEY_ENVOYS_AS_OF, envoy.id).toBe(true);
      expect(envoy.sources.length, envoy.id).toBeGreaterThanOrEqual(2);
      for (const source of envoy.sources) {
        expect(source.url, envoy.id).toMatch(HTTP);
        expect(source.url, envoy.id).not.toContain("example.com");
        expect(source.date, envoy.id).toMatch(DATE);
        expect(source.outlet.trim().length, envoy.id).toBeGreaterThan(1);
        expect(source.title.trim().length, envoy.id).toBeGreaterThan(3);
      }
    }
  });

  it("찾을 영·한 이름을 하나 이상 넣었다", () => {
    for (const envoy of KEY_ENVOYS) {
      expect(envoy.aliases.length, envoy.id).toBeGreaterThan(0);
      for (const alias of envoy.aliases) expect(alias.trim().length, envoy.id).toBeGreaterThan(1);
      const hasKo = envoy.aliases.some((alias) => /[가-힣]/.test(alias));
      const hasEn = envoy.aliases.some((alias) => /[A-Za-z]/.test(alias));
      expect(hasKo, envoy.id).toBe(true);
      expect(hasEn, envoy.id).toBe(true);
    }
  });

  it("영어 칸에 한글이 새지 않고 한국어 칸에 영어 문장을 넣지 않았다", () => {
    for (const envoy of KEY_ENVOYS) {
      for (const value of [envoy.nameEn, envoy.officialTitleEn, envoy.negotiationRoleEn, envoy.noteEn ?? ""]) {
        expect(value, envoy.id).not.toMatch(/[가-힣]/);
      }
      for (const value of [envoy.nameKo, envoy.officialTitleKo, envoy.negotiationRoleKo, envoy.noteKo ?? ""]) {
        if (value) expect(value, envoy.id).toMatch(/[가-힣]/);
      }
    }
  });

  it("조직도에 있는 사람이면 leaderId가 실제 카드를 가리킨다", () => {
    for (const envoy of KEY_ENVOYS) {
      if (!envoy.leaderId) continue;
      expect(LEADERS.some((leader) => leader.id === envoy.leaderId), envoy.id).toBe(true);
    }
  });

  it("가치판단·단정·상투어를 쓰지 않는다", () => {
    for (const envoy of KEY_ENVOYS) {
      for (const value of textValues(envoy)) {
        const lower = value.toLowerCase();
        for (const word of BANNED) {
          expect(lower.includes(word.toLowerCase()), `${envoy.id}: ${word} in ${value}`).toBe(false);
        }
        expect(value, envoy.id).not.toContain("—");
        expect(value, envoy.id).not.toContain("통해");
        expect(value, envoy.id).not.toContain("에 있어서");
        expect(value, envoy.id).not.toContain("되어집");
      }
    }
  });
});
