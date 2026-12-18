import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ScanLine,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { AFTER_SAMPLE_OPTIONS } from '../data/assets';
import { BlurRegion, Incident, VerificationOutcome } from '../types';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { PrivacyImage } from './PrivacyImage';

interface ResolutionModalProps {
  incident: Incident | null;
  isOffline?: boolean;
  onClose: () => void;
  onComplete: (
    incidentId: string,
    result: {
      outcome: VerificationOutcome;
      confidence: number;
      summary: string;
      afterImageUrl: string;
      afterBlurRegions: BlurRegion[];
    }
  ) => void;
}

export function ResolutionModal({
  incident,
  isOffline = false,
  onClose,
  onComplete,
}: ResolutionModalProps) {
  const [selectedAfterUrl, setSelectedAfterUrl] = useState<string>('');
  const [selectedBlurRegions, setSelectedBlurRegions] = useState<BlurRegion[]>([]);
  const [selectedMeta, setSelectedMeta] = useState<{
    outcome: VerificationOutcome;
    confidence: number;
    summary: string;
  } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (!incident) return;
    const match =
      AFTER_SAMPLE_OPTIONS.find(
        (opt) => opt.category === incident.category && opt.outcome === 'Resolved'
      ) || AFTER_SAMPLE_OPTIONS[0];
    setSelectedAfterUrl(match.imageUrl);
    setSelectedBlurRegions(match.blurRegions);
    setSelectedMeta({
      outcome: match.outcome,
      confidence: match.confidence,
      summary: match.summary,
    });
    setScanning(false);
    setVerified(false);
  }, [incident?.id]);

  if (!incident) return null;

  const handleSelectOption = (optionId: string) => {
    const found = AFTER_SAMPLE_OPTIONS.find((o) => o.id === optionId);
    if (!found) return;
    setSelectedAfterUrl(found.imageUrl);
    setSelectedBlurRegions(found.blurRegions);
    setSelectedMeta({
      outcome: found.outcome,
      confidence: found.confidence,
      summary: found.summary,
    });
    setVerified(false);
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedAfterUrl(reader.result);
        setSelectedBlurRegions([]);
        setSelectedMeta({
          outcome: 'Resolved',
          confidence: 89,
          summary:
            'Uploaded clearing photo shows reduced surface obstruction. Manual spot-check recorded alongside AI comparison.',
        });
        setVerified(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const runAiVerification = () => {
    setScanning(true);
    setVerified(false);
    window.setTimeout(() => {
      setScanning(false);
      setVerified(true);
    }, 1500);
  };

  const handleConfirm = () => {
    if (!selectedMeta || !verified) return;
    onComplete(incident.id, {
      ...selectedMeta,
      afterImageUrl: selectedAfterUrl,
      afterBlurRegions: selectedBlurRegions,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resolve-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div className="animate-fade-up relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="text-xs font-mono text-slate-500 tabular-nums">
              {incident.ticketCode} · {incident.zone} · {incident.category}
            </div>
            <h2
              id="resolve-modal-title"
              className="mt-0.5 text-lg font-semibold text-slate-900"
            >
              Resolve with AI Verification
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Select After Photo */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">
                1. Choose or upload &ldquo;After&rdquo; clearing photo
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {AFTER_SAMPLE_OPTIONS.map((opt) => {
                const active = selectedAfterUrl === opt.imageUrl;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(opt.id)}
                    className={`group overflow-hidden rounded-xl border text-left transition-all ${
                      active
                        ? 'border-indigo-600 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <PrivacyImage
                      src={opt.imageUrl}
                      alt={opt.label}
                      blurred
                      blurRegions={opt.blurRegions}
                      aspectClass="aspect-[4/3]"
                      compact
                    />
                    <div className="p-2">
                      <div className="line-clamp-2 text-[11px] font-medium leading-tight text-slate-800">
                        {opt.label}
                      </div>
                      <div
                        className={`mt-1 text-[10px] font-semibold ${
                          opt.outcome === 'Resolved'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {opt.outcome} · {opt.confidence}%
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comparison Preview + Scan Beam */}
          <div className="relative space-y-2.5">
            <span className="text-sm font-semibold text-slate-900">
              2. Compare Before vs After &amp; run verification check
            </span>

            {isOffline && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Offline mode active — verification result will be saved to the local sync queue with a Pending Sync badge.
              </div>
            )}

            <div className="relative overflow-hidden rounded-xl">
              {selectedAfterUrl ? (
                <BeforeAfterSlider
                  beforeUrl={incident.beforeImageUrl}
                  afterUrl={selectedAfterUrl}
                  beforeBlurRegions={incident.beforeBlurRegions}
                  afterBlurRegions={selectedBlurRegions}
                  blurred
                />
              ) : (
                <div className="aspect-[4/3] w-full rounded-xl bg-slate-100 skeleton-shimmer" />
              )}
              {scanning && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/50 backdrop-blur-[1px]">
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.95)] animate-scan-sweep" />
                  <div className="rounded-xl bg-white/95 px-4 py-3 shadow-lg flex items-center gap-3">
                    <ScanLine className="h-5 w-5 text-indigo-600 animate-pulse" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Comparing scene clearance...
                      </div>
                      <div className="text-xs text-slate-500">
                        Checking walkway width, vehicle presence, and debris delta
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Verification Result Banner */}
          {verified && selectedMeta && (
            <div
              className={`flex items-start gap-3 rounded-xl border p-4 animate-fade-up ${
                selectedMeta.outcome === 'Resolved'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              {selectedMeta.outcome === 'Resolved' ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {selectedMeta.outcome} — {selectedMeta.confidence}% confidence
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Privacy blur verified
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed opacity-90">
                  {selectedMeta.summary}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2.5">
            {!verified ? (
              <button
                type="button"
                disabled={scanning}
                onClick={runAiVerification}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors"
              >
                <ScanLine className="h-4 w-4" />
                <span>{scanning ? 'Verifying...' : 'Run AI Verification Check'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={runAiVerification}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Re-run Check
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-white transition-colors ${
                    selectedMeta?.outcome === 'Resolved'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {selectedMeta?.outcome === 'Resolved'
                      ? 'Confirm & Close Ticket'
                      : 'Keep Open & Log Re-check'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
