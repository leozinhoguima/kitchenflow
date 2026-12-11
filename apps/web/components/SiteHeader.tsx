import Link from 'next/link';
import { API_URL } from '@/lib/api';

const LINKS = [
  { href: '/', label: 'Projeto' },
  { href: '/retirada', label: 'Painel de retirada' },
  { href: '/relatorios', label: 'Relatórios' },
];

export function SiteHeader() {
  return (
    <header className="border-b border-stone-800 bg-stone-950/80 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4">
        <Link href="/" className="mr-auto flex items-center gap-2 text-lg font-bold tracking-tight">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-amber-500 text-stone-950">K</span>
          KitchenFlow
        </Link>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="text-sm text-stone-300 hover:text-amber-400">
            {l.label}
          </Link>
        ))}
        <a href={`${API_URL}/api/docs`} target="_blank" rel="noreferrer" className="text-sm text-stone-300 hover:text-amber-400">
          API (Swagger) ↗
        </a>
      </nav>
    </header>
  );
}
