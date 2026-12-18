import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudOff,
  MapPin,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import { Incident, ZoneId } from '../types';
import { formatRelativeTime } from '../utils/storage';
import { PrivacyImage } from './PrivacyImage';
import { statusLabelIcon, statusTextClass } from './IncidentDrawer';

interface ResolutionDeskProps {
  incidents: Incident[];
  selectedZone: ZoneId | 'All';
  onOpenResolve: (incident: Incident) => void;
  onDispatch: (id: string) => void;
  onSelectIncident: (incident: Incident) => void;
}

export function ResolutionDesk({
  incidents,
  selectedZone,
  onOpenResolve,
  onDispatch,
  onSelectIncident,
}: ResolutionDeskProps) {
  const [view, setView] = useState<'active' | 'resolved'>('active');

  const items = useMemo(() => {
    const zoneFiltered =
      selectedZone === 'All'
        ? incidents
        : incidents.filter((i) => i.zone === selectedZone);

    return zoneFiltered
      .filter((i) =>
        view === 'active' ? i.status !== 'Resolved' : i.status === 'Resolved'
      )
      .sort((a, b) => b.urgencyScore - a.urgencyScore);
  }, [incidents, selectedZone, view]);

  const counts = useMemo(() => {
    const zoneFiltered =
      selectedZone === 'All'
        ? incidents
        : incidents.filter((i) => i.zone === selectedZone);
    return {
      active: zoneFiltered.filter((i) => i.status !== 'Resolved').length,
      resolved: zoneFiltered.filter((i) => i.status === 'Resolved').length,
    };
  }, [incidents, selectedZone]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Before / After Resolution Desk
          </h2>
          <p className="text-xs text-slate-500">
            Tanod &amp; sanitation crew workflow — verify site clearance with AI comparison before ticket closure
          </p>
        </div>

        <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setView('active')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              view === 'active'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ready to Resolve ({counts.active})
          </button>
          <button
            type="button"
            onClick={() => setView('resolved')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              view === 'resolved'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Verified Cleared ({counts.resolved})
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-500" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            {view === 'active'
              ? 'All tickets cleared in this view'
              : 'No verified resolutions yet'}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {view === 'active'
              ? 'Switch to Verified Cleared to inspect completed before/after comparisons.'
              : 'Complete a verification check on an active ticket to archive it here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((inc) => (
            <article
              key={inc.id}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => onSelectIncident(inc)}
                className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <PrivacyImage
                  src={
                    view === 'resolved' && inc.verification?.afterImageUrl
                      ? inc.verification.afterImageUrl
                      : inc.beforeImageUrl
                  }
                  alt={inc.title}
                  blurred
                  blurRegions={
                    view === 'resolved' && inc.verification?.afterBlurRegions
                      ? inc.verification.afterBlurRegions
                      : inc.beforeBlurRegions
                  }
                  showPrivacyBadge
                  aspectClass="aspect-[4/3]"
                />
              </button>

              <div className="flex flex-1 flex-col p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                      {inc.ticketCode} · {inc.zone}
                    </span>
                    {inc.offlinePending && (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700 whitespace-nowrap">
                        <CloudOff className="h-3 w-3" />
                        Pending Sync
                      </span>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${statusTextClass(
                      inc.status
                    )}`}
                  >
                    {statusLabelIcon(inc.status)}
                    {inc.status}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">
                    {inc.title}
                  </h3>
                  <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{inc.landmark}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                  <span>{inc.category}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    {inc.confirmations}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="tabular-nums">{formatRelativeTime(inc.reportedAt)}</span>
                </div>

                <div className="text-[11px] text-slate-500 truncate">
                  Unit: <span className="font-medium text-slate-700">{inc.assignedUnit}</span>
                </div>

                <div className="mt-auto pt-1 flex items-center gap-2">
                  {view === 'active' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenResolve(inc)}
                        className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Resolve with AI</span>
                      </button>
                      {inc.status === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => onDispatch(inc.id)}
                          title="Mark Crew Dispatched"
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Truck className="h-3.5 w-3.5 text-amber-600" />
                          <span>Dispatch</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc)}
                      className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>
                        Inspect Proof ({inc.verification?.confidence ?? 92}%)
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
