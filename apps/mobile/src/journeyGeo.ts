export type MapPoint = { lat: number; lng: number };
export type RouteOption = {
  path: MapPoint[];
  stops: MapPoint[];
  distance_m: number;
};
export type MapProps = {
  path?: MapPoint[];
  alternatePaths?: MapPoint[][];
  stops?: MapPoint[];
  pin?: MapPoint | null;
  searchRadius?: number;
  onPick?: (point: MapPoint) => void;
  onReady?: (ready: boolean) => void;
  label: string;
};
export const CITY_CENTER = { lat: 16.0544, lng: 108.2022 };
export function isJourneyPoint(point: MapPoint) {
  return (
    point.lat >= 15.8 &&
    point.lat <= 16.25 &&
    point.lng >= 107.9 &&
    point.lng <= 108.45
  );
}
export const isDaNangArea = (area: string) =>
  /(^|[,;])\s*((tp\.?|thành phố|thanh pho)\s*)?(đà nẵng|da nang)\s*$/iu.test(
    area,
  );

export function googleDirectionsUrl(stops: MapPoint[], mode: string) {
  const point = ({ lat, lng }: MapPoint) => `${lat},${lng}`;
  const params = new URLSearchParams({
    api: "1",
    origin: point(stops[0]),
    destination: point(stops[stops.length - 1]),
    travelmode:
      mode === "WALK"
        ? "walking"
        : mode === "TWO_WHEEL"
          ? "two-wheeler"
          : "driving",
  });
  if (stops.length > 2)
    params.set("waypoints", stops.slice(1, -1).map(point).join("|"));
  return `https://www.google.com/maps/dir/?${params}`;
}
