import {
  collection,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { IMAGE_ASSETS } from '../data/assets';
import { SEED_INCIDENTS } from '../data/seedIncidents';
import {
  BlurRegion,
  Incident,
  TimelineEvent,
  VerificationOutcome,
} from '../types';

const INCIDENTS_COL = 'incidents';

// Ensure Firestore image URLs are compact relative/HTTPS paths (never large base64 blobs)
function sanitizeImageUrl(url: string, fallback: string): string {
  if (
    url &&
    url.length <= 400 &&
    (url.startsWith('/') || url.startsWith('https://'))
  ) {
    return url;
  }
  return fallback;
}

function fallbackImageForCategory(category: Incident['category']): string {
  if (category === 'Waste Hotspot') return IMAGE_ASSETS.wasteBefore;
  if (category === 'Sidewalk Obstruction') return IMAGE_ASSETS.sidewalkBefore;
  return IMAGE_ASSETS.parkingBefore;
}

function clampTimeline(timeline: TimelineEvent[]): TimelineEvent[] {
  return timeline.slice(-25).map((e) => ({
    id: String(e.id).slice(0, 80),
    stage: e.stage,
    timestamp: String(e.timestamp).slice(0, 64),
    note: String(e.note).slice(0, 320),
    actor: String(e.actor).slice(0, 80),
  }));
}

function sanitizeBlurRegions(regions: BlurRegion[] = []): BlurRegion[] {
  return regions.slice(0, 12).map((r) => ({
    x: Number(r.x),
    y: Number(r.y),
    w: Number(r.w),
    h: Number(r.h),
    label: r.label,
  }));
}

function normalizeTicketCode(code: string): string {
  return /^SP-[0-9]+$/.test(code) ? code.slice(0, 24) : `SP-${Date.now().toString().slice(-4)}`;
}

// Convert Firestore doc data into UI Incident object
function fromDocData(data: Record<string, unknown>): Incident {
  return {
    id: String(data.id),
    ticketCode: String(data.ticketCode),
    title: String(data.title),
    category: data.category as Incident['category'],
    status: data.status as Incident['status'],
    zone: data.zone as Incident['zone'],
    landmark: String(data.landmark),
    description: String(data.description ?? ''),
    lat: Number(data.lat),
    lng: Number(data.lng),
    urgencyScore: Number(data.urgencyScore),
    aiConfidence: Number(data.aiConfidence),
    assignedUnit: String(data.assignedUnit),
    confirmations: Number(data.confirmations),
    timeWindow: data.timeWindow as Incident['timeWindow'],
    reportedAt: String(data.reportedAt),
    resolvedAt: typeof data.resolvedAt === 'string' ? data.resolvedAt : undefined,
    responseMinutes:
      typeof data.responseMinutes === 'number' ? data.responseMinutes : undefined,
    beforeImageUrl: String(data.beforeImageUrl),
    beforeBlurRegions: Array.isArray(data.beforeBlurRegions)
      ? (data.beforeBlurRegions as BlurRegion[])
      : [],
    privacyBlurDefault: Boolean(data.privacyBlurDefault),
    reporterAlias: String(data.reporterLabel ?? 'Resident Report'),
    isChronic: Boolean(data.isChronic),
    offlinePending: false,
    clientTxId: typeof data.clientTxId === 'string' ? data.clientTxId : undefined,
    verification: data.verification as Incident['verification'],
    feedback: (data.feedback as Incident['feedback']) ?? {
      clearedCount: 0,
      stillThereCount: 0,
    },
    timeline: Array.isArray(data.timeline) ? (data.timeline as TimelineEvent[]) : [],
  };
}

// Build strict schema-compliant Firestore payload for create
export function toCreatePayload(incident: Incident, ownerUid: string) {
  const safeImage = sanitizeImageUrl(
    incident.beforeImageUrl,
    fallbackImageForCategory(incident.category)
  );
  const base: Record<string, unknown> = {
    id: incident.id,
    ticketCode: normalizeTicketCode(incident.ticketCode),
    title: incident.title.trim().slice(0, 180) || `${incident.category} report`,
    category: incident.category,
    status: incident.status,
    zone: incident.zone,
    landmark: incident.landmark.trim().slice(0, 200) || 'Poblacion Digos City',
    description: (incident.description || '').slice(0, 800),
    lat: Math.min(7.0, Math.max(6.5, Number(incident.lat) || 6.7495)),
    lng: Math.min(125.6, Math.max(125.1, Number(incident.lng) || 125.3572)),
    urgencyScore: Math.min(100, Math.max(1, Math.round(incident.urgencyScore))),
    aiConfidence: Math.min(100, Math.max(0, Math.round(incident.aiConfidence))),
    assignedUnit: incident.assignedUnit.slice(0, 120),
    confirmations: Math.max(1, Math.round(incident.confirmations)),
    timeWindow: incident.timeWindow,
    reportedAt: incident.reportedAt.slice(0, 64),
    beforeImageUrl: safeImage,
    beforeBlurRegions: sanitizeBlurRegions(incident.beforeBlurRegions),
    privacyBlurDefault: Boolean(incident.privacyBlurDefault),
    reporterLabel: (incident.reporterAlias || 'Field Report').slice(0, 80),
    isChronic: Boolean(incident.isChronic),
    isPublic: true,
    ownerId: ownerUid,
    feedback: {
      clearedCount: Math.max(0, Math.round(incident.feedback?.clearedCount || 0)),
      stillThereCount: Math.max(0, Math.round(incident.feedback?.stillThereCount || 0)),
      ...(incident.feedback?.lastFeedbackAt
        ? { lastFeedbackAt: incident.feedback.lastFeedbackAt.slice(0, 64) }
        : {}),
    },
    timeline: clampTimeline(incident.timeline),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (incident.resolvedAt) base.resolvedAt = incident.resolvedAt.slice(0, 64);
  if (typeof incident.responseMinutes === 'number') {
    base.responseMinutes = Math.max(0, Math.round(incident.responseMinutes));
  }
  if (incident.clientTxId) base.clientTxId = incident.clientTxId.slice(0, 100);
  if (incident.verification) {
    base.verification = {
      outcome: incident.verification.outcome,
      confidence: Math.min(100, Math.max(0, Math.round(incident.verification.confidence))),
      summary: incident.verification.summary.slice(0, 600),
      checkedAt: incident.verification.checkedAt.slice(0, 64),
      afterImageUrl: sanitizeImageUrl(
        incident.verification.afterImageUrl,
        IMAGE_ASSETS.parkingAfter
      ),
      afterBlurRegions: sanitizeBlurRegions(incident.verification.afterBlurRegions),
    };
  }
  return base;
}

// Live real-time subscription to privacy-safe incidents
export function subscribeToIncidents(
  onData: (incidents: Incident[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, INCIDENTS_COL),
    where('isPublic', '==', true),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => fromDocData(d.data() as Record<string, unknown>))
        .sort(
          (a, b) =>
            new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime()
        );
      onData(items);
    },
    (error) => {
      onError(error);
    }
  );
}

