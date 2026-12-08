import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Zone, ZoneConsumption } from '../types/enterprise';

function hasCoordinates(zone: Zone): zone is Zone & { latitude: number; longitude: number } {
  return typeof zone.latitude === 'number' && Number.isFinite(zone.latitude)
    && Math.abs(zone.latitude) <= 90 && typeof zone.longitude === 'number'
    && Number.isFinite(zone.longitude) && Math.abs(zone.longitude) <= 180;
}

export default function ZoneMap({ zones, consumption }: { zones: Zone[]; consumption: ZoneConsumption[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [tileError, setTileError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, { scrollWheelZoom: false }).setView([12.92, 74.86], 9);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    });
    tiles.on('tileerror', () => setTileError(true));
    tiles.addTo(map);

    // A CSS pin avoids external marker-image URLs and works with Vite builds.
    const pin = L.divIcon({
      className: 'mdms-zone-pin',
      html: '<span aria-hidden="true"></span>',
      iconSize: [28, 36],
      iconAnchor: [14, 36],
      popupAnchor: [0, -32],
    });
    const bounds = L.latLngBounds([]);
    for (const zone of zones.filter(hasCoordinates)) {
      const position: L.LatLngTuple = [zone.latitude, zone.longitude];
      bounds.extend(position);
      const marker = L.marker(position, { icon: pin, title: zone.name, alt: zone.name }).addTo(map);
      // Use textContent so user-entered zone names cannot inject popup HTML.
      const content = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = zone.name;
      content.append(title);
      const usage = consumption.find(c => c.zoneId === zone.id)?.averageMonthlyConsumption ?? 0;
      for (const line of [zone.status, `${zone.activeUserCount ?? 0} active users`, `${usage.toLocaleString()} kWh this month`, `${zone.criticalAlertCount ?? 0} open critical alerts`]) {
        const paragraph = document.createElement('p');
        paragraph.textContent = line;
        content.append(paragraph);
      }
      marker.bindPopup(content);
      marker.on('mouseover', () => marker.openPopup());
    }
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [32, 32], maxZoom: 12 });

    // The card also resizes when the sidebar or screen width changes.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      tiles.off();
      map.remove();
    };
  }, [zones, consumption, attempt]);

  return <section className="mdms-card">
    <div className="mdms-card-heading"><h2>Zone map</h2><p>Select or hover over a red marker for active users, current-month consumption and critical alerts.</p></div>
    {tileError && <p className="mdms-notice" role="alert">Some map tiles could not load. Check your internet connection. Zone markers and details remain available. <button className="mdms-button" onClick={() => { setTileError(false); setAttempt(n => n + 1); }}>Retry map</button></p>}
    <div className="mdms-zone-map" ref={container} role="region" aria-label="OpenStreetMap showing enterprise zones" />
    {!zones.length && <p className="mdms-note">No zones yet. Add a zone with coordinates in Zone Management.</p>}
    {zones.some(zone => !hasCoordinates(zone)) && <p className="mdms-note">Some zones have missing or invalid map coordinates. Update them in Zone Management.</p>}
  </section>;
}
