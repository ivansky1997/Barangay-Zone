import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  CloudOff,
  GitMerge,
  MapPin,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { CATEGORY_DEFAULT_UNIT, DEMO_SAMPLES } from '../data/assets';
import {
  BlurRegion,
  DemoSample,
  Incident,
  IncidentCategory,
  TimeWindow,
  ZoneId,
} from '../types';
import { haversineMeters } from '../utils/storage';
import { PrivacyImage } from './PrivacyImage';

interface ReportIntakeProps {
  incidents: Incident[];
  isOffline: boolean;
  onCreateIncident: (payload: {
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
  }) => void;
  onMergeDuplicate: (existingId: string, note: string) => void;
  onGoToDashboard: () => void;
}

const STEPS = [
  { num: 1, label: 'Photo' },
  { num: 2, label: 'AI Triage' },
  { num: 3, label: 'Privacy Blur' },
  { num: 4, label: 'Location & Submit' },
];

function currentTimeWindow(): TimeWindow {
  const hr = new Date().getHours();
  if (hr >= 6 && hr < 10) return 'Morning Rush';
  if (hr >= 10 && hr < 15) return 'Midday';
  if (hr >= 15 && hr < 19) return 'Afternoon Rush';
  return 'Night';
}

const ZONE_PIN_DEFAULTS: Record<ZoneId, { lat: number; lng: number }> = {
  'Zone 1': { lat: 6.7518, lng: 125.3554 },
  'Zone 2': { lat: 6.7496, lng: 125.3574 },
  'Zone 3': { lat: 6.7469, lng: 125.3602 },
};

