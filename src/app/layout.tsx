import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'October Chess - Ajedrez con IA',
  description: 'Juego de ajedrez con inteligencia artificial usando minimax con poda alfa-beta',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className={inter.className}>
        <main className="min-h-screen bg-gradient-to-br from-amber-100 via-amber-50 to-orange-100">
          {children}
        </main>
      </body>
    </html>
  );
}
