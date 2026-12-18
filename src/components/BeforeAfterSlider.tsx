import { useRef, useState } from 'react';
import { Columns2, MoveHorizontal, SlidersHorizontal } from 'lucide-react';
import { BlurRegion } from '../types';
import { PrivacyImage } from './PrivacyImage';

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  beforeBlurRegions?: BlurRegion[];
  afterBlurRegions?: BlurRegion[];
  blurred?: boolean;
  defaultMode?: 'slider' | 'side-by-side';
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeBlurRegions = [],
  afterBlurRegions = [],
  blurred = true,
  defaultMode = 'slider',
}: BeforeAfterSliderProps) {
  const [mode, setMode] = useState<'slider' | 'side-by-side'>(defaultMode);
  const [split, setSplit] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(4, Math.min(96, Math.round(pct))));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-600">
          {mode === 'slider' ? 'Drag handle to compare clearing result' : 'Side-by-side inspection'}
        </span>
        <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setMode('slider')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'slider'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Slider</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('side-by-side')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              mode === 'side-by-side'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Side-by-Side</span>
          </button>
        </div>
      </div>

      {mode === 'slider' ? (
        <div
          ref={containerRef}
          className="relative aspect-[4/3] w-full cursor-ew-resize overflow-hidden rounded-xl border border-slate-200 bg-slate-900 touch-none"
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromClientX(e.clientX);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        >
          {/* After image (base layer) */}
          <div className="absolute inset-0">
            <PrivacyImage
              src={afterUrl}
              alt="After clearing verification photo"
              blurred={blurred}
              blurRegions={afterBlurRegions}
              aspectClass="h-full w-full"
            />
          </div>

          {/* Before image (clipped left side) */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          >
            <PrivacyImage
              src={beforeUrl}
              alt="Before incident report photo"
              blurred={blurred}
              blurRegions={beforeBlurRegions}
              aspectClass="h-full w-full"
            />
          </div>

          {/* Scrim labels */}
          <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-slate-900/75 px-2 py-1 text-xs font-medium text-white backdrop-blur-sm">
            Before
          </div>
          <div className="pointer-events-none absolute top-3 right-3 rounded-md bg-emerald-700/85 px-2 py-1 text-xs font-medium text-white backdrop-blur-sm">
            After
          </div>

          {/* Divider line & thumb */}
          <div
            className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(15,23,42,0.45)]"
            style={{ left: `${split}%` }}
          >
            <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900 shadow-md">
              <MoveHorizontal className="h-4 w-4" />
            </div>
          </div>

          {/* Accessible range input */}
          <input
            type="range"
            min={4}
            max={96}
            value={split}
            aria-label="Before and after comparison position"
            onChange={(e) => setSplit(Number(e.target.value))}
            className="sr-only"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Before</span>
              <span className="text-slate-500">Initial report</span>
            </div>
            <PrivacyImage
              src={beforeUrl}
              alt="Before incident photo"
              blurred={blurred}
              blurRegions={beforeBlurRegions}
              className="rounded-xl border border-slate-200"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-emerald-700">After</span>
              <span className="text-slate-500">Clearing inspection</span>
            </div>
            <PrivacyImage
              src={afterUrl}
              alt="After clearing inspection photo"
              blurred={blurred}
              blurRegions={afterBlurRegions}
              className="rounded-xl border border-emerald-200"
            />
          </div>
        </div>
      )}
    </div>
  );
}
