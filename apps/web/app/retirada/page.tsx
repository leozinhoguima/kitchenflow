import type { Metadata } from 'next';
import { PickupBoard } from './PickupBoard';

export const metadata: Metadata = { title: 'Painel de retirada · KitchenFlow' };

export default function PickupPage() {
  return <PickupBoard />;
}
