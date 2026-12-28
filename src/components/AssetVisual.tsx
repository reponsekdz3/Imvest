import { useState } from 'react';
import type { CatalogAsset } from '../types';

interface AssetVisualProps {
  asset: CatalogAsset;
  className?: string;
}

function TechnicalBlueprint({
  variant,
  code,
}: {
  variant: NonNullable<CatalogAsset['blueprintVariant']>;
  code: string;
}) {
  return (
    <div className="w-full h-full bg-[#F4F4F5] relative flex items-center justify-center overflow-hidden">
      <svg
        viewBox="0 0 400 300"
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={`grid-${code}`}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="#D5DCE4"
              strokeWidth="0.75"
            />
          </pattern>
        </defs>
        <rect width="400" height="300" fill={`url(#grid-${code})`} />

        {variant === 'drill-head' && (
          <g transform="translate(200, 150)" fill="none" stroke="#1E293B" strokeWidth="1.75">
            <rect x="-56" y="-88" width="112" height="34" rx="2" fill="#DDE3EA" />
            <path d="M-46 -54 L-34 52 L0 86 L34 52 L46 -54 Z" fill="#CFD7E1" />
            <line x1="-22" y1="-54" x2="-16" y2="68" stroke="#3F3F46" strokeWidth="1.2" />
            <line x1="22" y1="-54" x2="16" y2="68" stroke="#3F3F46" strokeWidth="1.2" />
            <circle cx="-18" cy="18" r="14" fill="#B8C4D1" />
            <circle cx="18" cy="18" r="14" fill="#B8C4D1" />
            <circle cx="0" cy="-14" r="16" fill="#B8C4D1" />
            <circle cx="0" cy="-14" r="5" fill="#C2410C" stroke="none" />
            <line x1="-90" y1="86" x2="90" y2="86" stroke="#71717A" strokeDasharray="4 4" strokeWidth="1" />
          </g>
        )}

        {variant === 'excavator' && (
          <g transform="translate(198, 156)" fill="none" stroke="#1E293B" strokeWidth="1.75">
            <rect x="-118" y="34" width="132" height="26" rx="13" fill="#27272A" />
            <circle cx="-100" cy="47" r="7" fill="#E2E8F0" />
            <circle cx="-52" cy="47" r="7" fill="#E2E8F0" />
            <circle cx="-4" cy="47" r="7" fill="#E2E8F0" />
            <rect x="-98" y="-12" width="84" height="42" rx="4" fill="#CBD5E1" />
            <rect x="-46" y="-44" width="38" height="32" rx="3" fill="#E2E8F0" />
            <path d="M-8 -16 L58 -68 L108 -18 L92 -6 L54 -44 L4 -2 Z" fill="#B8C4D1" />
            <path d="M108 -18 L128 24 L106 42 L86 24 L98 4 Z" fill="#71717A" />
            <circle cx="58" cy="-58" r="5" fill="#C2410C" stroke="none" />
            <circle cx="102" cy="-12" r="5" fill="#C2410C" stroke="none" />
            <line x1="-142" y1="62" x2="148" y2="62" stroke="#71717A" strokeDasharray="4 4" strokeWidth="1" />
          </g>
        )}

        {variant === 'gt-car' && (
          <g transform="translate(200, 158)" fill="none" stroke="#1E293B" strokeWidth="1.75">
            <path
              d="M-136 18 C-136 -6 -112 -18 -72 -22 L-22 -48 C18 -54 60 -46 92 -20 L132 -6 C138 -2 140 8 136 18 Z"
              fill="#CBD5E1"
            />
            <path
              d="M-46 -22 L-16 -40 C16 -45 48 -39 74 -22 Z"
              fill="#E6EBF1"
              stroke="#3F3F46"
              strokeWidth="1.2"
            />
            <line x1="-122" y1="0" x2="122" y2="0" stroke="#C2410C" strokeWidth="1.8" />
            <circle cx="-82" cy="20" r="24" fill="#1E293B" />
            <circle cx="-82" cy="20" r="11" fill="#E2E8F0" />
            <circle cx="82" cy="20" r="24" fill="#1E293B" />
            <circle cx="82" cy="20" r="11" fill="#E2E8F0" />
            <line x1="-152" y1="45" x2="152" y2="45" stroke="#71717A" strokeDasharray="4 4" strokeWidth="1" />
          </g>
        )}

        {variant === 'robot-arm' && (
          <g transform="translate(200, 162)" fill="none" stroke="#1E293B" strokeWidth="1.75">
            <rect x="-66" y="42" width="132" height="22" rx="3" fill="#27272A" />
            <path d="M-38 42 L-26 6 L26 6 L38 42 Z" fill="#CBD5E1" />
            <path d="M-12 6 L-62 -56 L-44 -68 L12 -4 Z" fill="#DDE3EA" />
            <path d="M-50 -62 L38 -84 L46 -64 L-40 -42 Z" fill="#B8C4D1" />
            <circle cx="0" cy="4" r="10" fill="#C2410C" stroke="none" />
            <circle cx="-48" cy="-56" r="9" fill="#3F3F46" />
            <circle cx="42" cy="-74" r="8" fill="#C2410C" stroke="none" />
            <path d="M50 -74 L74 -62 M50 -74 L74 -84" stroke="#1E293B" strokeWidth="2.4" />
            <line x1="-120" y1="64" x2="120" y2="64" stroke="#71717A" strokeDasharray="4 4" strokeWidth="1" />
          </g>
        )}

        {variant === 'fleet-van' && (
          <g transform="translate(200, 158)" fill="none" stroke="#1E293B" strokeWidth="1.75">
            <path
              d="M-124 22 L-124 -44 C-124 -52 -118 -58 -110 -58 L38 -58 L82 -26 L120 -12 C126 -10 130 -4 130 2 L130 22 Z"
              fill="#D9E0E8"
            />
            <rect x="-112" y="-46" width="138" height="58" fill="#E6EBF1" stroke="#71717A" strokeWidth="1.2" />
            <path d="M48 -46 L78 -22 L106 -12 L48 -12 Z" fill="#C4D0DC" stroke="#3F3F46" strokeWidth="1.2" />
            <line x1="-88" y1="-26" x2="-4" y2="-26" stroke="#C2410C" strokeWidth="2" />
            <line x1="-88" y1="-12" x2="-28" y2="-12" stroke="#71717A" strokeWidth="1.2" />
            <circle cx="-78" cy="24" r="22" fill="#27272A" />
            <circle cx="-78" cy="24" r="9" fill="#E2E8F0" />
            <circle cx="80" cy="24" r="22" fill="#27272A" />
            <circle cx="80" cy="24" r="9" fill="#E2E8F0" />
            <line x1="-145" y1="46" x2="148" y2="46" stroke="#71717A" strokeDasharray="4 4" strokeWidth="1" />
          </g>
        )}

        {variant === 'cnc-cell' && (
          <g transform="translate(200, 152)" fill="none" stroke="#1E293B" strokeWidth="1.75">
            <rect x="-106" y="-66" width="212" height="132" rx="3" fill="#D9E0E8" />
            <rect x="-86" y="-44" width="124" height="84" fill="#E8EDF2" stroke="#3F3F46" strokeWidth="1.3" />
            <rect x="-42" y="-44" width="36" height="44" fill="#B8C4D1" />
            <path d="M-24 0 L-12 24 L-36 24 Z" fill="#C2410C" stroke="none" />
            <rect x="-64" y="24" width="80" height="14" fill="#71717A" stroke="none" />
            <rect x="52" y="-44" width="42" height="58" fill="#C7D2DE" stroke="#3F3F46" strokeWidth="1.2" />
            <rect x="60" y="-34" width="26" height="18" fill="#111317" stroke="none" />
            <line x1="60" y1="-4" x2="86" y2="-4" stroke="#3F3F46" strokeWidth="1.4" />
            <line x1="60" y1="5" x2="86" y2="5" stroke="#3F3F46" strokeWidth="1.4" />
          </g>
        )}

        {variant === 'laser-cutter' && (
          <g transform="translate(200, 154)" fill="none" stroke="#1E293B" strokeWidth="1.75">
            <rect x="-122" y="-12" width="244" height="58" rx="2" fill="#D5DDE6" />
            <rect x="-104" y="-30" width="208" height="18" fill="#E7ECF2" stroke="#3F3F46" strokeWidth="1.2" />
            <rect x="-32" y="-76" width="64" height="36" rx="2" fill="#C4CFD9" />
            <rect x="-10" y="-40" width="20" height="22" fill="#27272A" />
            <line x1="0" y1="-18" x2="0" y2="6" stroke="#C2410C" strokeWidth="2.4" />
            <circle cx="0" cy="6" r="5" fill="#C2410C" stroke="none" />
            <line x1="-116" y1="16" x2="116" y2="16" stroke="#71717A" strokeDasharray="6 4" strokeWidth="1" />
          </g>
        )}
      </svg>
      <span className="absolute bottom-3 left-3 font-mono text-[11px] font-medium tracking-wider text-[#3F3F46]">
        SPEC {code}
      </span>
    </div>
  );
}

export function AssetVisual({ asset, className = '' }: AssetVisualProps) {
  const [imgError, setImgError] = useState(false);

  if (asset.imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#F4F4F5] ${className}`}>
        <img
          src={asset.imageUrl}
          alt={asset.title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#F4F4F5] ${className}`}>
      <TechnicalBlueprint
        variant={asset.blueprintVariant ?? 'cnc-cell'}
        code={asset.code}
      />
    </div>
  );
}
