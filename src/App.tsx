/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Database,
  Globe2,
  LayoutDashboard,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  AppTab,
  BlurRegion,
  Incident,
  IncidentCategory,
  OfflineQueueEntry,
  TimeWindow,
  ToastMessage,
  VerificationOutcome,
  ZoneId,
} from './types';
import { SEED_INCIDENTS } from './data/seedIncidents';
import { formatShortTime, nextTicketCode } from './utils/storage';
import {
  dbLoadQueue,
  dbLoadSyncedTxIds,
  dbSaveIncidents,
  dbSaveQueue,
  dbSaveSyncedTxIds,
  generateClientTxId,
} from './utils/offlineDb';
import { ADMIN_EMAIL, auth, googleProvider } from './lib/firebase';
import {
  fsCheckSeeded,
  fsCreateIncident,
  fsDispatchIncident,
  fsFeedbackCleared,
  fsFlagChronic,
  fsMergeConfirmation,
  fsReopenIncident,
  fsResolveIncident,
  fsSeedDemoIncidents,
  subscribeToIncidents,
} from './services/incidentService';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { ExecutiveDashboard } from './components/ExecutiveDashboard';
import { GisHotspotMap } from './components/GisHotspotMap';
import { ReportIntake } from './components/ReportIntake';
import { ResolutionDesk } from './components/ResolutionDesk';
import { PublicPortal } from './components/PublicPortal';
import { IncidentDrawer } from './components/IncidentDrawer';
import { ResolutionModal } from './components/ResolutionModal';
import { ToastContainer } from './components/Toast';
import {
  MobileInstallBanner,
  PWAInstallButton,
} from './components/PWAInstallPrompt';
import { AuthButton } from './components/AuthButton';

const NAV_ITEMS: {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Executive Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'GIS Hotspot Map', shortLabel: 'Map', icon: MapIcon },
  { id: 'report', label: 'Report Incident', shortLabel: 'Report', icon: Plus },
  { id: 'resolve', label: 'Resolution Desk', shortLabel: 'Resolve', icon: CheckSquare },
  { id: 'public', label: 'Public Portal', shortLabel: 'Public', icon: Globe2 },
];

