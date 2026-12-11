import type { Metadata } from 'next';
import { Reports } from './Reports';

export const metadata: Metadata = { title: 'Relatórios · KitchenFlow' };

export default function ReportsPage() {
  return <Reports />;
}
