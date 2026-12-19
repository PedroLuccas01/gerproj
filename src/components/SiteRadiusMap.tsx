"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

const BRAZIL_CENTER: L.LatLngTuple = [-14.235, -51.925];
const BRAND = "#2563EB";

const pinIcon = L.divIcon({
  className: "",
  html: `<div style="width:20px;height:20px;border-radius:9999px;background:${BRAND};border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.55);cursor:grab"></div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

export type SiteRadiusMapProps = {
  latitude: number | null;
  longitude: number | null;
  radius: number;
  onMove: (latitude: number, longitude: number) => void;
};

export default function SiteRadiusMap({ latitude, longitude, radius, onMove }: SiteRadiusMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const onMoveRef = useRef(onMove);
  const radiusRef = useRef(radius);

  useEffect(() => {
    onMoveRef.current = onMove;
    radiusRef.current = radius;
  });

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, {
      center: BRAZIL_CENTER,
      zoom: 4,
      zoomControl: true,
      attributionControl: true,
    });
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "Imagens &copy; Esri",
    }).addTo(map);
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19, opacity: 0.8 },
    ).addTo(map);
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19 },
    ).addTo(map);
    map.on("click", (event: L.LeafletMouseEvent) => {
      onMoveRef.current(event.latlng.lat, event.latlng.lng);
    });
    mapRef.current = map;
    // O modal abre com animação; recalcula o tamanho depois de montar.
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (latitude == null || longitude == null) {
      markerRef.current?.remove();
      circleRef.current?.remove();
      markerRef.current = null;
      circleRef.current = null;
      map.setView(BRAZIL_CENTER, 4);
      return;
    }
    const point: L.LatLngTuple = [latitude, longitude];
    if (!markerRef.current) {
      const marker = L.marker(point, { icon: pinIcon, draggable: true, autoPan: true }).addTo(map);
      marker.on("dragend", () => {
        const next = marker.getLatLng();
        onMoveRef.current(next.lat, next.lng);
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(point);
    }
    if (!circleRef.current) {
      circleRef.current = L.circle(point, {
        radius: radiusRef.current,
        color: BRAND,
        weight: 2,
        fillColor: BRAND,
        fillOpacity: 0.18,
        interactive: false,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(point);
    }
    map.fitBounds(circleRef.current.getBounds(), { padding: [36, 36], maxZoom: 18 });
  }, [latitude, longitude]);

  useEffect(() => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!map || !circle) return;
    circle.setRadius(radius);
    // Só reenquadra quando o círculo passa da área visível.
    if (!map.getBounds().contains(circle.getBounds())) {
      map.fitBounds(circle.getBounds(), { padding: [36, 36], maxZoom: 18 });
    }
  }, [radius]);

  return <div ref={containerRef} className="isolate h-full w-full" />;
}
