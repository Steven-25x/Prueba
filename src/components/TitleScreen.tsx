import { Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  hasProgress: boolean;
  level: number;
  zoneName: string;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  hasProgress,
  level,
  zoneName,
  muted,
  onStart,
  onToggleMute,
}: TitleScreenProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-10 pointer-events-none"
      style={{
        background:
          'radial-gradient(ellipse at 50% 42%, rgba(10,12,18,0.18) 0%, rgba(10,12,18,0.68) 65%, rgba(6,7,11,0.9) 100%)',
      }}
    >
      {/* Top right audio toggle */}
      <div className="w-full flex justify-end pointer-events-auto">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
          className="flex items-center gap-2 px-3 py-2 text-xs font-medium tracking-wide text-[#e8dfc9] bg-[#0e1017]/85 border border-[#c49c56]/35 hover:border-[#e6be72] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-[#c49c56]" /> : <Volume2 className="w-4 h-4 text-[#c49c56]" />}
          <span>{muted ? 'Audio silenciado' : 'Orquesta activa'}</span>
        </button>
      </div>

      {/* Center Lockup over calm negative space */}
      <div className="flex flex-col items-center text-center max-w-2xl -mt-4 pointer-events-auto">
        {/* Bespoke inline SVG medieval crest & sword lockup */}
        <svg
          viewBox="0 0 180 78"
          className="w-40 h-auto mb-3 drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        >
          {/* Crossed shadow line */}
          <line x1="20" y1="66" x2="160" y2="66" stroke="#c99f54" strokeWidth="1" strokeOpacity="0.6" />
          {/* Crown silhouette */}
          <path
            d="M48 56 L38 28 L66 42 L90 14 L114 42 L142 28 L132 56 Z"
            fill="rgba(22,19,16,0.82)"
            stroke="#dfb468"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Inner jewel */}
          <polygon points="90,30 96,42 90,52 84,42" fill="#d97b32" stroke="#f5d592" strokeWidth="1" />
          {/* Vertical sword finial */}
          <line x1="90" y1="4" x2="90" y2="74" stroke="#f2d699" strokeWidth="1.5" strokeOpacity="0.7" />
          <line x1="80" y1="66" x2="100" y2="66" stroke="#f2d699" strokeWidth="2" />
        </svg>

        <h1
          className="text-5xl md:text-6xl font-bold tracking-[0.09em] text-[#f4ecda] leading-tight"
          style={{
            fontFamily: 'var(--font-display)',
            textShadow: '0 4px 24px rgba(0,0,0,0.92), 0 0 28px rgba(212,158,72,0.22)',
            textWrap: 'balance',
          }}
        >
          Corona de Ceniza
        </h1>

        <p className="mt-3 text-sm md:text-base text-[#cfc6b4] tracking-wide max-w-lg drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          Plataformas y acero en las ruinas del reino caído
        </p>

        {hasProgress && (
          <div className="mt-3 text-xs text-[#d6b372] tracking-wider tabular-nums">
            <span>Nivel {level}</span>
            <span className="mx-2 text-[#807259]">·</span>
            <span>{zoneName}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onStart}
          className="mt-8 px-12 py-3.5 text-sm font-semibold tracking-[0.14em] uppercase text-[#14100a] bg-gradient-to-b from-[#e8c272] to-[#be8e3f] border border-[#f7dfa6] hover:from-[#f3cf80] hover:to-[#ce9b48] transition-colors cursor-pointer shadow-[0_10px_28px_rgba(0,0,0,0.72)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d592]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {hasProgress ? 'Continuar' : 'Jugar'}
        </button>
      </div>

      {/* Single flat control-hint line */}
      <div className="text-xs text-[#cfc6b2]/90 tracking-wide text-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
        Controles táctiles en pantalla · Arrastra para rotar cámara · Compatible con teclado
      </div>
    </div>
  );
}
