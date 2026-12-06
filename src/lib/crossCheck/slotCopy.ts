/**
 * 대조 칸의 문장 — 화면(대조 칸·양피지 사건 파일)이 같은 말을 쓰도록 한 곳에 둔다.
 *
 * 문장 자체는 `incidentSlots`가 만든 값(맞음·어긋남·언급 없음·얇음·원문)을 그대로 옮긴 것이고,
 * 여기서 새로운 판정을 만들지 않는다. 화면마다 다른 문장을 쓰면 같은 칸이 두 가지로 읽힌다.
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { CheckPlace, CheckResult, CheckSlot } from "@/lib/crossCheck/incidentSlots";

export const RESULT_LABEL: Record<CheckResult, { ko: string; en: string }> = {
  original: { ko: "원문", en: "Original" },
  match: { ko: "맞음", en: "Agrees" },
  conflict: { ko: "어긋남", en: "Conflicts" },
  silent: { ko: "언급 없음", en: "Not mentioned" },
  thin: { ko: "얇음", en: "Thin" },
};

export const WITNESS_NAME: Record<CheckPlace, { ko: string; en: string }> = {
  ship: { ko: "AIS", en: "AIS" },
  strike: { ko: "경보·열·항적", en: "Alert, heat, track" },
  posture: { ko: "성명", en: "Statement" },
  front: { ko: "전선 기록", en: "Front record" },
  exercise: { ko: "훈련 발표", en: "Exercise notice" },
  charge: { ko: "기소·체포", en: "Charge" },
  closure: { ko: "폐쇄·항의", en: "Closure or protest" },
};

/**
 * 사건 파일의 상태 네 칸. `thin`은 "원문 한 곳뿐"이라 유력, `silent`는 자료 없음,
 * `conflict`는 어긋남으로 둔다. 판정이 아니라 칸의 결과를 옮긴 이름이다.
 */
export type DossierStatus = "confirmed" | "likely" | "nodata" | "conflict";

export function dossierStatus(result: CheckResult): DossierStatus {
  switch (result) {
    case "original":
    case "match":
      return "confirmed";
    case "conflict":
      return "conflict";
    case "thin":
      return "likely";
    case "silent":
      return "nodata";
  }
}

export const DOSSIER_STATUS_LABEL: Record<DossierStatus, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  nodata: { ko: "자료 없음", en: "No data" },
  conflict: { ko: "어긋남", en: "Conflicts" },
};

/** 표의 `출처 유형` 열 — 종류를 색이 아니라 단어로 먼저 쓴다. */
export function sourceTypeLabel(slot: CheckSlot, en: boolean): string {
  if (slot.id === "witness") {
    switch (slot.place) {
      case "ship":
        return en ? "Observation · AIS" : "관측 · AIS";
      case "strike":
        return en ? "Observation · alert, heat, track" : "관측 · 경보·열·항적";
      case "posture":
        return en ? "Statement by a party" : "당사자 발표";
      case "front":
        return en ? "Observation · front record" : "관측 · 전선 기록";
      case "exercise":
      case "charge":
      case "closure":
        return en ? "Official notice" : "공식 발표";
    }
  }
  if (slot.kind === "pdf") return en ? "Original · PDF" : "원문 · PDF";
  if (slot.result === "original") return en ? "Official filing" : "공식 문서";
  return en ? "Press report · link" : "보도 · 원문 링크";
}

/** 원문을 열기 전에 보는 한 줄 — 매체·주소만 말한다. */
export function outletOf(slot: CheckSlot): string {
  if (slot.href) {
    try {
      return new URL(slot.href).host.replace(/^www\./, "");
    } catch {
      /* 주소가 깨졌으면 아래 이름을 쓴다 */
    }
  }
  return slot.sourceName || "—";
}

