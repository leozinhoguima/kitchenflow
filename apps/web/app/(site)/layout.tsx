import { SiteHeader } from '@/components/SiteHeader';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <footer className="mt-24 border-t border-stone-800 py-8 text-center text-sm text-stone-500">
        KitchenFlow · projeto de portfólio · todos os dados são fictícios
      </footer>
    </>
  );
}
