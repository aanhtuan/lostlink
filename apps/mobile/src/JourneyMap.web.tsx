import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import type { CircleMarker, Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { CITY_CENTER, type MapProps } from "./journeyGeo";
import { useI18n, useStyles } from "./ui";

const osm =
  '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> contributors';
const stadia =
  '<a href="https://stadiamaps.com/">© Stadia Maps</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a>';
const report =
  '<a href="https://www.openstreetmap.org/fixthemap">Góp ý bản đồ</a>';
const customTileUrl = process.env.EXPO_PUBLIC_JOURNEY_TILE_URL;
const customTileCredit = process.env.EXPO_PUBLIC_JOURNEY_TILE_ATTRIBUTION;
const toText = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function tileSource() {
  if (customTileUrl) {
    const extra = customTileCredit ? `${toText(customTileCredit)} · ` : "";
    return { url: customTileUrl, attribution: `${extra}${osm} · ${report}` };
  }
  if (["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)) {
    return {
      url: "https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png",
      attribution: `${stadia} · ${osm} · ${report}`,
    };
  }
  return {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: `${osm} · ${report}`,
  };
}

export function JourneyMap({
  path,
  alternatePaths,
  stops,
  pin,
  searchRadius,
  onPick,
  onReady,
  label,
}: MapProps) {
  const { tr } = useI18n();
  const s = useStyles();
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap>(null);
  const pinRef = useRef<CircleMarker>(null);
  const callbacks = useRef({ pin, onPick, onReady });
  const [state, setState] = useState<"loading" | "ready" | "partial" | "error">(
    "loading",
  );
  useEffect(() => {
    callbacks.current = { pin, onPick, onReady };
  }, [pin, onPick, onReady]);

  useEffect(() => {
    const host = element.current;
    let active = true;
    let instance: LeafletMap | undefined;
    void import("leaflet")
      .then((leaflet) => {
        if (!active || !host) return;
        const initialPin = callbacks.current.pin;
        instance = leaflet.map(host, {
          center: initialPin || CITY_CENTER,
          zoom: initialPin ? 16 : 13,
          keyboard: true,
          scrollWheelZoom: false,
          zoomControl: true,
          zoomAnimation: false,
        });
        const map = instance;
        mapRef.current = map;
        const source = tileSource();
        const tiles = leaflet.tileLayer(source.url, {
          attribution: source.attribution,
          maxZoom: 19,
        });
        let loaded = false;
        tiles.on("tileload", () => {
          loaded = true;
          if (active) setState("ready");
        });
        tiles.on("load", () => {
          if (active && !loaded) setState("partial");
        });
        tiles.addTo(map);

        if (path?.length) {
          const bounds = leaflet.latLngBounds(path);
          alternatePaths?.forEach((alternate) => {
            const dashed = leaflet
              .polyline(alternate, {
                color: "#6253a4",
                weight: 5,
                dashArray: "7 10",
                opacity: 0.88,
                interactive: false,
                className: "lostlink-alternate-line",
              })
              .addTo(map);
            bounds.extend(dashed.getBounds());
          });
          leaflet
            .polyline(path, {
              color: "#155eef",
              weight: 6,
              opacity: 0.94,
              interactive: false,
              className: "lostlink-route-line",
            })
            .addTo(map);
          map.fitBounds(bounds, {
            padding: [36, 36],
            maxZoom: 16,
            animate: false,
          });
        }

        if (initialPin && searchRadius) {
          const area = leaflet
            .circle(initialPin, {
              radius: searchRadius,
              color: "#006c56",
              weight: 2,
              fillOpacity: 0.12,
              interactive: false,
              className: "lostlink-landmark-radius",
            })
            .addTo(map);
          map.fitBounds(area.getBounds(), {
            padding: [24, 24],
            maxZoom: 16,
            animate: false,
          });
        }

        stops?.forEach((point, index) => {
          const marker = leaflet.marker(point, {
            icon: leaflet.divIcon({
              className: "",
              html: `<span style="display:grid;place-items:center;width:26px;height:26px;border-radius:50%;border:2px solid white;background:#163767;color:white;font:bold 13px system-ui">${index + 1}</span>`,
              iconSize: [26, 26],
            }),
            interactive: false,
            keyboard: false,
          });
          marker.addTo(map);
        });

        const foundPin = leaflet
          .circleMarker(initialPin || CITY_CENTER, {
            radius: 8,
            weight: 3,
            fillOpacity: 1,
            color: "#fff",
            fillColor: "#006c56",
            interactive: false,
            opacity: initialPin ? 1 : 0,
          })
          .setStyle({ fillOpacity: initialPin ? 1 : 0 })
          .addTo(map);
        pinRef.current = foundPin;
        map.on("click", ({ latlng }) =>
          callbacks.current.onPick?.({ lat: latlng.lat, lng: latlng.lng }),
        );
        setState("ready");
        callbacks.current.onReady?.(true);
      })
      .catch(() => {
        if (!active) return;
        setState("error");
        callbacks.current.onReady?.(false);
      });
    return () => {
      active = false;
      instance?.remove();
      mapRef.current = null;
      pinRef.current = null;
    };
  }, [path, alternatePaths, stops, searchRadius]);

  useEffect(() => {
    if (pin) {
      pinRef.current?.setLatLng(pin);
      mapRef.current?.panTo(pin, { animate: false });
    }
    pinRef.current?.setStyle({
      opacity: pin ? 1 : 0,
      fillOpacity: pin ? 1 : 0,
    });
  }, [pin]);

  return (
    <>
      {state === "loading" && (
        <Text accessibilityLiveRegion="polite" style={s.muted}>
          {tr("Đang mở bản đồ…", "Loading map…")}
        </Text>
      )}
      {state === "partial" && (
        <Text accessibilityLiveRegion="polite" style={s.muted}>
          {searchRadius
            ? tr(
                "Không tải được bản đồ nền. Bạn vẫn có thể quét quanh mốc đã xác nhận.",
                "Map tiles could not load. You can still search near the confirmed landmark.",
              )
            : tr(
                "Không tải được bản đồ nền. Tuyến vẫn dùng được để tìm; khi đặt ghim, hãy nhập tọa độ.",
                "Map tiles could not load. The route can still be searched; enter coordinates when dropping a pin.",
              )}
        </Text>
      )}
      {state === "error" && (
        <Text accessibilityRole="alert" style={s.muted}>
          {tr("Không mở được bản đồ.", "The map is unavailable.")}
        </Text>
      )}
      <div
        ref={element}
        aria-label={label}
        role="region"
        style={{
          display: state === "error" ? "none" : "block",
          width: "100%",
          height: 300,
          borderRadius: 12,
          overflow: "hidden",
          isolation: "isolate",
        }}
      />
    </>
  );
}
