"use client";

/**
 * 지구본 사건 양피지의 「위치·시각 근거」.
 * 센서 대조는 속보 배지와 같은 `useFlashPhysical`을 쓰고, 세계 도시 사전은 필요할 때 한 번만 불러온다.
 */

import { useEffect, useMemo, useState } from "react";
import { GeoVerifyView } from "@/components/geoVerify/GeoVerifyView";
import { verifyIncidentGeo, type WorldResolver } from "@/lib/geoVerify/geoVerify";
import { stackSourceName, type StackItem } from "@/lib/incidentStack/build";
import { flashPhysicalAnchor } from "@/lib/news/flashPhysical";
import { useFlashPhysical } from "@/lib/news/flashPhysicalStore";

export function GeoVerifySection({ item, lang }: { item: StackItem; lang: "ko" | "en" }) {
  const items = useMemo(() => [item], [item]);
  const lookup = useFlashPhysical(items);
  const [world, setWorld] = useState<WorldResolver | null>(null);

  useEffect(() => {
    let alive = true;
    import("@/lib/geo/worldPlaceMatch")
      .then((m) => {
        if (alive) setWorld(() => m.resolveWorldPlace);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const sensorApplicable = flashPhysicalAnchor(item) !== null;
  const physical = lookup.get(item.id) ?? null;
  const v = useMemo(
    () => verifyIncidentGeo({ item, physical, sensorApplicable, world }),
    [item, physical, sensorApplicable, world],
  );

  return <GeoVerifyView v={v} sourceName={stackSourceName(item)} lang={lang} />;
}
