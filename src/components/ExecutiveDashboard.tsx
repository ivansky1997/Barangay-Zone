import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  LinearScale,
  Tooltip,
} from 'chart.js';
import {
  ArrowUpRight,
  Clock,
  CloudOff,
  Eye,
  EyeOff,
  Filter,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Incident,
  IncidentCategory,
  IncidentStatus,
  TimeWindow,
  ZoneId,
} from '../types';
import { formatRelativeTime } from '../utils/storage';
import { PrivacyImage } from './PrivacyImage';
import { statusLabelIcon, statusTextClass } from './IncidentDrawer';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip
);

interface ExecutiveDashboardProps {
  incidents: Incident[];
  offlineQueueCount: number;
  selectedZone: ZoneId | 'All';
  searchQuery: string;
  onSelectIncident: (incident: Incident) => void;
  onOpenReport: () => void;
  onOpenMap: () => void;
  onSyncNow: () => void;
}

const TIME_WINDOWS: TimeWindow[] = [
  'Morning Rush',
  'Midday',
  'Afternoon Rush',
  'Night',
];

const CATEGORIES: IncidentCategory[] = [
  'Illegal Parking',
  'Sidewalk Obstruction',
  'Waste Hotspot',
];

export function ExecutiveDashboard({
  incidents,
  offlineQueueCount,
  selectedZone,
  searchQuery,
  onSelectIncident,
  onOpenReport,
  onOpenMap,
  onSyncNow,
}: ExecutiveDashboardProps) {
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | 'All'>('All');
  const [publicPreviewBlur, setPublicPreviewBlur] = useState(true);

  const timeChartRef = useRef<HTMLCanvasElement | null>(null);
  const categoryChartRef = useRef<HTMLCanvasElement | null>(null);
  const timeChartInstance = useRef<Chart | null>(null);
  const categoryChartInstance = useRef<Chart | null>(null);

  const zoneScoped = useMemo(() => {
    if (selectedZone === 'All') return incidents;
    return incidents.filter((i) => i.zone === selectedZone);
  }, [incidents, selectedZone]);

  const metrics = useMemo(() => {
    const active = zoneScoped.filter((i) => i.status !== 'Resolved').length;
    const resolved = zoneScoped.filter((i) => i.status === 'Resolved');
    const resolvedPct = zoneScoped.length
      ? Math.round((resolved.length / zoneScoped.length) * 100)
      : 0;
    const chronic = zoneScoped.filter(
      (i) => i.isChronic || i.confirmations >= 3
    ).length;
    const withResponse = resolved.filter(
      (i) => typeof i.responseMinutes === 'number'
    );
    const avgResponse = withResponse.length
      ? Math.round(
          withResponse.reduce((sum, i) => sum + (i.responseMinutes || 0), 0) /
            withResponse.length
        )
      : 48;

    return {
      active,
      resolvedCount: resolved.length,
      resolvedPct,
      chronic,
      avgResponse,
    };
  }, [zoneScoped]);

  const timeCounts = useMemo(() => {
    return TIME_WINDOWS.map(
      (w) => zoneScoped.filter((i) => i.timeWindow === w).length
    );
  }, [zoneScoped]);

  const categoryCounts = useMemo(() => {
    return CATEGORIES.map(
      (c) => zoneScoped.filter((i) => i.category === c).length
    );
  }, [zoneScoped]);

  // Dynamic AI patrol recommendation based on current zone data
  const patrolAdvice = useMemo(() => {
    const topWindowIdx = timeCounts.indexOf(Math.max(...timeCounts));
    const topWindow = TIME_WINDOWS[topWindowIdx] || 'Morning Rush';
    const topZone =
      selectedZone !== 'All'
        ? selectedZone
        : (['Zone 1', 'Zone 2', 'Zone 3'] as ZoneId[]).sort(
            (a, b) =>
              incidents.filter((i) => i.zone === b && i.status !== 'Resolved')
                .length -
              incidents.filter((i) => i.zone === a && i.status !== 'Resolved')
                .length
          )[0];

    const windowLabel =
      topWindow === 'Morning Rush'
        ? '6:30–8:30 AM Market & School Rush'
        : topWindow === 'Afternoon Rush'
        ? '4:00–6:30 PM Dismissal & Commuter Rush'
        : topWindow === 'Midday'
        ? '11:30 AM–1:30 PM Commercial Delivery Peak'
        : '8:00–11:00 PM Late-Night Haul-Out Watch';

    const corridor =
      topZone === 'Zone 2'
        ? 'Zone 2 Public Market West Corridor'
        : topZone === 'Zone 1'
        ? 'Zone 1 Rizal Ave & Central School Drop-Off'
        : 'Zone 3 Palengke Corner & Quezon Ave Drainage Curb';

    return {
      heading: `${windowLabel}: Deploy 2 tanod units along ${corridor}`,
      detail: `Derived from ${zoneScoped.filter((i) => i.timeWindow === topWindow).length} logged reports and ${metrics.chronic} repeat hotspot clusters. Prioritizing proactive ordinance advisories reduces curb blockages before peak congestion.`,
    };
  }, [timeCounts, selectedZone, incidents, zoneScoped, metrics.chronic]);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...zoneScoped]
      .filter((i) => (statusFilter === 'All' ? true : i.status === statusFilter))
      .filter((i) => {
        if (!q) return true;
        return (
          i.ticketCode.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.landmark.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q) ||
          i.zone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'Resolved' && b.status !== 'Resolved') return 1;
        if (a.status !== 'Resolved' && b.status === 'Resolved') return -1;
        return b.urgencyScore - a.urgencyScore;
      });
  }, [zoneScoped, statusFilter, searchQuery]);

  // Mount / update Bar chart (Reports by Time Window)
  useEffect(() => {
    if (!timeChartRef.current) return;
    if (timeChartInstance.current) {
      timeChartInstance.current.destroy();
    }

    timeChartInstance.current = new Chart(timeChartRef.current, {
      type: 'bar',
      data: {
        labels: ['Morning Rush', 'Midday', 'Afternoon Rush', 'Night'],
        datasets: [
          {
            label: 'Reports',
            data: timeCounts,
            backgroundColor: ['#4F46E5', '#64748B', '#F59E0B', '#0F172A'],
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 44,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 8,
            titleFont: { family: 'Plus Jakarta Sans', size: 12 },
            bodyFont: { family: 'JetBrains Mono', size: 12 },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#64748B',
              font: { family: 'Plus Jakarta Sans', size: 12 },
            },
            border: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: {
              stepSize: 1,
              color: '#64748B',
              font: { family: 'JetBrains Mono', size: 11 },
            },
            grid: {
              color: '#F1F5F9',
            },
            border: { display: false },
          },
        },
      },
    });

    return () => {
      timeChartInstance.current?.destroy();
    };
  }, [timeCounts]);

  // Mount / update Doughnut chart (Category Breakdown)
  useEffect(() => {
    if (!categoryChartRef.current) return;
    if (categoryChartInstance.current) {
      categoryChartInstance.current.destroy();
    }

    categoryChartInstance.current = new Chart(categoryChartRef.current, {
      type: 'doughnut',
      data: {
        labels: CATEGORIES,
        datasets: [
          {
            data: categoryCounts,
            backgroundColor: ['#EF4444', '#F59E0B', '#10B981'],
            borderColor: '#FFFFFF',
            borderWidth: 3,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 8,
            titleFont: { family: 'Plus Jakarta Sans', size: 12 },
            bodyFont: { family: 'JetBrains Mono', size: 12 },
          },
        },
      },
    });

    return () => {
      categoryChartInstance.current?.destroy();
    };
  }, [categoryCounts]);

  const totalCat = categoryCounts.reduce((a, b) => a + b, 0) || 1;
  const catColors = ['bg-rose-500', 'bg-amber-500', 'bg-emerald-500'];

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section aria-label="Operational metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Active Incidents</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {metrics.active}
            </span>
            <span className="text-xs text-slate-500">open</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Resolved Today</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums">
              {metrics.resolvedPct}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.resolvedCount}/{zoneScoped.length}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Chronic Hotspots</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-rose-600 tabular-nums">
              {metrics.chronic}
            </span>
            <span className="text-xs text-slate-500">3+ repeats</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Avg. Response</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {metrics.avgResponse}m
            </span>
            <span className="text-xs text-slate-500">to verify</span>
          </div>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 sm:col-span-1">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>Offline Queue</span>
            {offlineQueueCount > 0 && (
              <CloudOff className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                offlineQueueCount > 0 ? 'text-amber-600' : 'text-slate-900'
              }`}
            >
              {offlineQueueCount}
            </span>
            {offlineQueueCount > 0 ? (
              <button
                type="button"
                onClick={onSyncNow}
                className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
              >
                Sync Now
              </button>
            ) : (
              <span className="text-xs text-emerald-700">Synced</span>
            )}
          </div>
        </div>
      </section>

      {/* AI Patrol Shift Recommendation Banner */}
      <section className="flex flex-col gap-4 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-indigo-700">
              AI Patrol Shift Recommendation
            </div>
            <h2 className="mt-0.5 text-sm font-semibold text-slate-900 sm:text-base">
              {patrolAdvice.heading}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 max-w-3xl">
              {patrolAdvice.detail}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenMap}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors whitespace-nowrap"
        >
          <span>Inspect Hotspot Map</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Analytics Row */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Reports by Time Window
              </h3>
              <p className="text-xs text-slate-500">
                Distribution across rush hours ({selectedZone === 'All' ? 'Zones 1–3' : selectedZone})
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {zoneScoped.length} total
            </span>
          </div>
          <div className="h-[220px] w-full">
            <canvas ref={timeChartRef} aria-label="Reports by time window bar chart" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Category Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Share of classified ordinance reports
            </p>
          </div>
          <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
            <div className="relative mx-auto h-[180px] w-[180px]">
              <canvas ref={categoryChartRef} aria-label="Incident category breakdown chart" />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-semibold text-slate-900 tabular-nums">
                  {zoneScoped.length}
                </span>
                <span className="text-[11px] text-slate-500">Reports</span>
              </div>
            </div>
            <div className="space-y-3">
              {CATEGORIES.map((cat, idx) => {
                const count = categoryCounts[idx];
                const pct = Math.round((count / totalCat) * 100);
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <span className={`h-2.5 w-2.5 rounded-sm ${catColors[idx]}`} />
                        {cat}
                      </span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${catColors[idx]}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Live Triage Queue */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Live Triage Queue
            </h3>
            <p className="text-xs text-slate-500">
              Sorted by urgency score · Click any ticket to inspect timeline and dispatch
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented status filter */}
            <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
              {(['All', 'Chronic', 'Pending', 'In Progress', 'Resolved'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              onClick={() => setPublicPreviewBlur((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                publicPreviewBlur
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {publicPreviewBlur ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Preview Blur On</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Admin Unblurred</span>
                </>
              )}
            </button>
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Filter className="h-8 w-8 text-slate-300" />
            <h4 className="mt-3 text-sm font-semibold text-slate-900">
              No matching incidents
            </h4>
            <p className="mt-1 text-xs text-slate-500 max-w-sm">
              Try switching the zone or status filter, or file a new report to add it to the triage queue.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStatusFilter('All')}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filter
              </button>
              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                New Report
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 pl-5 pr-3">Incident</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Urgency</th>
                    <th className="px-3 py-2.5">Zone</th>
                    <th className="px-3 py-2.5">Confirmations</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Logged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredQueue.map((inc) => (
                    <tr
                      key={inc.id}
                      onClick={() => onSelectIncident(inc)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-[260px]">
                          <PrivacyImage
                            src={inc.beforeImageUrl}
                            alt={inc.title}
                            blurred={publicPreviewBlur}
                            blurRegions={inc.beforeBlurRegions}
                            aspectClass="h-11 w-14 shrink-0"
                            className="rounded-lg border border-slate-200"
                            compact
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono font-medium text-slate-700 tabular-nums">
                                {inc.ticketCode}
                              </span>
                              {inc.offlinePending && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-medium text-amber-700 whitespace-nowrap">
                                    <CloudOff className="h-3 w-3" />
                                    Pending Sync
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{inc.landmark}</span>
                            </div>
                            <div className="truncate font-medium text-slate-900 max-w-[300px]">
                              {inc.title}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {inc.category}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-7 font-mono text-xs font-semibold tabular-nums ${
                              inc.urgencyScore >= 85
                                ? 'text-rose-600'
                                : inc.urgencyScore >= 70
                                ? 'text-amber-600'
                                : 'text-slate-700'
                            }`}
                          >
                            {inc.urgencyScore}
                          </span>
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                inc.urgencyScore >= 85
                                  ? 'bg-rose-500'
                                  : inc.urgencyScore >= 70
                                  ? 'bg-amber-500'
                                  : 'bg-indigo-500'
                              }`}
                              style={{ width: `${inc.urgencyScore}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-700 whitespace-nowrap">
                        {inc.zone}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-slate-400" />
                          {inc.confirmations}{' '}
                          {inc.confirmations === 1 ? 'report' : 'merged'}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusTextClass(
                            inc.status
                          )}`}
                        >
                          {statusLabelIcon(inc.status)}
                          {inc.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-400" />
                          {formatRelativeTime(inc.reportedAt)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredQueue.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => onSelectIncident(inc)}
                  className="flex w-full items-start gap-3 p-4 text-left hover:bg-slate-50 transition-colors"
                >
                  <PrivacyImage
                    src={inc.beforeImageUrl}
                    alt={inc.title}
                    blurred={publicPreviewBlur}
                    blurRegions={inc.beforeBlurRegions}
                    aspectClass="h-16 w-20 shrink-0"
                    className="rounded-lg border border-slate-200"
                    compact
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5 font-mono font-medium text-slate-700 tabular-nums">
                        <span>{inc.ticketCode} · {inc.zone}</span>
                        {inc.offlinePending && (
                          <span className="inline-flex items-center gap-0.5 font-sans font-semibold text-amber-700">
                            <CloudOff className="h-3 w-3" />
                            Pending Sync
                          </span>
                        )}
                      </span>
                      <span className="tabular-nums">{formatRelativeTime(inc.reportedAt)}</span>
                    </div>
                    <div className="line-clamp-2 text-sm font-medium text-slate-900 leading-snug">
                      {inc.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="text-slate-600">{inc.category}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${statusTextClass(
                          inc.status
                        )}`}
                      >
                        {statusLabelIcon(inc.status)}
                        {inc.status}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        U:{inc.urgencyScore}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-600 tabular-nums">
                        {inc.confirmations} rep.
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
