"use client";

import { createContext, useContext } from "react";

/** 우측 도크 칸이 큰 화면으로 펼쳐졌는가 — 그래프가 키를 키울 때 읽는다. */
export const DockExpandedContext = createContext(false);

export function useDockExpanded(): boolean {
  return useContext(DockExpandedContext);
}
