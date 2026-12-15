import { api } from "./client";
import type { MapPoint } from "./journeyGeo";

export type Landmark = {
  point: MapPoint;
  label: string;
  area_hint: string | null;
};
export type LandmarkRadius = 300 | 500 | 1000 | 2000;

export function searchDistanceLabel(meters: number) {
  return meters >= 1000 ? `${meters / 1000} km` : `${meters} m`;
}

export async function resolveLandmark(name: string): Promise<Landmark> {
  const response = await api("/journey/landmark", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ landmark: name.trim() }),
  });
  return response.json();
}