export function ReportIntake({
  incidents,
  isOffline,
  onCreateIncident,
  onMergeDuplicate,
  onGoToDashboard,
}: ReportIntakeProps) {
  const [step, setStep] = useState(1);
  const [photoUrl, setPhotoUrl] = useState('');
  const [blurRegions, setBlurRegions] = useState<BlurRegion[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);

  // Step 2: AI Triage state
  const [analyzing, setAnalyzing] = useState(false);
  const [triaged, setTriaged] = useState(false);
  const [category, setCategory] = useState<IncidentCategory>('Illegal Parking');
  const [urgencyScore, setUrgencyScore] = useState(82);
  const [aiConfidence, setAiConfidence] = useState(94);
  const [assignedUnit, setAssignedUnit] = useState(
    CATEGORY_DEFAULT_UNIT['Illegal Parking']
  );

  // Step 3: Privacy Blur
  const [privacyBlur, setPrivacyBlur] = useState(true);

  // Step 4: Location & details
  const [zone, setZone] = useState<ZoneId>('Zone 2');
  const [landmark, setLandmark] = useState('Public Market West Corridor, Rizal Ave');
  const [description, setDescription] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 6.7498,
    lng: 125.3575,
  });

  // Mini GPS picker map refs
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  // Check for nearby duplicate open incident
  const duplicateMatch = useMemo(() => {
    const candidates = incidents
      .filter((i) => i.status !== 'Resolved' && i.category === category)
      .map((i) => ({
        incident: i,
        distance: Math.round(haversineMeters(coords.lat, coords.lng, i.lat, i.lng)),
      }))
      .filter((item) => item.distance <= 180)
      .sort((a, b) => a.distance - b.distance);

    return candidates[0] || null;
  }, [incidents, category, coords.lat, coords.lng]);

  const handleSelectSample = (sample: DemoSample) => {
    setSelectedSampleId(sample.id);
    setPhotoUrl(sample.imageUrl);
    setBlurRegions(sample.blurRegions);
    setCategory(sample.category);
    setUrgencyScore(sample.defaultUrgency);
    setAiConfidence(sample.defaultConfidence);
    setAssignedUnit(sample.suggestedUnit);
    setZone(sample.defaultZone);
    setLandmark(sample.suggestedLandmark);
    setCoords(sample.sampleCoords);
    setDescription(sample.shortDesc);
    setTriaged(false);
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedSampleId(null);
        setPhotoUrl(reader.result);
        setBlurRegions([]);
        // Heuristic triage defaults for uploaded photo
        const lower = file.name.toLowerCase();
        const inferred: IncidentCategory = lower.includes('trash') || lower.includes('waste') || lower.includes('garb')
          ? 'Waste Hotspot'
          : lower.includes('side') || lower.includes('crate') || lower.includes('stall')
          ? 'Sidewalk Obstruction'
          : 'Illegal Parking';
        setCategory(inferred);
        setUrgencyScore(inferred === 'Illegal Parking' ? 84 : inferred === 'Waste Hotspot' ? 81 : 74);
        setAiConfidence(91);
        setAssignedUnit(CATEGORY_DEFAULT_UNIT[inferred]);
        setDescription('Field photo submitted for barangay ordinance assessment.');
        setTriaged(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Trigger simulated AI triage when entering Step 2
  useEffect(() => {
    if (step !== 2 || triaged) return;
    setAnalyzing(true);
    const timer = window.setTimeout(() => {
      setAnalyzing(false);
      setTriaged(true);
    }, 1550);
    return () => window.clearTimeout(timer);
  }, [step, triaged]);

  // Mount interactive GPS pin preview on Step 4
  useEffect(() => {
    if (step !== 4 || !mapElRef.current) return;
    if (mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [coords.lat, coords.lng],
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const pin = L.circleMarker([coords.lat, coords.lng], {
      radius: 10,
      fillColor: '#4F46E5',
      color: '#FFFFFF',
      weight: 3,
      fillOpacity: 1,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const next = {
        lat: Number(e.latlng.lat.toFixed(5)),
        lng: Number(e.latlng.lng.toFixed(5)),
      };
      setCoords(next);
      pin.setLatLng([next.lat, next.lng]);
    });

    mapRef.current = map;
    markerRef.current = pin;

    const t = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [step]);

  // Update mini map pin when zone changes
  useEffect(() => {
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([coords.lat, coords.lng]);
      mapRef.current.panTo([coords.lat, coords.lng], { animate: true });
    }
  }, [coords.lat, coords.lng]);

  const handleZonePick = (nextZone: ZoneId) => {
    setZone(nextZone);
    setCoords(ZONE_PIN_DEFAULTS[nextZone]);
  };

  const resetWizard = () => {
    setStep(1);
    setPhotoUrl('');
    setBlurRegions([]);
    setSelectedSampleId(null);
    setTriaged(false);
    setAnalyzing(false);
    setPrivacyBlur(true);
    setDescription('');
  };

  const handleSubmit = () => {
    if (!photoUrl || !landmark.trim()) return;
    const title =
      description.trim().length > 8
        ? description.trim()
        : `${category} reported at ${landmark.trim()}`;

    onCreateIncident({
      title,
      category,
      zone,
      landmark: landmark.trim(),
      description:
        description.trim() ||
        `Submitted via field intake near ${landmark.trim()} with AI triage assistance.`,
      lat: coords.lat,
      lng: coords.lng,
      urgencyScore,
      aiConfidence,
      assignedUnit,
      timeWindow: currentTimeWindow(),
      beforeImageUrl: photoUrl,
      beforeBlurRegions: blurRegions,
      privacyBlurDefault: privacyBlur,
    });
    resetWizard();
    onGoToDashboard();
  };

  const handleMergeClick = () => {
    if (!duplicateMatch) return;
    onMergeDuplicate(
      duplicateMatch.incident.id,
      `Additional resident photo matched ${duplicateMatch.distance}m away via AI triage.`
    );
    resetWizard();
    onGoToDashboard();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Report Incident / Field Intake
          </h2>
          <p className="text-xs text-slate-500">
            Mobile-first workflow with AI classification, privacy blur, and duplicate clustering
          </p>
        </div>
        {photoUrl && (
          <button
            type="button"
            onClick={resetWizard}
            className="text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            Start Over
          </button>
        )}
      </div>

      {/* Offline Queue Warning Banner */}
      {isOffline && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="text-xs leading-relaxed">
            <div className="font-semibold text-sm">Offline Field Mode Active</div>
            Your report will be safely stored in this device&rsquo;s local sync queue and can be uploaded once connectivity returns via <strong>Sync Now</strong>.
          </div>
        </div>
      )}

      {/* Stepper Indicator */}
      <nav aria-label="Report wizard steps" className="grid grid-cols-4 gap-2">
        {STEPS.map((s) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              disabled={!photoUrl && s.num > 1}
              onClick={() => {
                if (photoUrl || s.num === 1) setStep(s.num);
              }}
              className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                active
                  ? 'border-indigo-600 bg-indigo-50/70'
                  : done
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-slate-200 bg-white opacity-70'
              }`}
            >
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums ${
                  active
                    ? 'text-indigo-700'
                    : done
                    ? 'text-emerald-700'
                    : 'text-slate-500'
                }`}
              >
                Step {s.num}
              </span>
              <span className="truncate w-full text-xs font-semibold text-slate-900">
                {s.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Main Card Surface */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        {/* STEP 1: Photo Upload / Camera + Demo Samples */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                1. Capture or select incident photo
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Take a photo from the field or click one of the prepared Digos City sample photos below.
              </p>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center transition-colors hover:border-indigo-400 hover:bg-indigo-50/30">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-indigo-600 shadow-sm border border-slate-200">
                <Camera className="h-6 w-6" />
              </div>
              <span className="mt-3 text-sm font-semibold text-slate-900">
                Take Photo or Upload Image
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Opens device camera on mobile · JPG or PNG
              </span>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-sm">
                <Upload className="h-3.5 w-3.5" />
                Browse Files
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />
            </label>

            {/* 3 Demo Sample Photos */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-700">
                Or test instantly with Demo Sample Photos
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {DEMO_SAMPLES.map((sample) => {
                  const isSelected = selectedSampleId === sample.id;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => handleSelectSample(sample)}
                      className={`group overflow-hidden rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'border-indigo-600 ring-2 ring-indigo-600/20'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <PrivacyImage
                        src={sample.imageUrl}
                        alt={sample.label}
                        aspectClass="aspect-[4/3]"
                        compact
                      />
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {sample.label}
                          </span>
                          {isSelected && (
                            <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0" />
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 leading-snug">
                          {sample.shortDesc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {photoUrl && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={photoUrl}
                    alt="Selected preview"
                    className="h-12 w-16 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      Photo ready for AI triage
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {selectedSampleId ? `${category} demo sample` : 'Custom uploaded image'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTriaged(false);
                    setStep(2);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Run AI Triage</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: AI Auto-Triage Simulation */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  2. AI Auto-Triage Classification
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Automated category detection, urgency scoring, and nearby duplicate check
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTriaged(false)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
              >
                Re-scan Photo
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Scanned photo */}
              <div className="relative overflow-hidden rounded-xl border border-slate-200">
                <PrivacyImage
                  src={photoUrl}
                  alt="AI triage scan preview"
                  blurred={false}
                  aspectClass="aspect-[4/3]"
                />
                {analyzing && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/45 backdrop-blur-[1px]">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.95)] animate-scan-sweep" />
                    <div className="flex items-center gap-2.5 rounded-xl bg-white/95 px-4 py-2.5 shadow-lg">
                      <ScanLine className="h-4 w-4 text-indigo-600 animate-pulse" />
                      <span className="text-xs font-semibold text-slate-900">
                        Analyzing obstruction &amp; privacy zones...
                      </span>
                    </div>
                  </div>
                )}
                {!analyzing && triaged && (
                  <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
                    <span>{category} · {aiConfidence}% conf.</span>
                  </div>
                )}
              </div>

              {/* Results or Shimmer Skeleton */}
              {analyzing ? (
                <div className="space-y-4 py-2" aria-live="polite">
                  <div className="h-5 w-2/3 rounded-md skeleton-shimmer" />
                  <div className="h-11 w-full rounded-lg skeleton-shimmer" />
                  <div className="h-5 w-1/2 rounded-md skeleton-shimmer" />
                  <div className="h-11 w-full rounded-lg skeleton-shimmer" />
                  <div className="h-16 w-full rounded-xl skeleton-shimmer" />
                </div>
              ) : (
                <div className="space-y-4 animate-fade-up">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Detected Category (editable)
                    </label>
                    <select
                      value={category}
                      onChange={(e) => {
                        const next = e.target.value as IncidentCategory;
                        setCategory(next);
                        setAssignedUnit(CATEGORY_DEFAULT_UNIT[next]);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="Illegal Parking">Illegal Parking</option>
                      <option value="Sidewalk Obstruction">Sidewalk Obstruction</option>
                      <option value="Waste Hotspot">Waste Hotspot</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Urgency Score</div>
                      <div
                        className={`mt-0.5 text-xl font-semibold tabular-nums ${
                          urgencyScore >= 85
                            ? 'text-rose-600'
                            : urgencyScore >= 70
                            ? 'text-amber-600'
                            : 'text-slate-900'
                        }`}
                      >
                        {urgencyScore}/100
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">AI Confidence</div>
                      <div className="mt-0.5 text-xl font-semibold text-indigo-700 tabular-nums">
                        {aiConfidence}%
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-600 mb-1">
                      Suggested Committee / Tanod Unit
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900">
                      {assignedUnit}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Duplicate Cluster Match Banner */}
            {!analyzing && triaged && duplicateMatch && (
              <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <GitMerge className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="text-xs text-amber-950 leading-relaxed">
                    <div className="text-sm font-semibold">
                      Similar report detected {duplicateMatch.distance}m away ({duplicateMatch.incident.ticketCode})
                    </div>
                    <p className="mt-0.5">
                      {duplicateMatch.incident.landmark} · Already has{' '}
                      <span className="font-semibold tabular-nums">
                        {duplicateMatch.incident.confirmations}
                      </span>{' '}
                      confirmations. Merge to avoid duplicate dispatch?
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleMergeClick}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Merge as Confirmation #{duplicateMatch.incident.confirmations + 1}</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => setStep(3)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <span>{duplicateMatch ? 'File as New Instead' : 'Continue to Privacy Blur'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Privacy Blur Guard */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  3. Privacy Blur Guard
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Automatically redacts bystander faces and vehicle license plates for public transparency views
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrivacyBlur((v) => !v)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  privacyBlur
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>{privacyBlur ? 'Face & Plate Blur: ON' : 'Face & Plate Blur: OFF'}</span>
              </button>
            </div>

            <PrivacyImage
              src={photoUrl}
              alt="Privacy guard preview"
              blurred={privacyBlur}
              blurRegions={blurRegions}
              showPrivacyBadge={privacyBlur}
              aspectClass="aspect-[4/3]"
              className="rounded-xl border border-slate-200"
            />

            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <div className="font-semibold text-slate-900">
                  Data Privacy Act (RA 10173) Safe Mode
                </div>
                <p className="mt-0.5 leading-relaxed text-slate-600">
                  {privacyBlur
                    ? blurRegions.length > 0
                      ? `${blurRegions.length} detected regions (${blurRegions.filter((r) => r.label === 'Plate').length} plates, ${blurRegions.filter((r) => r.label === 'Face').length} faces) are blurred in public previews while authorized barangay admins retain review access.`
                      : 'Global privacy shield is applied to this uploaded photo in public transparency views.'
                    : 'Public blur is currently turned off. Turn it back on before publishing to protect citizen identities.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <span>Confirm Location</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Location & Submit */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                4. Confirm Zone, Landmark &amp; Submit
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Tap on the map to adjust the GPS pin anywhere in Poblacion Digos City
              </p>
            </div>

            {/* Zone Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Barangay Zone
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Zone 1', 'Zone 2', 'Zone 3'] as ZoneId[]).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => handleZonePick(z)}
                    className={`min-h-[44px] rounded-lg border text-sm font-medium transition-colors ${
                      zone === z
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {z}
                  </button>
                ))}
              </div>
            </div>

            {/* Landmark & Notes */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="landmark-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Landmark / Street Note
                </label>
                <input
                  id="landmark-input"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g., Front of Digos Central School gate"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="desc-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Brief Observation
                </label>
                <textarea
                  id="desc-input"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe impact on pedestrians, curb, or drainage..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Interactive GPS Pin Map */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                  GPS Pin Preview
                </span>
                <span className="font-mono text-slate-500 tabular-nums">
                  {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                </span>
              </div>
              <div
                ref={mapElRef}
                className="h-[230px] w-full overflow-hidden rounded-xl border border-slate-200"
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                disabled={!landmark.trim()}
                onClick={handleSubmit}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                  isOffline
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {isOffline ? (
                  <>
                    <CloudOff className="h-4 w-4" />
                    <span>Save to Offline Queue</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Submit Incident Report</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
