import type { Metadata } from 'next';
import { DemoBanner } from '@/components/DemoBanner';
import './globals.css';

export const metadata: Metadata = {
  title: 'KitchenFlow · Painel de cozinha para restaurantes',
  description: 'Painel de cozinha (KDS) de restaurante. Projeto de portfólio com dados fictícios.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen">
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}
