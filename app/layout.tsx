import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/lib/auth';
import { Shell } from '@/components/Shell';
import './globals.css';
import './epic.css';

export const metadata: Metadata = { title: 'Eleição · Voto impresso', description: 'Registro de candidaturas, campanha, votação em cédula de papel, apuração ao vivo no ritmo dos EUA e Gabinete presidencial.' };
export const viewport: Viewport = { themeColor: '#060a14', colorScheme: 'dark' };

// AuthProvider (quem é você + papel) → Shell (login, perfil, casca do Legado, guard) → página.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body><AuthProvider><Shell>{children}</Shell></AuthProvider></body></html>;
}
