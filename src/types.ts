export type ZoneId = 'Zone 1' | 'Zone 2' | 'Zone 3';

export type IncidentCategory =
  | 'Illegal Parking'
  | 'Sidewalk Obstruction'
  | 'Waste Hotspot';

export type IncidentStatus =
  | 'Pending'
  | 'In Progress'
  | 'Resolved'
  | 'Chronic';

export type TimeWindow =
  | 'Morning Rush'
  | 'Midday'
  | 'Afternoon Rush'
  | 'Night';

export type AppTab = 'dashboard' | 'map' | 'report' | 'resolve' | 'public';

export interface BlurRegion {
  x: number; // percentage 0-100
  y: number;
  w: number;
  h: number;
  label: 'Plate' | 'Face';
}

export interface TimelineEvent {
  id: string;
  stage:
    | 'Reported'
    | 'AI Triaged'
    | 'Cluster Merged'
    | 'Crew Dispatched'
    | 'After Verification'
    | 'Re-opened by Citizen'
    | 'Queued Offline';
  timestamp: string;
  note: string;
  actor: string;
}

export type VerificationOutcome = 'Resolved' | 'Partial' | 'Needs Re-check';

export interface VerificationResult {
  outcome: VerificationOutcome;
  confidence: number;
  summary: string;
  checkedAt: string;
  afterImageUrl: string;
  afterBlurRegions?: BlurRegion[];
}

export interface ResidentFeedback {
  clearedCount: number;
  stillThereCount: number;
  lastFeedbackAt?: string;
}

export interface Incident {
  id: string;
  ticketCode: string;
  title: string;
  category: IncidentCategory;
  status: IncidentStatus;
  zone: ZoneId;
  landmark: string;
  description: string;
  lat: number;
  lng: number;
  urgencyScore: number; // 1-100
  aiConfidence: number; // 0-100
  assignedUnit: string;
  confirmations: number;
  timeWindow: TimeWindow;
  reportedAt: string; // ISO string
  resolvedAt?: string;
  responseMinutes?: number;
  beforeImageUrl: string;
  beforeBlurRegions: BlurRegion[];
  privacyBlurDefault: boolean;
  reporterAlias: string; // internal admin only; never displayed publicly
  isChronic: boolean;
  offlinePending?: boolean;
  clientTxId?: string;
  pendingActionLabel?: string;
  verification?: VerificationResult;
  feedback: ResidentFeedback;
  timeline: TimelineEvent[];
}

export type OfflineActionType =
  | 'CREATE_INCIDENT'
  | 'MERGE_CONFIRMATION'
  | 'RESOLVE_INCIDENT';

export interface OfflineResolvePayload {
  incidentId: string;
  ticketCode: string;
  outcome: VerificationOutcome;
  confidence: number;
  summary: string;
  afterImageUrl: string;
  afterBlurRegions: BlurRegion[];
}

export interface OfflineMergePayload {
  incidentId: string;
  ticketCode: string;
  note: string;
}

export interface OfflineQueueEntry {
  client_tx_id: string;
  type: OfflineActionType;
  label: string;
  summary: string;
  createdAt: string;
  status: 'pending';
  incident?: Incident;
  mergePayload?: OfflineMergePayload;
  resolvePayload?: OfflineResolvePayload;
}

export interface DemoSample {
  id: string;
  category: IncidentCategory;
  label: string;
  shortDesc: string;
  imageUrl: string;
  blurRegions: BlurRegion[];
  afterImageUrl: string;
  afterBlurRegions: BlurRegion[];
  defaultUrgency: number;
  defaultConfidence: number;
  suggestedUnit: string;
  defaultZone: ZoneId;
  suggestedLandmark: string;
  sampleCoords: { lat: number; lng: number };
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'warning' | 'error' | 'info';
}
