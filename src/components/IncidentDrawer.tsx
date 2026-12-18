import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudOff,
  Eye,
  EyeOff,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { Incident, IncidentStatus } from '../types';
import { formatRelativeTime, formatShortTime } from '../utils/storage';
import { PrivacyImage } from './PrivacyImage';
import { BeforeAfterSlider } from './BeforeAfterSlider';

interface IncidentDrawerProps {
  incident: Incident | null;
  onClose: () => void;
  onDispatch: (id: string) => void;
  onFlagChronic: (id: string) => void;
  onReopen: (id: string) => void;
  onOpenResolve: (incident: Incident) => void;
}

export function statusTextClass(status: IncidentStatus): string {
  switch (status) {
    case 'Resolved':
      return 'text-emerald-700';
    case 'In Progress':
      return 'text-amber-700';
    case 'Chronic':
      return 'text-rose-700';
    default:
      return 'text-indigo-700';
  }
}

export function statusLabelIcon(status: IncidentStatus) {
  switch (status) {
    case 'Resolved':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />;
    case 'In Progress':
      return <Truck className="h-3.5 w-3.5 text-amber-600 shrink-0" />;
    case 'Chronic':
      return <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />;
    default:
      return <Clock className="h-3.5 w-3.5 text-indigo-600 shrink-0" />;
  }
}

