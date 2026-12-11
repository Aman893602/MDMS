import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Zone, ZoneConsumption } from '../types/enterprise';
import { useFormatting } from '../../../shared/policies/EnterprisePolicy';

function hasCoordinates(zone: Zone): zone is Zone & { latitude: number; longitude: number } {
  return typeof zone.latitude === 'number' && Number.isFinite(zone.latitude)
    && Math.abs(zone.latitude) <= 90 && typeof zone.longitude === 'number'
    && Number.isFinite(zone.longitude) && Math.abs(zone.longitude) <= 180;
}

export default function ZoneMap({ zones, consumption }: { zones: Zone[]; consumption: ZoneConsumption[] }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const fitted = useRef(false);
  const { formatNumber } = useFormatting();
  const [tileError, setTileError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, { scrollWheelZoom: false }).setView([12.92, 74.86], 9);
    mapRef.current = map;
    const currentMarkers = markers.current;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.addTo(map);

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect(); tiles.off(); map.remove(); mapRef.current = null;
      currentMarkers.clear(); fitted.current = false;
    };
  }, [attempt]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // A CSS pin avoids external marker-image URLs and works with Vite builds.
    const pin = L.divIcon({
      className: 'mdms-zone-pin',
      html: '<span aria-hidden="true"></span>',
      iconSize: [28, 36],
      iconAnchor: [14, 36],
      popupAnchor: [0, -32],
    });
    const bounds = L.latLngBounds([]);
    const validIds = new Set(zones.filter(hasCoordinates).map(zone => zone.id));
    for (const [id, marker] of markers.current) if (!validIds.has(id)) { marker.remove(); markers.current.delete(id); }
    for (const zone of zones.filter(hasCoordinates)) {
      const position: L.LatLngTuple = [zone.latitude, zone.longitude];
      bounds.extend(position);
      let marker = markers.current.get(zone.id);
      if (!marker) {
        marker = L.marker(position, { icon: pin, title: zone.name, alt: zone.name }).addTo(map);
        marker.on('mouseover', () => marker!.openPopup());
        markers.current.set(zone.id, marker);
      } else {
        marker.setLatLng(position);
        marker.getElement()?.setAttribute('title', zone.name);
        marker.getElement()?.setAttribute('aria-label', zone.name);
      }
      // Use textContent so user-entered zone names cannot inject popup HTML.
      const content = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = zone.name;
      content.append(title);
      const usage = consumption.find(c => c.zoneId === zone.id)?.averageMonthlyConsumption ?? 0;
      for (const line of [zone.status, `${formatNumber(zone.activeUserCount ?? 0)} active users`, `${formatNumber(usage)} kWh this month`, `${formatNumber(zone.criticalAlertCount ?? 0)} unresolved critical alerts`]) {
        const paragraph = document.createElement('p');
        paragraph.textContent = line;
        content.append(paragraph);
      }
      if (marker.getPopup()) marker.setPopupContent(content);
      else marker.bindPopup(content);
    }
    if (!fitted.current && bounds.isValid()) { map.fitBounds(bounds, { padding: [32, 32], maxZoom: 12 }); fitted.current = true; }
  }, [zones, consumption, attempt, formatNumber]);

  return <section className="mdms-card">
    <div className="mdms-card-heading"><h2>Zone map</h2><p>Select or hover over a red marker for active users, current-month consumption and critical alerts.</p></div>
    {tileError && <p className="mdms-notice" role="alert">Some map tiles could not load. Check your internet connection. Zone markers and details remain available. <button className="mdms-button" onClick={() => { setTileError(false); setAttempt(n => n + 1); }}>Retry map</button></p>}
    <div className="mdms-zone-map" ref={container} role="region" aria-label="OpenStreetMap showing enterprise zones" />
    {!zones.length && <p className="mdms-note">No zones yet. Add a zone with coordinates in Zone Management.</p>}
    {zones.some(zone => !hasCoordinates(zone)) && <p className="mdms-note">Some zones have missing or invalid map coordinates. Update them in Zone Management.</p>}
  </section>;
}
