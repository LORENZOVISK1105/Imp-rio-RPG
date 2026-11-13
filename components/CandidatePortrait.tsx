import { hashSeed } from '@/lib/engine/prng';

const SKIN = ['#f1c9a5', '#e6b48a', '#d09a72', '#a8714b', '#6f4630'], HAIR = ['#18120e', '#35261a', '#5e4126', '#9c9c9c', '#d4b06a', '#2a1c14'], SUIT = ['#15213d', '#1c2433', '#262626', '#1b2f4a', '#2a2438'];
const FEM = /^(?:[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]*a|Beatriz|Raquel|Inês|Isabel|Luz|Iris|Ruth|Maitê|Cris)\b/;
/**
 * Retrato do candidato: a FOTO (se o admin colocou uma URL) ou um busto desenhado — rosto, cabelo, terno e gravata na cor do partido — sobre a bandeira do Brasil.
 * O busto é estável (mesmo candidato = mesmo rosto) e serve de "foto" onde o RP ainda não cadastrou uma.
 */
export function CandidatePortrait({ id, name, color, photo, className = '', flag = true }: { id: string; name: string; color: string; photo?: string; className?: string; flag?: boolean }) {
  const h = hashSeed(`face|${id}|${name}`), skin = SKIN[h % SKIN.length], hair = HAIR[(h >> 3) % HAIR.length], suit = SUIT[(h >> 5) % SUIT.length], fem = FEM.test(name), bald = !fem && (h >> 7) % 7 === 0, gray = hair === '#9c9c9c';
  return (
    <div className={`relative aspect-[4/5] overflow-hidden bg-[#0e7a3d] ${className}`}>
      {photo ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={photo} alt={name} className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : (
        <svg viewBox="0 0 100 125" className="h-full w-full" role="img" aria-label={`Retrato de ${name}`} preserveAspectRatio="xMidYMid slice">
          <defs><linearGradient id={`sh${h}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".14" /><stop offset="1" stopColor="#000" stopOpacity=".28" /></linearGradient></defs>
          {flag ? <><rect width="100" height="125" fill="#12a050" /><polygon points="50,6 118,62 50,118 -18,62" fill="#f7d117" /><circle cx="50" cy="62" r="25" fill="#1d3f8f" /><path d="M26 60 Q50 52 74 66" stroke="#fff" strokeWidth="4.5" fill="none" /></> : <rect width="100" height="125" fill="#1b2330" />}
          <rect width="100" height="125" fill="#fff" opacity=".07" />
          {fem && <path d="M24 60 C20 30 34 18 50 18 C66 18 80 30 76 60 C80 84 74 100 70 112 L30 112 C26 100 20 84 24 60Z" fill={hair} />}
          <path d="M6 125 C8 100 26 90 50 88 C74 90 92 100 94 125Z" fill={suit} />
          <path d="M38 88 L50 112 L62 88 L58 86 L50 100 L42 86Z" fill="#f4f4f4" /><path d="M47 94 L53 94 L55 122 L50 126 L45 122Z" fill={color} />
          <rect x="43" y="68" width="14" height="22" rx="5" fill={skin} /><rect x="43" y="78" width="14" height="8" fill="#000" opacity=".12" />
          <ellipse cx="50" cy="52" rx="17.500" ry="21" fill={skin} />
          {!bald && <path d={fem ? 'M32 50 C30 30 40 24 50 24 C60 24 70 30 68 50 C64 40 58 33 50 33 C42 33 36 40 32 50Z' : 'M32.500 46 C31 28 41 24 50 24 C60 24 69 28 67.500 46 C65 38 60 34 50 34 C40 34 35 38 32.500 46Z'} fill={hair} />}
          {gray && !fem && <path d="M32 52 C32 46 34 44 36 44 L36 54Z M68 52 C68 46 66 44 64 44 L64 54Z" fill={hair} />}
          <ellipse cx="43.500" cy="53" rx="2" ry="1.600" fill="#1a1a1a" /><ellipse cx="56.500" cy="53" rx="2" ry="1.600" fill="#1a1a1a" />
          <path d="M42 62 Q50 68 58 62" stroke="#7a3b2e" strokeWidth="1.800" fill="none" strokeLinecap="round" />
          <rect width="100" height="125" fill={`url(#sh${h})`} />
        </svg>
      )}
    </div>
  );
}
