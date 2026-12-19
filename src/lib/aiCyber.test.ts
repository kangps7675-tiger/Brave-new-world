import { describe, expect, it } from "vitest";
import {
  AI_CYBER_ATTRIBUTION_NOTE,
  AI_CYBER_TECHNIQUE_LABEL,
  classifyAiCyber,
  isAiCyberText,
} from "./aiCyber";

describe("aiCyber — AI 악용 사이버 해킹 분류", () => {
  it("상태배후 AI 공격 헤드라인을 AI 낱말+사이버 낱말이 함께 있을 때 잡는다", () => {
    const yes = [
      "Exclusive | Banks Facing AI-Fueled Cyberattacks Suspected From China, State Actors - WSJ",
      "Banks Face Wave of AI-Powered Cyberattacks Suspected to Be Linked to China and State-Sponsored Hackers",
      "Scoop: Hidden AI hacking wave hits thousands, far exceeding public disclosures - Axios",
      "China-Linked Hackers Use ARTEX AI Agents in ConnectWise Supply Chain Attack - The Hacker News",
      "Chinese 'Terminator' bot ARTEX breaches 81 US government servers in 'unprecedented' AI crime wave - New York Post",
      "What defenders need to know about ARTEX, the agentic AI framework threat actors abuse - Microsoft",
      "CISA shares advice for repelling agentic AI-fueled cyberattacks - Cybersecurity Dive",
      "Recent Trends and Tactics of Agentic AI Attacks - Unit 42",
      "The Malware Iran Used to Hack US Water Utilities Was Disruptive, Simple, and Likely AI-Coded - WIRED",
      "Chinese AI tool behind cyberattacks in Japan: security firm - The Korea Times",
    ];
    for (const title of yes) {
      expect(isAiCyberText(title), title).toBe(true);
    }
  });

  it("딥페이크·AI 피싱·자동 익스플로잇을 기법으로 나눈다", () => {
    expect(classifyAiCyber("North Korean Hackers Use Deepfake Meetings as Malware Traps")?.tactic).toBe("deepfake");
    expect(
      classifyAiCyber("FBI Says North Korean Hackers Stole Over $400 Million in Crypto Using Deepfake Video Calls")
        ?.tactic,
    ).toBe("deepfake");
    expect(
      classifyAiCyber("China-Aligned TA419 Targets U.S. AI Policy Experts With Microsoft AitM Phishing")?.tactic,
    ).toBe("phishing");
    expect(
      classifyAiCyber("Suspected AI Agent Exploits Critical Citrix NetScaler Flaw, Steals Configs in Six-Hour Attack")
        ?.tactic,
    ).toBe("automated-exploit");
    expect(
      classifyAiCyber("China-Linked Hackers Use ARTEX AI Agents in ConnectWise Supply Chain Attack")?.tactic,
    ).toBe("supply-chain");
    expect(classifyAiCyber("Chinese AI tool behind cyberattacks in Japan: security firm")?.tactic).toBe(
      "ai-enabled",
    );
  });

  it("AI 낱말만 있거나 사이버 낱말만 있는 기사는 거른다", () => {
    const no = [
      "Minor road closure in Oslo",
      "AI chip sales grow in fourth quarter",
      "OpenAI and Hugging Face partner to address security incident during model evaluation - OpenAI",
      "Akira ransomware group disrupted in sweeping global crackdown",
      "Supply Chain Attack on Engine Manufacturer Impacts Hundreds of Organizations - SecurityWeek",
      "US agencies update advisory on Iranian cyber campaign targeting internet-connected PLCs",
      "AI-powered drone attack reported near border",
    ];
    for (const title of no) {
      expect(isAiCyberText(title), title).toBe(false);
    }
    expect(classifyAiCyber("")).toBeNull();
    expect(classifyAiCyber(null)).toBeNull();
  });

  it("한국어 헤드라인도 같은 규칙으로 잡는다", () => {
    expect(classifyAiCyber("북한 해커, AI 딥페이크로 가짜 화상회의… 가상자산 탈취")).toBeTruthy();
    expect(isAiCyberText("중국 연계 해커, AI 활용 사이버 공격 급증")).toBe(true);
    expect(isAiCyberText("AI 반도체 수출 규제 강화")).toBe(false);
  });

  it("기법 라벨과 귀속 유의 문구가 공개 보고 기준임을 밝힌다", () => {
    for (const tactic of Object.keys(AI_CYBER_TECHNIQUE_LABEL) as Array<keyof typeof AI_CYBER_TECHNIQUE_LABEL>) {
      expect(AI_CYBER_TECHNIQUE_LABEL[tactic].ko.length).toBeGreaterThan(2);
      expect(AI_CYBER_TECHNIQUE_LABEL[tactic].en.length).toBeGreaterThan(2);
    }
    expect(AI_CYBER_ATTRIBUTION_NOTE.ko).toContain("확정 판결이 아닙니다");
    expect(AI_CYBER_ATTRIBUTION_NOTE.en).toContain("not a court finding");
  });
});
