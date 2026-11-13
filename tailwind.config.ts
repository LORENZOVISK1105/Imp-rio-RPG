import type { Config } from 'tailwindcss';

// Design thinking: a paleta é "estúdio de TV à noite" — azul-marinho profundo como base (reduz fadiga na transmissão longa),
// vidro translúcido para hierarquia (cards flutuam sobre o mapa) e cor SÓ nos dados (candidatos), nunca na moldura.
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: { extend: {
    fontFamily: { sans: ['var(--font-sans)', 'system-ui', 'sans-serif'], mono: ['var(--font-mono)', 'ui-monospace', 'monospace'] },
    colors: { ink: { 950: '#060a13', 900: '#0a1020', 800: '#101a30' } },
  } },
} satisfies Config;
