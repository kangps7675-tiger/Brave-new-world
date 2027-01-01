import { describe, expect, it } from "vitest";
import {
  GOV_COMMAND_CLASS_META,
  classifyGovCommandAircraft,
  govCommandRoleBadge,
  govCommandShortLabel,
  type GovCommandClass,
} from "./govCommandAircraft";

describe("classifyGovCommandAircraft — 기종 분류", () => {
  it("E-4B 는 국가공중작전센터기(commandPost)로 분류한다", () => {
    const c = classifyGovCommandAircraft({ type: "E4B", callsign: "NCHO01" });
    expect(c?.class).toBe("e4b_nightwatch");
    expect(c?.commandPost).toBe(true);
    expect(c?.role).toBe("airborne_command_post");
    expect(c?.confidence).toBe("model");
    expect(c?.label).toBe("E-4B Nightwatch");
    expect(c?.evidence).toEqual([
      { kind: "type", observed: "E4B", rule: "type=E-4B" },
    ]);
  });

  it("하이픈·공백·소문자가 섞여도 E-4B 로 잡는다", () => {
    expect(classifyGovCommandAircraft({ type: " E-4B " })?.class).toBe("e4b_nightwatch");
    expect(classifyGovCommandAircraft({ type: "e4b" })?.class).toBe("e4b_nightwatch");
    expect(classifyGovCommandAircraft({ type: "E4" })?.class).toBe("e4b_nightwatch");
  });

  it("E-6B 는 공중지휘·TACAMO 기로 분류한다", () => {
    const c = classifyGovCommandAircraft({ type: "E6B" });
    expect(c?.class).toBe("e6b_mercury");
    expect(c?.commandPost).toBe(true);
    expect(c?.labelKo).toContain("E-6B");
  });

  it("미국 정부 전용기 기종 VC-25·C-32·C-40·C-37 을 가른다", () => {
    expect(classifyGovCommandAircraft({ type: "VC-25A" })?.class).toBe("vc25");
    expect(classifyGovCommandAircraft({ type: "VC25B" })?.class).toBe("vc25");
    expect(classifyGovCommandAircraft({ type: "C-32A" })?.class).toBe("c32");
    expect(classifyGovCommandAircraft({ type: "C40B" })?.class).toBe("c40");
    expect(classifyGovCommandAircraft({ type: "C-37A" })?.class).toBe("c37");
    expect(classifyGovCommandAircraft({ type: "VC-25A" })?.role).toBe("head_of_state");
    expect(classifyGovCommandAircraft({ type: "C-32A" })?.role).toBe("executive_transport");
    expect(classifyGovCommandAircraft({ type: "C-32A" })?.commandPost).toBe(false);
  });

  it("러시아 기종 Il-96-300PU·Tu-214PU·Il-80 을 가른다", () => {
    const il96 = classifyGovCommandAircraft({ type: "Il-96-300PU", callsign: "RSD123" });
    expect(il96?.class).toBe("il96pu");
    expect(il96?.role).toBe("head_of_state");
    expect(il96?.commandPost).toBe(false);
    expect(il96?.evidence).toEqual([
      { kind: "type", observed: "Il-96-300PU", rule: "type=Il-96-300PU" },
      { kind: "callsign", observed: "RSD123", rule: "callsign=RSD" },
    ]);

    const tu214 = classifyGovCommandAircraft({ type: "Tu-214PU" });
    expect(tu214?.class).toBe("tu214pu");
    expect(tu214?.commandPost).toBe(true);

    const il80 = classifyGovCommandAircraft({ type: "IL-80" });
    expect(il80?.class).toBe("il80");
    expect(il80?.commandPost).toBe(true);
  });
});