export async function fsCreateIncident(incident: Incident): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to submit live incidents.');
  const path = `${INCIDENTS_COL}/${incident.id}`;
  try {
    await setDoc(doc(db, INCIDENTS_COL, incident.id), toCreatePayload(incident, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsMergeConfirmation(
  incident: Incident,
  note: string,
  clientTxId?: string
): Promise<void> {
  const path = `${INCIDENTS_COL}/${incident.id}`;
  const nextCount = incident.confirmations + 1;
  const promotedChronic = nextCount >= 3;
  const nowIso = new Date().toISOString();
  const nextTimeline = clampTimeline([
    ...incident.timeline,
    {
      id: `t-merge-${Date.now()}`,
      stage: 'Cluster Merged',
      timestamp: nowIso,
      note: `${note} Total merged confirmations: ${nextCount}.`,
      actor: 'SmartPoblacion AI',
    },
  ]);

  try {
    const patch: Record<string, unknown> = {
      confirmations: nextCount,
      isChronic: incident.isChronic || promotedChronic,
      status: promotedChronic && incident.status !== 'Resolved' ? 'Chronic' : incident.status,
      urgencyScore: Math.min(99, incident.urgencyScore + 3),
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    };
    if (clientTxId) patch.clientTxId = clientTxId.slice(0, 100);
    await updateDoc(doc(db, INCIDENTS_COL, incident.id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDispatchIncident(incident: Incident): Promise<void> {
  const path = `${INCIDENTS_COL}/${incident.id}`;
  const nowIso = new Date().toISOString();
  const nextTimeline = clampTimeline([
    ...incident.timeline,
    {
      id: `t-disp-${Date.now()}`,
      stage: 'Crew Dispatched',
      timestamp: nowIso,
      note: `${incident.assignedUnit} dispatched to ${incident.landmark}.`,
      actor: `${incident.zone} Duty Desk`,
    },
  ]);
  try {
    await updateDoc(doc(db, INCIDENTS_COL, incident.id), {
      status: incident.isChronic ? 'Chronic' : 'In Progress',
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsFlagChronic(incident: Incident): Promise<void> {
  const path = `${INCIDENTS_COL}/${incident.id}`;
  try {
    await updateDoc(doc(db, INCIDENTS_COL, incident.id), {
      isChronic: true,
      status: incident.status === 'Resolved' ? 'Resolved' : 'Chronic',
      urgencyScore: Math.max(incident.urgencyScore, 88),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsResolveIncident(
  incident: Incident,
  result: {
    outcome: VerificationOutcome;
    confidence: number;
    summary: string;
    afterImageUrl: string;
    afterBlurRegions: BlurRegion[];
  },
  clientTxId?: string
): Promise<void> {
  const path = `${INCIDENTS_COL}/${incident.id}`;
  const nowIso = new Date().toISOString();
  const isResolved = result.outcome === 'Resolved';
  const elapsedMins = Math.max(
    15,
    Math.round((Date.now() - new Date(incident.reportedAt).getTime()) / 60000)
  );
  const safeAfter = sanitizeImageUrl(
    result.afterImageUrl,
    IMAGE_ASSETS.parkingAfter
  );
  const nextTimeline = clampTimeline([
    ...incident.timeline,
    {
      id: `t-ver-${Date.now()}`,
      stage: 'After Verification',
      timestamp: nowIso,
      note: `AI Verification returned ${result.outcome} (${result.confidence}% confidence). ${result.summary}`,
      actor: 'SmartPoblacion AI',
    },
  ]);

  try {
    const patch: Record<string, unknown> = {
      status: isResolved ? 'Resolved' : 'In Progress',
      resolvedAt: isResolved ? nowIso : deleteField(),
      responseMinutes: isResolved ? elapsedMins : incident.responseMinutes ?? elapsedMins,
      verification: {
        outcome: result.outcome,
        confidence: Math.min(100, Math.max(0, Math.round(result.confidence))),
        summary: result.summary.slice(0, 600),
        checkedAt: nowIso,
        afterImageUrl: safeAfter,
        afterBlurRegions: sanitizeBlurRegions(result.afterBlurRegions),
      },
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    };
    if (clientTxId) patch.clientTxId = clientTxId.slice(0, 100);
    await updateDoc(doc(db, INCIDENTS_COL, incident.id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsFeedbackCleared(incident: Incident): Promise<void> {
  const path = `${INCIDENTS_COL}/${incident.id}`;
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, INCIDENTS_COL, incident.id), {
      feedback: {
        clearedCount: incident.feedback.clearedCount + 1,
        stillThereCount: incident.feedback.stillThereCount,
        lastFeedbackAt: nowIso,
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsReopenIncident(
  incident: Incident,
  reason: string,
  incrementStillThere = false
): Promise<void> {
  const path = `${INCIDENTS_COL}/${incident.id}`;
  const nowIso = new Date().toISOString();
  const nextTimeline = clampTimeline([
    ...incident.timeline,
    {
      id: `t-reopen-${Date.now()}`,
      stage: 'Re-opened by Citizen',
      timestamp: nowIso,
      note: reason.slice(0, 320),
      actor: 'Public Portal / Duty Desk',
    },
  ]);

  try {
    const patch: Record<string, unknown> = {
      status: incident.confirmations >= 3 ? 'Chronic' : 'In Progress',
      resolvedAt: deleteField(),
      urgencyScore: Math.min(98, incident.urgencyScore + 8),
      timeline: nextTimeline,
      updatedAt: serverTimestamp(),
    };
    if (incrementStillThere) {
      patch.feedback = {
        clearedCount: incident.feedback.clearedCount,
        stillThereCount: incident.feedback.stillThereCount + 1,
        lastFeedbackAt: nowIso,
      };
    }
    await updateDoc(doc(db, INCIDENTS_COL, incident.id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsCheckSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seed_status'));
    return snap.exists() && snap.data()?.seeded === true;
  } catch {
    return false;
  }
}

// Explicit admin-triggered seed (writes up to 10 docs to respect quota efficiency guidelines)
export async function fsSeedDemoIncidents(): Promise<number> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in as admin to seed Firestore.');
  const batch = writeBatch(db);
  const subset = SEED_INCIDENTS.slice(0, 10);

  for (const inc of subset) {
    batch.set(doc(db, INCIDENTS_COL, inc.id), toCreatePayload(inc, uid));
  }

  batch.set(doc(db, 'meta', 'seed_status'), {
    seeded: true,
    seededBy: uid,
    seededAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return subset.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'incidents/seed');
  }
}
