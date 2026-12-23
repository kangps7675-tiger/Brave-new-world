"use client";

import { useCallback, useEffect, useState } from "react";
import {
  SPIKE_PREF_EVENT,
  readSpikeAutoOpen,
  readSpikeRule,
  readSpikeSoundEnabled,
  SPIKE_RULE_DEFAULT,
  writeSpikeRule,
  type SpikeRule,
  writeSpikeAutoOpen,
  writeSpikeSoundEnabled,
} from "@/lib/polymarket/spikePrefs";

/**
 * 급변 알림 설정 두 가지 — 창 바로 열기, 알림음.
 *
 * 첫 렌더는 기본값(자동 열기 꺼짐, 소리 켜짐)으로 그리고 저장된 값은 effect에서 읽는다.
 * 서버에서 그린 화면과 어긋나지 않게 하려는 것이고, 저장소가 막혀 있어도 앱은 그대로 돈다.
 */
export function usePolymarketSpikePrefs() {
  const [autoOpen, setAutoOpenState] = useState(false);
  const [soundOn, setSoundOnState] = useState(true);
  const [rule, setRuleState] = useState<SpikeRule>(SPIKE_RULE_DEFAULT);

  useEffect(() => {
    const sync = () => {
      setAutoOpenState(readSpikeAutoOpen());
      setSoundOnState(readSpikeSoundEnabled());
      setRuleState(readSpikeRule());
    };
    sync();
    window.addEventListener(SPIKE_PREF_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SPIKE_PREF_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggleAutoOpen = useCallback(() => {
    setAutoOpenState((prev) => {
      const next = !prev;
      writeSpikeAutoOpen(next);
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    setSoundOnState((prev) => {
      const next = !prev;
      writeSpikeSoundEnabled(next);
      return next;
    });
  }, []);

  const changeRule = useCallback((next: SpikeRule) => {
    setRuleState(next);
    writeSpikeRule(next);
  }, []);

  return { autoOpen, soundOn, toggleAutoOpen, toggleSound, rule, changeRule };
}
