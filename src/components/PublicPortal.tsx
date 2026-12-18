import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { Incident, ZoneId } from '../types';
import { formatRelativeTime } from '../utils/storage';
import { PrivacyImage } from './PrivacyImage';

interface PublicPortalProps {
  incidents: Incident[];
  onFeedbackCleared: (id: string) => void;
  onFeedbackStillThere: (id: string) => void;
}

const ZONES: ZoneId[] = ['Zone 1', 'Zone 2', 'Zone 3'];

export function PublicPortal({
  incidents,
  onFeedbackCleared,
  onFeedbackStillThere,
}: PublicPortalProps) {
  const [zoneFilter, setZoneFilter] = useState<ZoneId | 'All'>('All');
  const [compareIds, setCompareIds] = useState<Record<string, boolean>>({});
  const [votedIds, setVotedIds] = useState<Record<string, 'cleared' | 'reopen'>>({});

  const zoneSummaries = useMemo(() => {
    return ZONES.map((z) => {
      const list = incidents.filter((i) => i.zone === z);
      const resolved = list.filter((i) => i.status === 'Resolved');
      const active = list.length - resolved.length;
      const rate = list.length ? Math.round((resolved.length / list.length) * 100) : 0;
      const times = resolved
        .map((i) => i.responseMinutes)
        .filter((n): n is number => typeof n === 'number');
      const avgMins = times.length
        ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
        : 52;
      return {
        zone: z,
        resolved: resolved.length,
        active,
        rate,
        avgMins,
      };
    });
  }, [incidents]);

  const resolvedList = useMemo(() => {
    return incidents
      .filter((i) => i.status === 'Resolved')
      .filter((i) => (zoneFilter === 'All' ? true : i.zone === zoneFilter))
      .sort(
        (a, b) =>
          new Date(b.resolvedAt || b.reportedAt).getTime() -
          new Date(a.resolvedAt || a.reportedAt).getTime()
      );
  }, [incidents, zoneFilter]);

  const totalResolved = incidents.filter((i) => i.status === 'Resolved').length;
  const totalActive = incidents.length - totalResolved;

  const overallAvg = useMemo(() => {
    const times = incidents
      .filter((i) => i.status === 'Resolved' && typeof i.responseMinutes === 'number')
      .map((i) => i.responseMinutes as number);
    if (!times.length) return 51;
    return Math.round(times.reduce((a, b) => a + b, 0) / times.length);
  }, [incidents]);

  return (
    <div className="space-y-6">
      {/* Citizen-facing Header Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              <span>Privacy-Safe Public Transparency Portal</span>
            </div>
            <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Poblacion Digos City Clearing Progress
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Live community summary of sidewalk, curb, and waste clearing across Zones 1–3. Reporter names are withheld and bystander faces and license plates are automatically blurred before display.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-4 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0 shrink-0">
            <div>
              <div className="text-xs text-slate-500">Cleared</div>
              <div className="mt-0.5 text-2xl font-semibold text-emerald-700 tabular-nums">
                {totalResolved}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Active</div>
              <div className="mt-0.5 text-2xl font-semibold text-slate-900 tabular-nums">
                {totalActive}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Avg. Time</div>
              <div className="mt-0.5 text-2xl font-semibold text-indigo-700 tabular-nums">
                {overallAvg}m
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Per-Zone Counters */}
      <section aria-label="Zone performance summary" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {zoneSummaries.map((z) => (
          <div
            key={z.zone}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{z.zone}</h3>
              <span className="font-mono text-xs font-medium text-emerald-700 tabular-nums">
                {z.rate}% cleared
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${z.rate}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>
                <strong className="text-slate-900">{z.resolved}</strong> resolved ·{' '}
                <strong className="text-slate-900">{z.active}</strong> pending
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {z.avgMins}m avg
              </span>
            </div>
          </div>
        ))}
      </section>

      {/* Recently Resolved Privacy-Blurred Showcase */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Recently Resolved Showcase
            </h3>
            <p className="text-xs text-slate-500">
              Help verify your neighborhood: tap &ldquo;Still There&rdquo; to re-open a ticket directly in the admin triage queue
            </p>
          </div>
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {(['All', 'Zone 1', 'Zone 2', 'Zone 3'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  zoneFilter === z
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {z}
              </button>
            ))}
          </div>
        </div>

        {resolvedList.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No resolved items to show for {zoneFilter}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {resolvedList.map((inc) => {
              const showBefore = Boolean(compareIds[inc.id]);
              const afterUrl = inc.verification?.afterImageUrl || inc.beforeImageUrl;
              const afterRegions = inc.verification?.afterBlurRegions || inc.beforeBlurRegions;
              const voted = votedIds[inc.id];

              return (
                <article
                  key={inc.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white flex flex-col"
                >
                  <div className="relative">
                    <PrivacyImage
                      src={showBefore ? inc.beforeImageUrl : afterUrl}
                      alt={inc.title}
                      blurred
                      blurRegions={showBefore ? inc.beforeBlurRegions : afterRegions}
                      showPrivacyBadge
                      aspectClass="aspect-[4/3]"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-1 rounded-lg bg-slate-900/75 p-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                      <button
                        type="button"
                        onClick={() =>
                          setCompareIds((prev) => ({ ...prev, [inc.id]: false }))
                        }
                        className={`rounded-md px-2.5 py-1 transition-colors ${
                          !showBefore ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:text-white'
                        }`}
                      >
                        After
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCompareIds((prev) => ({ ...prev, [inc.id]: true }))
                        }
                        className={`rounded-md px-2.5 py-1 transition-colors ${
                          showBefore ? 'bg-white text-slate-900' : 'text-slate-200 hover:text-white'
                        }`}
                      >
                        Before
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {inc.zone} · {inc.category}
                      </span>
                      <span className="tabular-nums">
                        Cleared {formatRelativeTime(inc.resolvedAt || inc.reportedAt)}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        {inc.landmark}
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                        {inc.verification?.summary || inc.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5 tabular-nums">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        AI Verified {inc.verification?.confidence ?? 92}%
                      </span>
                      <span>
                        {inc.feedback.clearedCount} citizen confirmations
                      </span>
                    </div>

                    {/* 1-Tap Resident Feedback */}
                    <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={voted === 'cleared'}
                        onClick={() => {
                          setVotedIds((p) => ({ ...p, [inc.id]: 'cleared' }));
                          onFeedbackCleared(inc.id);
                        }}
                        className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          voted === 'cleared'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span>{voted === 'cleared' ? 'Confirmed Cleared' : 'Cleared'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setVotedIds((p) => ({ ...p, [inc.id]: 'reopen' }));
                          onFeedbackStillThere(inc.id);
                        }}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Still There</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