describe("classifyGovCommandAircraft — 콜사인 분류", () => {
  it("SAM·EXEC·RSD 콜사인만 있어도 분류하고 confidence 는 callsign_only 다", () => {
    const sam = classifyGovCommandAircraft({ type: "C40", callsign: "SAM 456" });
    expect(sam?.class).toBe("c40"); // 기종이 우선
    expect(sam?.confidence).toBe("model");
    expect(sam?.evidence.map((e) => e.kind)).toEqual(["type", "callsign"]);

    const samOnly = classifyGovCommandAircraft({ callsign: "SAM123" });
    expect(samOnly?.class).toBe("sam_special_air_mission");
    expect(samOnly?.confidence).toBe("callsign_only");
    expect(samOnly?.evidence).toEqual([
      { kind: "callsign", observed: "SAM123", rule: "callsign=SAM" },
    ]);

    expect(classifyGovCommandAircraft({ callsign: "EXEC01" })?.class).toBe(
      "exec_government_executive",
    );
    expect(classifyGovCommandAircraft({ callsign: "RSD00123" })?.class).toBe(
      "rsd_special_flight",
    );
  });

  it("AF1·AF2·AIR FORCE ONE 콜사인은 대통령·부통령 탑승 콜사인으로 본다", () => {
    const af1 = classifyGovCommandAircraft({ callsign: "AF1" });
    expect(af1?.class).toBe("af_one_two");
    expect(af1?.role).toBe("head_of_state");
    expect(classifyGovCommandAircraft({ callsign: "AIR FORCE ONE" })?.class).toBe("af_one_two");
    expect(classifyGovCommandAircraft({ callsign: "af2" })?.class).toBe("af_one_two");

    // VC-25 에 AF1 이 붙으면 기종이 우선하고 콜사인 근거가 함께 남는다
    const vc = classifyGovCommandAircraft({ type: "VC25A", callsign: "AF1" });
    expect(vc?.class).toBe("vc25");
    expect(vc?.evidence).toHaveLength(2);
    expect(vc?.evidence[1]).toMatchObject({ kind: "callsign", rule: "callsign=AF1/AF2" });
  });

  it("RSD 콜사인에 일반 여객기 코드가 와도 모델명으로 올리지 않는다", () => {
    const c = classifyGovCommandAircraft({ type: "IL96", callsign: "RSD123" });
    expect(c?.class).toBe("rsd_special_flight");
    expect(c?.confidence).toBe("callsign_only");
    expect(c?.evidence).toEqual([
      { kind: "callsign", observed: "RSD123", rule: "callsign=RSD" },
    ]);
  });

  it("숫자 없는 SAM·EXEC·RSD 맨콜사인은 정부 전용기로 분류하지 않는다 (2026-12-29)", () => {
    expect(classifyGovCommandAircraft({ callsign: "SAM" })).toBeNull();
    expect(classifyGovCommandAircraft({ callsign: "EXEC" })).toBeNull();
    expect(classifyGovCommandAircraft({ callsign: "RSD" })).toBeNull();
    // 숫자가 한 자리라도 붙으면 종전대로 분류한다
    expect(classifyGovCommandAircraft({ callsign: "SAM1" })?.class).toBe("sam_special_air_mission");
    expect(classifyGovCommandAircraft({ callsign: "EXEC9" })?.class).toBe("exec_government_executive");
    expect(classifyGovCommandAircraft({ callsign: "RSD7" })?.class).toBe("rsd_special_flight");
  });
});

describe("classifyGovCommandAircraft — 일반 기체는 null", () => {
  it("민항기·일반 군용기·빈 입력은 분류하지 않는다", () => {
    expect(classifyGovCommandAircraft({ type: "B738", callsign: "KAL123" })).toBeNull();
    expect(classifyGovCommandAircraft({ type: "A320", callsign: "JJA1201" })).toBeNull();
    expect(classifyGovCommandAircraft({ type: "C130", callsign: "RRR401" })).toBeNull();
    expect(classifyGovCommandAircraft({ type: "KC46", callsign: "GOLD11" })).toBeNull();
    expect(classifyGovCommandAircraft({ type: "", callsign: "" })).toBeNull();
    expect(classifyGovCommandAircraft({})).toBeNull();
    expect(classifyGovCommandAircraft(null)).toBeNull();
    expect(classifyGovCommandAircraft(undefined)).toBeNull();
  });

  it("클래스 메타 표에 모든 분류가 빠짐없이 있다", () => {
    const classes: GovCommandClass[] = [
      "e4b_nightwatch",
      "e6b_mercury",
      "vc25",
      "c32",
      "c40",
      "c37",
      "il96pu",
      "tu214pu",
      "il80",
      "af_one_two",
      "rsd_special_flight",
      "sam_special_air_mission",
      "exec_government_executive",
    ];
    for (const cls of classes) {
      const meta = GOV_COMMAND_CLASS_META[cls];
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.labelKo.length).toBeGreaterThan(0);
    }
    const commandPosts = classes.filter((c) => GOV_COMMAND_CLASS_META[c].commandPost);
    expect(commandPosts.sort()).toEqual(["e4b_nightwatch", "e6b_mercury", "il80", "tu214pu"]);
  });

  it("배지용 짧은 표기·역할 배지를 만들고 모르는 입력에는 빈 문자열을 준다", () => {
    expect(govCommandShortLabel({ class: "e4b_nightwatch" })).toBe("E-4B");
    expect(govCommandShortLabel({ class: "vc25" })).toBe("VC-25");
    expect(govCommandShortLabel(null)).toBe("");
    expect(govCommandRoleBadge({ role: "airborne_command_post" }, "ko")).toBe("공중지휘소기");
    expect(govCommandRoleBadge({ role: "airborne_command_post" }, "en")).toBe("Airborne command post");
    expect(govCommandRoleBadge(null, "ko")).toBe("");
    const classes: GovCommandClass[] = [
      "e4b_nightwatch",
      "e6b_mercury",
      "vc25",
      "c32",
      "c40",
      "c37",
      "il96pu",
      "tu214pu",
      "il80",
      "af_one_two",
      "rsd_special_flight",
      "sam_special_air_mission",
      "exec_government_executive",
    ];
    for (const cls of classes) {
      expect(govCommandShortLabel({ class: cls }).length).toBeGreaterThan(0);
      expect(govCommandRoleBadge({ role: GOV_COMMAND_CLASS_META[cls].role }, "en")).not.toMatch(/[가-힣]/);
    }
  });
});