export default function App() {
  const isRealOnline = useNetworkStatus();
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const isOffline = !isRealOnline || simulatedOffline;

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const isAdmin = Boolean(
    user && user.emailVerified && user.email === ADMIN_EMAIL
  );

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedZone, setSelectedZone] = useState<ZoneId | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [queueExpanded, setQueueExpanded] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [cloudIncidents, setCloudIncidents] = useState<Incident[]>([]);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [alreadySeeded, setAlreadySeeded] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueEntry[]>([]);
  const [syncedTxIds, setSyncedTxIds] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);

  const [drawerIncidentId, setDrawerIncidentId] = useState<string | null>(null);
  const [resolveIncident, setResolveIncident] = useState<Incident | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const wasOfflineRef = useRef(isOffline);

  const pushToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'success'
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Check seed sentinel when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    void fsCheckSeeded().then((seeded) => setAlreadySeeded(seeded));
  }, [authReady, user]);

  // Hydrate offline queue from IndexedDB
  useEffect(() => {
    let active = true;
    Promise.all([dbLoadQueue(), dbLoadSyncedTxIds()]).then(
      ([loadedQueue, loadedTxIds]) => {
        if (!active) return;
        setOfflineQueue(loadedQueue);
        setSyncedTxIds(loadedTxIds);
        setHydrated(true);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  // Live real-time Firestore subscription (privacy-safe public records)
  useEffect(() => {
    const unsubscribe = subscribeToIncidents(
      (items) => {
        setCloudIncidents(items);
        setCloudLoaded(true);
        void dbSaveIncidents(items);
      },
      (error) => {
        setCloudLoaded(true);
        console.error('Firestore live subscription error:', error);
      }
    );
    return unsubscribe;
  }, []);

  // Persist offline queue changes to IndexedDB + localStorage
  useEffect(() => {
    if (!hydrated) return;
    void dbSaveQueue(offlineQueue);
  }, [offlineQueue, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void dbSaveSyncedTxIds(syncedTxIds);
  }, [syncedTxIds, hydrated]);

  // Merge live Firestore incidents with optimistic offline queue items
  const incidents = useMemo(() => {
    const base =
      cloudIncidents.length > 0
        ? cloudIncidents
        : cloudLoaded
        ? SEED_INCIDENTS
        : SEED_INCIDENTS;

    const map = new Map<string, Incident>();
    base.forEach((inc) => map.set(inc.id, inc));

    for (const entry of offlineQueue) {
      if (entry.type === 'CREATE_INCIDENT' && entry.incident) {
        map.set(entry.incident.id, {
          ...entry.incident,
          offlinePending: true,
          clientTxId: entry.client_tx_id,
          pendingActionLabel: 'New Report',
        });
      } else if (entry.type === 'MERGE_CONFIRMATION' && entry.mergePayload) {
        const existing = map.get(entry.mergePayload.incidentId);
        if (existing) {
          const nextCount = existing.confirmations + 1;
          map.set(existing.id, {
            ...existing,
            confirmations: nextCount,
            isChronic: existing.isChronic || nextCount >= 3,
            status: nextCount >= 3 && existing.status !== 'Resolved' ? 'Chronic' : existing.status,
            urgencyScore: Math.min(99, existing.urgencyScore + 3),
            offlinePending: true,
            clientTxId: entry.client_tx_id,
            pendingActionLabel: 'Confirmation',
          });
        }
      } else if (entry.type === 'RESOLVE_INCIDENT' && entry.resolvePayload) {
        const existing = map.get(entry.resolvePayload.incidentId);
        if (existing) {
          const isResolved = entry.resolvePayload.outcome === 'Resolved';
          map.set(existing.id, {
            ...existing,
            status: isResolved ? 'Resolved' : 'In Progress',
            resolvedAt: isResolved ? entry.createdAt : undefined,
            verification: {
              outcome: entry.resolvePayload.outcome,
              confidence: entry.resolvePayload.confidence,
              summary: entry.resolvePayload.summary,
              checkedAt: entry.createdAt,
              afterImageUrl: entry.resolvePayload.afterImageUrl,
              afterBlurRegions: entry.resolvePayload.afterBlurRegions,
            },
            offlinePending: true,
            clientTxId: entry.client_tx_id,
            pendingActionLabel: 'Resolution Proof',
          });
        }
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime()
    );
  }, [cloudIncidents, cloudLoaded, offlineQueue]);

  const usingSeedPreview = cloudLoaded && cloudIncidents.length === 0;

  const drawerIncident =
    incidents.find((i) => i.id === drawerIncidentId) || null;

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('Signed in with Google', 'Real-time writes are now enabled.', 'success');
    } catch (error) {
      pushToast(
        'Sign-in cancelled',
        error instanceof Error ? error.message : 'Unable to complete Google sign-in.',
        'warning'
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    pushToast('Signed out', 'Viewing live public data in read-only mode.', 'info');
  };

  const requireAuth = useCallback(
    async (actionName: string): Promise<boolean> => {
      if (user) return true;
      pushToast(
        'Sign in required',
        `Please sign in with Google to ${actionName}.`,
        'warning'
      );
      return false;
    },
    [user, pushToast]
  );

  // Explicit one-time admin seed action into Firestore
  const handleSeedCloud = async () => {
    if (!isAdmin) {
      pushToast(
        'Admin required',
        'Sign in with the admin Google account to load seed records.',
        'warning'
      );
      return;
    }
    setSeeding(true);
    try {
      const count = await fsSeedDemoIncidents();
      setAlreadySeeded(true);
      pushToast(
        `Seeded ${count} live tickets`,
        'Poblacion Digos City records are now syncing in real time via Firestore.',
        'success'
      );
    } catch (error) {
      pushToast(
        'Seed failed',
        error instanceof Error ? error.message : 'Check Firestore permissions.',
        'error'
      );
    } finally {
      setSeeding(false);
    }
  };

  // Sync queued IndexedDB mutations to Firestore idempotently
  const syncQueue = useCallback(
    async (source: 'auto' | 'manual') => {
      if (offlineQueue.length === 0 || syncing) return;
      if (!user) {
        if (source === 'manual') {
          pushToast(
            'Sign in to sync',
            'Your queued items remain safe locally. Sign in with Google to push to Firestore.',
            'warning'
          );
        }
        return;
      }

      setSyncing(true);
      const known = new Set(syncedTxIds);
      const remaining: OfflineQueueEntry[] = [];
      const newlySynced: string[] = [];

      for (const entry of offlineQueue) {
        if (known.has(entry.client_tx_id)) {
          continue;
        }
        try {
          if (entry.type === 'CREATE_INCIDENT' && entry.incident) {
            await fsCreateIncident({
              ...entry.incident,
              clientTxId: entry.client_tx_id,
            });
          } else if (entry.type === 'MERGE_CONFIRMATION' && entry.mergePayload) {
            const target = cloudIncidents.find(
              (i) => i.id === entry.mergePayload?.incidentId
            );
            if (target) {
              await fsMergeConfirmation(
                target,
                entry.mergePayload.note,
                entry.client_tx_id
              );
            }
          } else if (entry.type === 'RESOLVE_INCIDENT' && entry.resolvePayload) {
            const target = cloudIncidents.find(
              (i) => i.id === entry.resolvePayload?.incidentId
            );
            if (target) {
              await fsResolveIncident(
                target,
                entry.resolvePayload,
                entry.client_tx_id
              );
            }
          }
          newlySynced.push(entry.client_tx_id);
        } catch (err) {
          console.error('Failed to sync offline tx:', entry.client_tx_id, err);
          remaining.push(entry);
        }
      }

      if (newlySynced.length > 0) {
        setSyncedTxIds((prev) => [...prev, ...newlySynced]);
      }
      setOfflineQueue(remaining);
      setSyncing(false);
      if (remaining.length === 0) setQueueExpanded(false);

      if (newlySynced.length > 0) {
        pushToast(
          source === 'auto'
            ? `Auto-synced ${newlySynced.length} ${newlySynced.length === 1 ? 'item' : 'items'} to Firestore`
            : `Synced ${newlySynced.length} ${newlySynced.length === 1 ? 'item' : 'items'} to Firestore`,
          remaining.length > 0
            ? `${remaining.length} item(s) still queued.`
            : 'All queued reports are now live across devices.',
          'success'
        );
      } else if (remaining.length > 0) {
        pushToast(
          'Sync incomplete',
          'Some items could not sync yet. They remain safe in IndexedDB.',
          'warning'
        );
      }
    },
    [offlineQueue, syncing, user, syncedTxIds, cloudIncidents, pushToast]
  );

  // Automatic sync when connectivity returns
  useEffect(() => {
    const returnedOnline = wasOfflineRef.current && !isOffline;
    wasOfflineRef.current = isOffline;

    if (hydrated && returnedOnline && offlineQueue.length > 0) {
      void syncQueue('auto');
    } else if (hydrated && returnedOnline) {
      pushToast('Connection restored', 'Live Firestore sync active.', 'info');
    }
  }, [isOffline, hydrated, offlineQueue.length, syncQueue, pushToast]);

  const handleManualSyncNow = () => {
    if (simulatedOffline && isRealOnline) {
      setSimulatedOffline(false);
      void syncQueue('manual');
      return;
    }
    if (!isRealOnline) {
      pushToast(
        'Still offline',
        'Connect to a network to sync queued items.',
        'warning'
      );
      return;
    }
    void syncQueue('manual');
  };

  const handleCreateIncident = async (payload: {
    title: string;
    category: IncidentCategory;
    zone: ZoneId;
    landmark: string;
    description: string;
    lat: number;
    lng: number;
    urgencyScore: number;
    aiConfidence: number;
    assignedUnit: string;
    timeWindow: TimeWindow;
    beforeImageUrl: string;
    beforeBlurRegions: BlurRegion[];
    privacyBlurDefault: boolean;
  }) => {
    const nowIso = new Date().toISOString();
    const ticketCode = nextTicketCode(
      incidents,
      offlineQueue.map((e) => e.incident).filter((i): i is Incident => Boolean(i))
    );
    const clientTxId = generateClientTxId('rep');

    const newIncident: Incident = {
      id: `inc-${Date.now()}`,
      ticketCode,
      title: payload.title,
      category: payload.category,
      status: 'Pending',
      zone: payload.zone,
      landmark: payload.landmark,
      description: payload.description,
      lat: payload.lat,
      lng: payload.lng,
      urgencyScore: payload.urgencyScore,
      aiConfidence: payload.aiConfidence,
      assignedUnit: payload.assignedUnit,
      confirmations: 1,
      timeWindow: payload.timeWindow,
      reportedAt: nowIso,
      beforeImageUrl: payload.beforeImageUrl,
      beforeBlurRegions: payload.beforeBlurRegions,
      privacyBlurDefault: payload.privacyBlurDefault,
      reporterAlias: 'Field Intake Submission',
      isChronic: false,
      offlinePending: isOffline,
      clientTxId,
      pendingActionLabel: isOffline ? 'New Report' : undefined,
      feedback: { clearedCount: 0, stillThereCount: 0 },
      timeline: [
        {
          id: `t-${Date.now()}-1`,
          stage: isOffline ? 'Queued Offline' : 'Reported',
          timestamp: nowIso,
          note: isOffline
            ? `Saved to IndexedDB queue (tx: ${clientTxId}).`
            : 'Submitted via mobile field intake wizard.',
          actor: 'Field Reporter',
        },
        {
          id: `t-${Date.now()}-2`,
          stage: 'AI Triaged',
          timestamp: nowIso,
          note: `Classified as ${payload.category} (${payload.aiConfidence}% confidence). Privacy blur ${
            payload.privacyBlurDefault ? 'enabled' : 'disabled'
          }.`,
          actor: 'SmartPoblacion AI',
        },
      ],
    };

    if (isOffline || !user) {
      if (!user && !isOffline) {
        pushToast(
          'Saved locally (Sign in to sync)',
          'Sign in with Google and click Sync Now to publish this ticket to Firestore.',
          'warning'
        );
      } else {
        pushToast(
          `${ticketCode} queued offline`,
          `Saved in IndexedDB (${clientTxId}) with Pending Sync status.`,
          'warning'
        );
      }
      setOfflineQueue((prev) => [
        ...prev,
        {
          client_tx_id: clientTxId,
          type: 'CREATE_INCIDENT',
          label: `New Report ${ticketCode}`,
          summary: `${payload.category} · ${payload.zone}`,
          createdAt: nowIso,
          status: 'pending',
          incident: newIncident,
        },
      ]);
      return;
    }

    try {
      await fsCreateIncident(newIncident);
      pushToast(
        `${ticketCode} synced live`,
        `Saved to Firestore and routed to ${payload.assignedUnit}.`,
        'success'
      );
    } catch (error) {
      pushToast(
        'Could not save to cloud',
        error instanceof Error ? error.message : 'Saved to offline queue instead.',
        'error'
      );
    }
  };

  const handleMergeDuplicate = async (existingId: string, note: string) => {
    const target = incidents.find((i) => i.id === existingId);
    if (!target) return;
    const clientTxId = generateClientTxId('conf');
    const nowIso = new Date().toISOString();

    if (isOffline || usingSeedPreview || !user) {
      setOfflineQueue((prev) => [
        ...prev,
        {
          client_tx_id: clientTxId,
          type: 'MERGE_CONFIRMATION',
          label: `Confirm ${target.ticketCode}`,
          summary: `Confirmation #${target.confirmations + 1}`,
          createdAt: nowIso,
          status: 'pending',
          mergePayload: {
            incidentId: target.id,
            ticketCode: target.ticketCode,
            note,
          },
        },
      ]);
      pushToast(
        `Confirmation queued locally`,
        `Linked to ${target.ticketCode} (${clientTxId}).`,
        'warning'
      );
      return;
    }

    try {
      await fsMergeConfirmation(target, note, clientTxId);
      pushToast(
        `Merged into ${target.ticketCode}`,
        'Live confirmation count updated across devices.',
        'info'
      );
    } catch (error) {
      pushToast(
        'Merge failed',
        error instanceof Error ? error.message : 'Check permissions.',
        'error'
      );
    }
  };

  const handleDispatch = async (id: string) => {
    const target = incidents.find((i) => i.id === id);
    if (!target) return;
    if (!(await requireAuth('dispatch a unit'))) return;
    if (usingSeedPreview) {
      pushToast('Load live seed first', 'Click Load Live Data as admin to persist updates to Firestore.', 'warning');
      return;
    }
    try {
      await fsDispatchIncident(target);
      pushToast('Unit dispatched', 'Ticket status updated live.', 'info');
    } catch (error) {
      pushToast(
        'Dispatch failed',
        error instanceof Error ? error.message : 'Requires admin or ticket owner.',
        'error'
      );
    }
  };

  const handleFlagChronic = async (id: string) => {
    const target = incidents.find((i) => i.id === id);
    if (!target) return;
    if (!(await requireAuth('flag a chronic hotspot'))) return;
    if (usingSeedPreview) {
      pushToast('Load live seed first', 'Click Load Live Data as admin to persist updates.', 'warning');
      return;
    }
    try {
      await fsFlagChronic(target);
      pushToast('Flagged as Chronic Hotspot', 'Updated live on the GIS Hotspot Map.', 'warning');
    } catch (error) {
      pushToast(
        'Action denied',
        error instanceof Error ? error.message : 'Requires admin or ticket owner.',
        'error'
      );
    }
  };

  const handleCompleteResolution = async (
    incidentId: string,
    result: {
      outcome: VerificationOutcome;
      confidence: number;
      summary: string;
      afterImageUrl: string;
      afterBlurRegions: BlurRegion[];
    }
  ) => {
    const target = incidents.find((i) => i.id === incidentId);
    if (!target) return;
    const clientTxId = generateClientTxId('res');
    const nowIso = new Date().toISOString();

    if (isOffline || usingSeedPreview || !user) {
      setOfflineQueue((prev) => [
        ...prev,
        {
          client_tx_id: clientTxId,
          type: 'RESOLVE_INCIDENT',
          label: `Resolve ${target.ticketCode}`,
          summary: `${result.outcome} · ${result.confidence}% confidence`,
          createdAt: nowIso,
          status: 'pending',
          resolvePayload: {
            incidentId: target.id,
            ticketCode: target.ticketCode,
            ...result,
          },
        },
      ]);
      pushToast(
        `${target.ticketCode} resolution queued`,
        `Verification proof saved to IndexedDB (${clientTxId}).`,
        'warning'
      );
      return;
    }

    try {
      await fsResolveIncident(target, result, clientTxId);
      pushToast(
        result.outcome === 'Resolved' ? 'Ticket verified & closed live' : 'Ticket kept open for re-check',
        `AI check: ${result.outcome} (${result.confidence}% confidence).`,
        result.outcome === 'Resolved' ? 'success' : 'warning'
      );
    } catch (error) {
      pushToast(
        'Resolution failed',
        error instanceof Error ? error.message : 'Requires admin or ticket owner.',
        'error'
      );
    }
  };

  const handleReopen = async (
    id: string,
    reason = 'Re-opened by duty desk for follow-up inspection.'
  ) => {
    const target = incidents.find((i) => i.id === id);
    if (!target) return;
    if (!(await requireAuth('re-open this ticket'))) return;
    if (usingSeedPreview) {
      pushToast('Load live seed first', 'Click Load Live Data as admin to persist changes.', 'warning');
      return;
    }
    try {
      await fsReopenIncident(target, reason, false);
      pushToast(`Ticket ${target.ticketCode} re-opened`, 'Returned to live triage queue.', 'warning');
    } catch (error) {
      pushToast(
        'Could not re-open',
        error instanceof Error ? error.message : 'Requires admin permission.',
        'error'
      );
    }
  };

  const handleFeedbackCleared = async (id: string) => {
    const target = incidents.find((i) => i.id === id);
    if (!target) return;
    if (!(await requireAuth('confirm this clearing'))) return;
    if (usingSeedPreview) return;
    try {
      await fsFeedbackCleared(target);
      pushToast('Thank you for confirming', 'Citizen verification synced live.', 'success');
    } catch (error) {
      pushToast(
        'Feedback failed',
        error instanceof Error ? error.message : 'Please try again.',
        'error'
      );
    }
  };

  const handleFeedbackStillThere = async (id: string) => {
    const target = incidents.find((i) => i.id === id);
    if (!target) return;
    if (!(await requireAuth('re-open this ticket'))) return;
    if (usingSeedPreview) return;
    try {
      await fsReopenIncident(
        target,
        'Resident tapped "Still There" on the Public Transparency Portal. Re-queued for immediate clearing verification.',
        true
      );
      pushToast(`Ticket ${target.ticketCode} re-opened`, 'Returned live to the Admin Dashboard.', 'warning');
    } catch (error) {
      pushToast(
        'Feedback failed',
        error instanceof Error ? error.message : 'Please try again.',
        'error'
      );
    }
  };

  const activeCount = incidents.filter((i) => i.status !== 'Resolved').length;

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Collapsible Deep Navy Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:sticky md:top-0 md:h-screen shrink-0 bg-[#0F172A] text-slate-300 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[248px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldAlert className="h-4.5 w-4.5" />
            </div>
            {!sidebarCollapsed && (
              <span className="truncate text-sm font-semibold tracking-tight text-white whitespace-nowrap">
                SmartPoblacion AI
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && (
                  <span className="truncate">{item.label}</span>
                )}
                {!sidebarCollapsed && item.id === 'resolve' && activeCount > 0 && (
                  <span className="ml-auto font-mono text-[11px] opacity-80 tabular-nums">
                    {activeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3 space-y-2">
          {!sidebarCollapsed && (
            <AuthButton
              user={user}
              isAdmin={isAdmin}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              darkSurface
            />
          )}
          {!sidebarCollapsed && (
            <PWAInstallButton
              darkSurface
              onInstalledToast={() =>
                pushToast('App installed', 'SmartPoblacion AI is ready on your home screen.', 'success')
              }
            />
          )}
          {!sidebarCollapsed && (
            <div className="px-2 py-1 text-[11px] text-slate-400 leading-relaxed">
              Digos City · Zones 1, 2 &amp; 3
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 md:h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md lg:px-6">
          {/* Mobile Brand Mark */}
          <div className="flex items-center gap-2 md:hidden shrink-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0F172A] text-white">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-slate-900 whitespace-nowrap">
              SmartPoblacion
            </span>
          </div>

          {/* Global Search (Desktop & tablet) */}
          <div className="relative hidden flex-1 max-w-xs lg:max-w-sm sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeTab !== 'dashboard' && e.target.value.trim()) {
                  setActiveTab('dashboard');
                }
              }}
              placeholder="Search ticket, street, or landmark..."
              aria-label="Global incident search"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Right Controls */}
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <div className="hidden lg:block">
              <PWAInstallButton
                compact
                onInstalledToast={() =>
                  pushToast('App installed', 'SmartPoblacion AI added to your device.', 'success')
                }
              />
            </div>

            {/* Mobile Auth Trigger */}
            <div className="md:hidden">
              <AuthButton
                user={user}
                isAdmin={isAdmin}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                compact
              />
            </div>

            {/* Zone Switcher */}
            <div className="hidden xl:inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
              {(['All', 'Zone 1', 'Zone 2', 'Zone 3'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setSelectedZone(z)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedZone === z
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>

            {/* Real-time + Simulated Online / Offline Toggle */}
            <button
              type="button"
              onClick={() => {
                if (!isRealOnline) {
                  pushToast(
                    'Device network is offline',
                    'Waiting for browser connectivity to return before syncing.',
                    'warning'
                  );
                  return;
                }
                setSimulatedOffline((prev) => {
                  const next = !prev;
                  if (next) {
                    pushToast(
                      'Offline simulation enabled',
                      'Reports, confirmations, and resolutions will save to IndexedDB queue.',
                      'warning'
                    );
                  }
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isOffline
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={
                !isRealOnline
                  ? 'Device is offline'
                  : 'Toggle Online / Offline simulation'
              }
            >
              {isOffline ? (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  <span className="hidden sm:inline">
                    {!isRealOnline ? 'No Network' : 'Offline'}
                  </span>
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Live</span>
                </>
              )}
            </button>

            {offlineQueue.length > 0 && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleManualSyncNow}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>Sync ({offlineQueue.length})</span>
              </button>
            )}

            {/* Quick + New Report */}
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Report</span>
              <span className="sm:hidden">Report</span>
            </button>
          </div>
        </header>

        {/* One-time Admin Seed Prompt when Firestore collection is empty */}
        {usingSeedPreview && isAdmin && !alreadySeeded && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-950 lg:px-6">
            <span className="inline-flex items-center gap-2 font-medium">
              <Database className="h-4 w-4 text-indigo-600 shrink-0" />
              Firestore is empty — previewing local sample tickets. Load 10 starter Digos City records to enable live multi-device sync.
            </span>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedCloud}
              className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {seeding ? 'Loading...' : 'Load Live Data'}
            </button>
          </div>
        )}

        {/* Crisp Status Bar Banner when Offline or Queued Items Exist */}
        {(isOffline || offlineQueue.length > 0) && (
          <div className="border-b border-amber-200 bg-amber-50 text-xs text-amber-950">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 lg:px-6">
              <div className="flex items-center gap-2 font-medium tabular-nums">
                <CloudOff className="h-4 w-4 text-amber-600 shrink-0" />
                <span>
                  {isOffline && offlineQueue.length === 0 && 'Offline mode — cached app shell active. New reports and verifications will queue locally.'}
                  {isOffline && offlineQueue.length > 0 && `Offline — ${offlineQueue.length} ${offlineQueue.length === 1 ? 'item' : 'items'} waiting to sync.`}
                  {!isOffline && offlineQueue.length > 0 && `${offlineQueue.length} ${offlineQueue.length === 1 ? 'item' : 'items'} waiting to sync to Firestore.`}
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {offlineQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueueExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 font-medium text-amber-900 hover:text-amber-700"
                  >
                    <span>{queueExpanded ? 'Hide Queue' : 'View Queue'}</span>
                    {queueExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
                {offlineQueue.length > 0 && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleManualSyncNow}
                    className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 transition-colors"
                  >
                    {syncing ? 'Syncing...' : 'Sync Now'}
                  </button>
                )}
              </div>
            </div>

            {queueExpanded && offlineQueue.length > 0 && (
              <div className="border-t border-amber-200/80 bg-amber-50/70 px-4 py-2.5 lg:px-6">
                <ul className="space-y-1.5">
                  {offlineQueue.map((entry) => (
                    <li
                      key={entry.client_tx_id}
                      className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="font-medium text-amber-950">
                        {entry.label} · {entry.summary}
                      </span>
                      <span className="font-mono text-amber-800/80 tabular-nums">
                        {entry.client_tx_id} · {formatShortTime(entry.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Main Scroll Area */}
        <main className="flex-1 px-4 py-5 pb-24 md:pb-8 lg:px-6 lg:py-6">
          <div className="mx-auto w-full max-w-[1380px]">
            {activeTab === 'dashboard' && (
              <ExecutiveDashboard
                incidents={incidents}
                offlineQueueCount={offlineQueue.length}
                selectedZone={selectedZone}
                searchQuery={searchQuery}
                onSelectIncident={(inc) => setDrawerIncidentId(inc.id)}
                onOpenReport={() => setActiveTab('report')}
                onOpenMap={() => setActiveTab('map')}
                onSyncNow={handleManualSyncNow}
              />
            )}

            {activeTab === 'map' && (
              <GisHotspotMap
                incidents={incidents}
                globalZone={selectedZone}
                onZoneChange={setSelectedZone}
                onSelectIncident={(inc) => setDrawerIncidentId(inc.id)}
              />
            )}

            {activeTab === 'report' && (
              <ReportIntake
                incidents={incidents}
                isOffline={isOffline}
                onCreateIncident={handleCreateIncident}
                onMergeDuplicate={handleMergeDuplicate}
                onGoToDashboard={() => setActiveTab('dashboard')}
              />
            )}

            {activeTab === 'resolve' && (
              <ResolutionDesk
                incidents={incidents}
                selectedZone={selectedZone}
                onOpenResolve={(inc) => setResolveIncident(inc)}
                onDispatch={handleDispatch}
                onSelectIncident={(inc) => setDrawerIncidentId(inc.id)}
              />
            )}

            {activeTab === 'public' && (
              <PublicPortal
                incidents={incidents}
                onFeedbackCleared={handleFeedbackCleared}
                onFeedbackStillThere={handleFeedbackStillThere}
              />
            )}
          </div>
        </main>

        {/* Footer Disclaimer */}
        <footer className="border-t border-slate-200 bg-white px-4 py-3.5 pb-20 md:pb-3.5 lg:px-6">
          <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              Barangay-level triage &amp; ordinance support prototype (not an LTO citation system).
            </span>
            <span>Poblacion Digos City · Zones 1–3</span>
          </div>
        </footer>
      </div>

      {/* Dismissible Mobile Install Banner */}
      <MobileInstallBanner
        onInstalledToast={() =>
          pushToast('App installed', 'SmartPoblacion AI is ready on your home screen.', 'success')
        }
      />

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[60px] grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? 'text-indigo-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Slide-Over Detail Drawer */}
      <IncidentDrawer
        incident={drawerIncident}
        onClose={() => setDrawerIncidentId(null)}
        onDispatch={handleDispatch}
        onFlagChronic={handleFlagChronic}
        onReopen={(id) => handleReopen(id)}
        onOpenResolve={(inc) => setResolveIncident(inc)}
      />

      {/* Before / After AI Verification Modal */}
      <ResolutionModal
        incident={resolveIncident}
        isOffline={isOffline}
        onClose={() => setResolveIncident(null)}
        onComplete={handleCompleteResolution}
      />

      {/* Toast Stack */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
