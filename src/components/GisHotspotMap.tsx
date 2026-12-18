import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Layers, RotateCcw } from 'lucide-react';
import {
  Incident,
  IncidentCategory,
  IncidentStatus,
  ZoneId,
} from '../types';

interface GisHotspotMapProps {
  incidents: Incident[];
  globalZone: ZoneId | 'All';
  onZoneChange: (zone: ZoneId | 'All') => void;
  onSelectIncident: (incident: Incident) => void;
}

const DIGOS_CENTER: [number, number] = [6.7495, 125.3572];

const ZONE_CENTERS: Record<ZoneId | 'All', { center: [number, number]; zoom: number }> = {
  All: { center: DIGOS_CENTER, zoom: 15 },
  'Zone 1': { center: [6.7524, 125.3558], zoom: 16 },
  'Zone 2': { center: [6.7494, 125.3568], zoom: 16 },
  'Zone 3': { center: [6.7466, 125.3598], zoom: 16 },
};

function markerColor(inc: Incident): { bg: string; ring: string; pulse: boolean } {
  if (inc.status === 'Resolved') {
    return { bg: '#10B981', ring: 'rgba(16,185,129,0.28)', pulse: false };
  }
  if (inc.status === 'Chronic' || inc.urgencyScore >= 88) {
    return { bg: '#EF4444', ring: 'rgba(239,68,68,0.38)', pulse: true };
  }
  if (inc.status === 'In Progress') {
    return { bg: '#F59E0B', ring: 'rgba(245,158,11,0.32)', pulse: false };
  }
  return { bg: '#4F46E5', ring: 'rgba(79,70,229,0.28)', pulse: false };
}

export function GisHotspotMap({
  incidents,
  globalZone,
  onZoneChange,
  onSelectIncident,
}: GisHotspotMapProps) {
  const [categoryFilter, setCategoryFilter] = useState<IncidentCategory | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | 'All'>('All');
  const [showHotspotRadii, setShowHotspotRadii] = useState(true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const filtered = useMemo(() => {
    return incidents.filter((inc) => {
      if (globalZone !== 'All' && inc.zone !== globalZone) return false;
      if (categoryFilter !== 'All' && inc.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && inc.status !== statusFilter) return false;
      return true;
    });
  }, [incidents, globalZone, categoryFilter, statusFilter]);

  const chronicCount = useMemo(
    () => filtered.filter((i) => i.isChronic || i.status === 'Chronic' || i.confirmations >= 3).length,
    [filtered]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DIGOS_CENTER,
      zoom: 15,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Ensure proper layout after CSS paint
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-center gently when global zone changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const cfg = ZONE_CENTERS[globalZone];
    map.flyTo(cfg.center, cfg.zoom, { duration: 0.6 });
  }, [globalZone]);

  // Render markers and chronic hotspot radius overlays
  useEffect(() => {
    const layer = layerGroupRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (showHotspotRadii) {
      filtered
        .filter((i) => i.status !== 'Resolved' && (i.isChronic || i.confirmations >= 3))
        .forEach((inc) => {
          L.circle([inc.lat, inc.lng], {
            radius: 135,
            color: '#EF4444',
            weight: 1.5,
            opacity: 0.55,
            fillColor: '#EF4444',
            fillOpacity: 0.12,
            dashArray: '4 4',
          }).addTo(layer);
        });
    }

    filtered.forEach((inc) => {
      const style = markerColor(inc);
      const size = style.pulse ? 20 : 16;

      const html = `
        <div style="position:relative;width:${size + 14}px;height:${size + 14}px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
          ${
            style.pulse
              ? `<span class="sp-marker-pulse" style="position:absolute;width:${size + 8}px;height:${size + 8}px;border-radius:9999px;background:${style.ring};"></span>`
              : `<span style="position:absolute;width:${size + 6}px;height:${size + 6}px;border-radius:9999px;background:${style.ring};"></span>`
          }
          <span style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${style.bg};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(15,23,42,0.28);"></span>
        </div>
      `;

      const icon = L.divIcon({
        className: 'custom-div-icon',
        html,
        iconSize: [size + 14, size + 14],
        iconAnchor: [(size + 14) / 2, (size + 14) / 2],
      });

      const marker = L.marker([inc.lat, inc.lng], { icon }).addTo(layer);

      marker.bindTooltip(
        `<div style="font-family:Plus Jakarta Sans,sans-serif;font-size:12px;line-height:1.35;">
          <strong>${inc.ticketCode}</strong> · ${inc.category}<br/>
          <span style="color:#475569;">${inc.zone} · ${inc.status} (${inc.confirmations} rep.)</span>
        </div>`,
        { direction: 'top', offset: [0, -10], opacity: 0.96 }
      );

      marker.on('click', () => {
        onSelectIncident(inc);
      });
    });
  }, [filtered, showHotspotRadii, onSelectIncident]);

  const handleResetView = () => {
    setCategoryFilter('All');
    setStatusFilter('All');
    onZoneChange('All');
    mapRef.current?.flyTo(DIGOS_CENTER, 15, { duration: 0.5 });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Interactive GIS Hotspot Map
          </h2>
          <p className="text-xs text-slate-500">
            Poblacion Digos City (Zones 1–3) · Click any circular marker to open ticket details
          </p>
        </div>
        <div className="text-xs text-slate-600 tabular-nums">
          Showing <span className="font-semibold text-slate-900">{filtered.length}</span> incidents ·{' '}
          <span className="font-semibold text-rose-600">{chronicCount}</span> chronic clusters
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm h-[580px] sm:h-[640px]">
        {/* Map Canvas */}
        <div ref={mapContainerRef} className="h-full w-full" />

        {/* Floating Glassmorphic Filter Bar */}
        <div className="absolute top-3 left-3 right-3 z-[400] flex flex-wrap items-center gap-2 rounded-xl border border-white/80 bg-white/88 p-2.5 shadow-lg backdrop-blur-md">
          {/* Zone selector */}
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100/90 p-0.5">
            {(['All', 'Zone 1', 'Zone 2', 'Zone 3'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => onZoneChange(z)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  globalZone === z
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {z}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as IncidentCategory | 'All')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="All">All Categories</option>
            <option value="Illegal Parking">Illegal Parking</option>
            <option value="Sidewalk Obstruction">Sidewalk Obstruction</option>
            <option value="Waste Hotspot">Waste Hotspot</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | 'All')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="All">All Statuses</option>
            <option value="Chronic">Chronic</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>

          <button
            type="button"
            onClick={() => setShowHotspotRadii((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showHotspotRadii
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Chronic Hotspot Zones</span>
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => mapRef.current?.flyTo(DIGOS_CENTER, 15, { duration: 0.5 })}
              title="Recenter on Digos Poblacion"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>

        {/* Bottom-left Compact Map Legend */}
        <div className="absolute bottom-3 left-3 z-[400] rounded-xl border border-white/80 bg-white/90 px-3.5 py-2.5 shadow-md backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-rose-500/25" />
              Chronic / High Urgency
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              In Progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
              Pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Resolved
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
