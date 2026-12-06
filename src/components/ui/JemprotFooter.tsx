'use client';

export const LOGO_KARANGANYAR_URL =
  'https://lh3.googleusercontent.com/d/1e1LH5ZgYyLjclSNXwMAU5Zy_PKiju5z-';
export const LOGO_JEMPROT_URL =
  'https://i.ibb.co.com/KpqwmHd6/Logo-Jemprot-2-1-removebg-preview.png';

export function JemprotFooter({ dark = false }: { dark?: boolean }) {
  return (
    <footer
      className={`w-full border-t py-4 text-center text-xs ${
        dark
          ? 'border-white/10 bg-slate-950/50 text-slate-400'
          : 'border-slate-200/80 bg-white/80 text-slate-500'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-1.5 px-4">
        <span className="font-medium tracking-wider uppercase text-[11px]">
          DIGITALLY SHAPED BY
        </span>
        <img
          src={LOGO_JEMPROT_URL}
          alt="Logo JeMPROT"
          className={`inline-block h-5 sm:h-6 mx-1 object-contain transition-all duration-300 ${
            dark
              ? 'brightness-[4] contrast-150 saturate-150 drop-shadow-[0_0_10px_rgba(56,189,248,0.8)]'
              : 'contrast-125 drop-shadow-xs'
          }`}
        />
        <span
          className={`font-semibold text-[11px] sm:text-xs ${
            dark ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          [BIDANG PAUD &amp; DIKMAS 2026]
        </span>
      </div>
    </footer>
  );
}