export function IncidentDrawer({
  incident,
  onClose,
  onDispatch,
  onFlagChronic,
  onReopen,
  onOpenResolve,
}: IncidentDrawerProps) {
  const [blurOn, setBlurOn] = useState(true);

  useEffect(() => {
    if (incident) {
      setBlurOn(incident.privacyBlurDefault);
    }
  }, [incident?.id]);

  useEffect(() => {
    if (!incident) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [incident, onClose]);

  if (!incident) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-incident-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Right slide-over panel */}
      <div className="animate-drawer-in relative z-10 flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl border-l border-slate-200">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                {incident.ticketCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>{incident.zone}</span>
              <span aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1 font-medium ${statusTextClass(incident.status)}`}>
                {statusLabelIcon(incident.status)}
                {incident.status}
              </span>
            </div>
            <h2
              id="drawer-incident-title"
              className="mt-1 text-lg font-semibold leading-snug text-slate-900"
            >
              {incident.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close incident details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {incident.offlinePending && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <div className="font-semibold">
                  Pending Sync{incident.pendingActionLabel ? ` — ${incident.pendingActionLabel}` : ''}
                </div>
                <div className="mt-0.5 text-amber-900/80 leading-relaxed">
                  Saved offline in IndexedDB and will auto-sync when connectivity returns.
                  {incident.clientTxId && (
                    <span className="block font-mono text-[11px] mt-1 opacity-85 truncate">
                      tx: {incident.clientTxId}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Evidence photo or Before/After */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-700">
                {incident.verification?.afterImageUrl
                  ? 'Before / After Verification'
                  : 'Captured Field Evidence'}
              </span>
              <button
                type="button"
                onClick={() => setBlurOn((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  blurOn
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {blurOn ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Privacy Blur On</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Admin Unblurred</span>
                  </>
                )}
              </button>
            </div>

            {incident.verification?.afterImageUrl ? (
              <BeforeAfterSlider
                beforeUrl={incident.beforeImageUrl}
                afterUrl={incident.verification.afterImageUrl}
                beforeBlurRegions={incident.beforeBlurRegions}
                afterBlurRegions={incident.verification.afterBlurRegions}
                blurred={blurOn}
              />
            ) : (
              <PrivacyImage
                src={incident.beforeImageUrl}
                alt={incident.title}
                blurred={blurOn}
                blurRegions={incident.beforeBlurRegions}
                showPrivacyBadge={blurOn}
                className="rounded-xl border border-slate-200"
              />
            )}

            {blurOn && (
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>
                  {incident.beforeBlurRegions.length > 0
                    ? `${incident.beforeBlurRegions.length} sensitive regions (faces/plates) redacted automatically.`
                    : 'Privacy shield active for public compliance.'}
                </span>
              </p>
            )}
          </div>

          {/* Core Triage Metrics Row (flat hairline divider layout) */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 border-y border-slate-200 py-3.5">
            <div className="pr-3">
              <div className="text-xs text-slate-500">Urgency</div>
              <div
                className={`mt-0.5 text-lg font-semibold tabular-nums ${
                  incident.urgencyScore >= 85
                    ? 'text-rose-600'
                    : incident.urgencyScore >= 70
                    ? 'text-amber-600'
                    : 'text-slate-900'
                }`}
              >
                {incident.urgencyScore}/100
              </div>
            </div>
            <div className="px-3">
              <div className="text-xs text-slate-500">AI Confidence</div>
              <div className="mt-0.5 text-lg font-semibold text-indigo-700 tabular-nums">
                {incident.aiConfidence}%
              </div>
            </div>
            <div className="pl-3">
              <div className="text-xs text-slate-500">Cluster Count</div>
              <div className="mt-0.5 inline-flex items-center gap-1 text-lg font-semibold text-slate-900 tabular-nums">
                <Users className="h-4 w-4 text-slate-400" />
                {incident.confirmations}
              </div>
            </div>
          </div>

          {/* Details */}
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 text-sm text-slate-700">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div>
                <div className="font-medium text-slate-900">{incident.landmark}</div>
                <div className="font-mono text-xs text-slate-500 tabular-nums">
                  {incident.lat.toFixed(4)}, {incident.lng.toFixed(4)} · {incident.zone}
                </div>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              {incident.description}
            </p>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-1 text-xs">
              <div>
                <dt className="text-slate-500">Category</dt>
                <dd className="font-medium text-slate-900">{incident.category}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Assigned Unit</dt>
                <dd className="font-medium text-slate-900">{incident.assignedUnit}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Reported</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {formatRelativeTime(incident.reportedAt)} · {incident.timeWindow}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Citizen Verification</dt>
                <dd className="font-medium text-slate-900 tabular-nums">
                  {incident.feedback.clearedCount} Cleared · {incident.feedback.stillThereCount} Still There
                </dd>
              </div>
            </dl>
          </div>

          {/* AI Verification Summary if present */}
          {incident.verification && (
            <div
              className={`rounded-xl border p-4 text-sm ${
                incident.verification.outcome === 'Resolved'
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                  : 'border-amber-200 bg-amber-50/70 text-amber-950'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>AI Check: {incident.verification.outcome}</span>
                <span className="font-mono text-xs tabular-nums">
                  {incident.verification.confidence}% confidence
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                {incident.verification.summary}
              </p>
            </div>
          )}

          {/* Chronological Timeline */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Audit Timeline
            </h3>
            <ol className="relative space-y-4 border-l border-slate-200 pl-4 ml-1.5">
              {incident.timeline.map((ev) => (
                <li key={ev.id} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white ${
                      ev.stage === 'After Verification'
                        ? 'bg-emerald-500'
                        : ev.stage === 'Re-opened by Citizen'
                        ? 'bg-rose-500'
                        : ev.stage === 'Crew Dispatched'
                        ? 'bg-amber-500'
                        : 'bg-indigo-500'
                    }`}
                  />
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{ev.stage}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {formatShortTime(ev.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                    {ev.note}
                  </p>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {ev.actor}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Sticky Footer Quick Actions */}
        <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 flex flex-wrap items-center gap-2.5">
          {incident.status !== 'Resolved' ? (
            <>
              <button
                type="button"
                onClick={() => onOpenResolve(incident)}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Resolve with AI</span>
              </button>
              {incident.status === 'Pending' && (
                <button
                  type="button"
                  onClick={() => onDispatch(incident.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <Truck className="h-4 w-4 text-amber-600" />
                  <span>Dispatch Unit</span>
                </button>
              )}
              {!incident.isChronic && (
                <button
                  type="button"
                  onClick={() => onFlagChronic(incident.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50 transition-colors whitespace-nowrap"
                >
                  <AlertTriangle className="h-4 w-4" />
                  <span>Flag Chronic</span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => onReopen(incident.id)}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4 text-rose-600" />
              <span>Re-open Ticket for Re-check</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
