/* 테스트 전용 값 — 실제 VIINA 파일로 만든 요약을 줄여 옮겼다 */
/** 작성 환경에서 실제 VIINA 2022~2026 파일로 만든 요약(2026-12-11 기준)을 줄여 옮긴 값 */
export const SUMMARY_FIXTURE = {
  version: 1,
  source: "VIINA",
  license: "ODbL-1.0",
  dataThrough: "2026-12-11",
  firstDate: "2022-02-24",
  periods: {
    all: {
      from: "2022-02-24",
      to: "2026-12-11",
      total: 433722,
      byGroup: { ground: 55477, drone: 26214, fire: 130353, other: 221678 },
      reports: 611474,
      harmMentions: 95880,
      mapped: 341666,
    },
    week: {
      from: "2026-12-05",
      to: "2026-12-11",
      total: 652,
      byGroup: { ground: 104, drone: 102, fire: 104, other: 342 },
      reports: 784,
      harmMentions: 347,
      mapped: 566,
      prev: { from: "2026-11-28", to: "2026-12-04", total: 925, byGroup: { ground: 173, drone: 165, fire: 127, other: 460 }, reports: 1209 },
      topRegions: [
        { name: "Kiev City", count: 133, prevCount: 260 },
        { name: "Zaporizhzhya", count: 97, prevCount: 82 },
        { name: "Dnipropetrovs'k", count: 51, prevCount: 77 },
        { name: "Donets'k", count: 40, prevCount: 75 },
        { name: "Crimea", count: 38, prevCount: 25 },
      ],
    },
    day: {
      from: "2026-12-11",
      to: "2026-12-11",
      total: 48,
      byGroup: { ground: 5, drone: 6, fire: 12, other: 25 },
      reports: 56,
      harmMentions: 32,
      mapped: 40,
      prev: { from: "2026-12-10", to: "2026-12-10", total: 119, byGroup: { ground: 18, drone: 22, fire: 12, other: 67 }, reports: 145 },
      topRegions: [{ name: "Kiev City", count: 18, prevCount: 28 }],
    },
  },
};
