import { useState } from 'react';
import { CameraOff, ShieldCheck } from 'lucide-react';
import { BlurRegion } from '../types';

interface PrivacyImageProps {
  src: string;
  alt: string;
  blurred?: boolean;
  blurRegions?: BlurRegion[];
  aspectClass?: string;
  className?: string;
  showPrivacyBadge?: boolean;
  compact?: boolean;
}

export function PrivacyImage({
  src,
  alt,
  blurred = false,
  blurRegions = [],
  aspectClass = 'aspect-[4/3]',
  className = '',
  showPrivacyBadge = false,
  compact = false,
}: PrivacyImageProps) {
  const [failed, setFailed] = useState(false);
  const hasSrc = Boolean(src && src.trim().length > 0);

  return (
    <div
      className={`relative overflow-hidden bg-slate-100 select-none ${aspectClass} ${className}`}
    >
      {!hasSrc || failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-100 text-slate-500">
          <CameraOff className={compact ? 'h-4 w-4' : 'h-6 w-6'} />
          {!compact && <span className="text-xs font-medium">Photo unavailable</span>}
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-[filter] duration-200 ${
            blurred && blurRegions.length === 0 ? 'blur-[6px] scale-[1.03]' : ''
          }`}
        />
      )}

      {/* Targeted Data Privacy Act redaction zones */}
      {hasSrc && !failed && blurred && blurRegions.length > 0 && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {blurRegions.map((region, idx) => (
            <div
              key={`${region.label}-${idx}`}
              style={{
                left: `${region.x}%`,
                top: `${region.y}%`,
                width: `${region.w}%`,
                height: `${region.h}%`,
              }}
              className="absolute flex items-center justify-center rounded-sm border border-white/50 bg-slate-900/25 backdrop-blur-lg transition-opacity duration-200"
            >
              {!compact && (
                <span className="sr-only">{region.label} blurred for privacy</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Compact or full Data Privacy Act shield overlay */}
      {blurred && showPrivacyBadge && (
        <div
          className={`absolute left-2.5 bottom-2.5 flex items-center gap-1.5 rounded-md bg-slate-900/80 text-white backdrop-blur-sm ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs font-medium'
          }`}
        >
          <ShieldCheck className={compact ? 'h-3 w-3 text-emerald-400' : 'h-3.5 w-3.5 text-emerald-400'} />
          <span>{compact ? 'Blurred' : 'Data Privacy Act Safe'}</span>
        </div>
      )}
    </div>
  );
}