/** 표의 `확인한 것` 열 */
export function claim(slot: CheckSlot, item: StackItem, en: boolean): string {
  if (slot.id === "report") return item.title;
  if (slot.place === "ship") {
    return slot.vesselName
      ? en
        ? `${slot.vesselName} was nearby at that time`
        : `선명 ${slot.vesselName}, 그때 그 근처`
      : en
        ? "That ship was nearby at that time"
        : "그 배가 그때 그 근처에 있었다";
  }
  if (slot.place === "strike") {
    return en ? "An alert, heat, or aircraft was there then" : "그때 거기 경보·열·군용기가 있었다";
  }
  if (slot.place === "posture") {
    return en ? "A party’s own statement says this" : "당사국 발표가 이 문장을 말한다";
  }
  if (slot.place === "exercise") {
    return en ? "The notice says this exercise is happening" : "발표는 이 훈련이 있다고 말한다";
  }
  if (slot.place === "charge") {
    return en ? "The notice says this person was arrested or charged" : "발표는 이렇게 체포하거나 기소했다고 말한다";
  }
  if (slot.place === "closure") {
    return en ? "The notice says waters were closed or a protest was filed" : "발표는 수역을 닫거나 항의했다고 말한다";
  }
  return en ? "A front record says this movement" : "전선 기록이 이 이동을 말한다";
}

