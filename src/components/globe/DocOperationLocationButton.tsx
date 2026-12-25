"use client";

import { requestGlobeFlight } from "@/lib/globeFlightRequest";
import type { MilitaryDocLocation } from "@/lib/officialDocs/commandOps";

/**
 * 군 발표문에 명시된 작전·교전지역을 지구본으로 옮겨 가는 버튼.
 * 좌표는 검증된 지명 사전에서 온 것만 넘어온다(없으면 이 버튼 자체가 그려지지 않는다).
 */
export function DocOperationLocationButton({
  location,
  en,
}: {
  location: MilitaryDocLocation;
  en: boolean;
}) {
  const name = en ? location.nameEn : location.nameKo;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-micro" data-doc-operation-location={location.placeId}>
      <span className="rounded-sm bg-[#8e2a20]/10 px-1 text-[#8e2a20]">
        {en ? "Operation / engagement area" : "작전·교전지역"}
      </span>
      <span className="font-semibold">{name}</span>
      <span className="tabular-nums opacity-70">
        {location.lat.toFixed(2)}, {location.lng.toFixed(2)}
      </span>
      <button
        type="button"
        onClick={() => requestGlobeFlight({ lat: location.lat, lng: location.lng })}
        className="rounded-sm border border-[#8e2a20]/45 bg-[#8e2a20]/5 px-1.5 py-0.5 text-[#8e2a20] hover:bg-[#8e2a20]/15"
        data-doc-flyto
      >
        {en ? "Show on globe" : "지구본에서 보기"}
      </button>
    </p>
  );
}