/** 표의 `무엇을 보여주나` 열 — 이 칸이 말하는 것과 말하지 않는 것을 같이 쓴다. */
export function note(slot: CheckSlot, en: boolean): string {
  if (slot.id === "witness") {
    if (slot.place === "ship") {
      if (slot.result === "match") {
        const km = slot.distanceKm != null ? `${Math.round(slot.distanceKm)}km` : "";
        return en
          ? `${slot.observedName ?? slot.vesselName ?? "That ship"} was within ${km || "reach"} then. This only says the ship was there.`
          : `${slot.observedName ?? slot.vesselName ?? "그 배"}가 그때 ${km ? `${km} 안` : "그 근처"}에 있었습니다. 맞았는지는 이 위치가 말하지 않습니다.`;
      }
      if (slot.result === "conflict") {
        const km = slot.distanceKm != null ? `${Math.round(slot.distanceKm)}km` : "";
        return en
          ? `${slot.observedName ?? "That name"} was ${km ? `${km} away` : "elsewhere"}. The positions do not agree.`
          : `${slot.observedName ?? "그 이름"}은 그때 ${km ? `${km} 밖` : "다른 곳"}에 있었습니다. 위치가 어긋납니다.`;
      }
      if (slot.nearby) {
        return en
          ? "Ships were nearby, but the report names none, so this is not that ship."
          : "근처에 배가 보이나, 원문에 선박명이 없어 그 배인지는 모릅니다.";
      }
      if (slot.vesselName && slot.result === "silent") {
        return en
          ? "That name is not in the positions we hold. A reception gap is possible."
          : "받아 둔 선박 위치에 그 이름이 없습니다. 수신이 빈 것일 수 있습니다.";
      }
      return slot.vesselName
        ? en
          ? "The name is written down. This row does not yet have a position check."
          : "선명은 적혀 있습니다. 위치 대조 결과는 이 칸에 아직 없습니다."
        : en
          ? "The original names no ship, so this row was not opened."
          : "원문에 선박명이 없어 위치 대조를 열지 않았습니다.";
    }
    if (slot.place === "strike") {
      if (slot.result === "match" && slot.sensor === "heat") {
        return en
          ? "Heat was recorded nearby then. Heat is not itself a strike."
          : "그 시각 그 근처에 열이 있었습니다. 열이 곧 피격은 아닙니다.";
      }
      if (slot.result === "match" && slot.sensor === "alert") {
        return en
          ? "An alert was up nearby then. An alert is not itself a strike."
          : "그 시각 그 근처에 경보가 있었습니다. 경보가 곧 피격은 아닙니다.";
      }
      if (slot.result === "match" && slot.sensor === "track") {
        return en
          ? "A military aircraft was nearby then. That does not say it attacked."
          : "그 시각 그 근처에 군용기가 있었습니다. 공격했다는 뜻은 아닙니다.";
      }
      if (slot.result === "match" && slot.sensor === "quake") {
        return en
          ? "The ground shook nearby then. This record does not say it was a blast."
          : "그 시각 그 근처에 흔들림이 기록됐습니다. 폭발인지는 이 기록이 말하지 않습니다.";
      }
      if (slot.looked) {
        return en
          ? "Nothing in the heat and alerts we hold was there then. A satellite can miss it."
          : "받아 둔 열과 경보에는 그 시각 그 근처가 없습니다. 위성이 놓친 것일 수 있습니다.";
      }
      return en
        ? "No alert, heat, or track is attached to this card yet."
        : "경보, 열, 항적이 이 카드에 아직 붙어 있지 않습니다.";
    }
    if (slot.place === "exercise" || slot.place === "charge" || slot.place === "closure") {
      if (slot.place === "exercise") {
        return en
          ? "This row is the exercise notice. Heat or a track does not turn it into a battle. Without a protest or a closure, the clash box stays empty."
          : "이 칸은 훈련 발표입니다. 열이나 항적이 훈련을 전투로 바꾸지 않습니다. 항의나 수역 폐쇄가 없으면 충돌은 비워 둡니다.";
      }
      if (slot.place === "charge") {
        return en
          ? "This row is the arrest or the charge. It is not a conviction, and it does not show that the technology was taken."
          : "이 칸은 체포나 기소입니다. 유죄도 아니고, 기술이 넘어갔다는 확인도 아닙니다.";
      }
      return en
        ? "This row is a closure or a protest. It does not say the two sides fired."
        : "이 칸은 수역을 닫거나 항의한 문서입니다. 교전했는지는 말하지 않습니다.";
    }
    if (slot.place === "posture") {
      if (slot.result === "original") {
        return en
          ? "A party posted this around then. The post itself says whether it matches the sentence."
          : "당사자가 그 시각에 올린 글입니다. 이 문장과 같은 말인지는 그 글이 말합니다.";
      }
      if (slot.looked) {
        return en ? "No post from an official account in that window." : "그 시간 당사자 계정에는 글이 없습니다.";
      }
      return en
        ? "No statement from the parties is attached yet."
        : "당사국 성명이 이 카드에 아직 붙어 있지 않습니다.";
    }
    if (slot.result === "original") {
      return en
        ? "The point sits inside a front area we hold. The area does not name who holds it, and it does not prove the movement in the sentence."
        : "그 점은 받아 둔 전선 면 안입니다. 누가 쥐고 있는지는 이 면이 말하지 않고, 문장 속 이동을 증명하지도 않습니다.";
    }
    if (slot.looked) {
      return en
        ? "The point is outside the front areas we hold. That does not make the sentence false."
        : "받아 둔 전선 면 밖입니다. 그 문장이 틀렸다는 뜻은 아닙니다.";
    }
    return en
      ? "No front map or casualty count is attached yet."
      : "전선 지도나 집계가 이 카드에 아직 붙어 있지 않습니다.";
  }
  if (slot.result === "original") {
    return slot.href
      ? en
        ? "This file is the text that office published."
        : "이 주소가 그 기관이 올린 원문입니다."
      : en
        ? "The text we received is the original. This feed has no per-incident address."
        : "받은 본문이 원문입니다. 이 피드에는 사건별 주소가 없습니다.";
  }
  return slot.href
    ? en
      ? "This is where that sentence was published. It cannot disagree with itself."
      : "이 주소는 이 문장이 실린 곳입니다. 같은 문장이 스스로를 뒤집지는 못합니다."
    : en
      ? "No address to open, and no original that can disagree."
      : "열 주소가 없고, 주장을 뒤집을 원본도 없습니다.";
}

export function evidenceText(slot: CheckSlot, en: boolean): string {
  const lines = [note(slot, en)];
  if (slot.observedName) lines.push(en ? `Name on the positions: ${slot.observedName}` : `위치 기록의 선명: ${slot.observedName}`);
  if (slot.vesselName) lines.push(en ? `Name in the report: ${slot.vesselName}` : `원문의 선명: ${slot.vesselName}`);
  if (slot.distanceKm != null) lines.push(en ? `Distance: ${Math.round(slot.distanceKm)} km` : `거리: ${Math.round(slot.distanceKm)}km`);
  if (slot.id === "witness" && slot.sourceName && !["ais", "alert", "statement", "record"].includes(slot.sourceName)) {
    lines.push(en ? `Record: ${slot.sourceName}` : `기록: ${slot.sourceName}`);
  }
  return lines.join("\n");
}
