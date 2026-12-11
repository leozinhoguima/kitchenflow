import type { Station } from '@kitchenflow/shared';

export interface MenuSeedItem {
  key: string;
  name: string;
  description: string;
  station: Station;
  targetMinutes: number;
  priceCents: number;
  /** Popularidade na geração de pedidos da demo (quanto maior, mais pedido). */
  popularity: number;
  /** Prato principal, acompanhamento, bebida ou sobremesa: guia a montagem de pedidos realistas. */
  course: 'principal' | 'acompanhamento' | 'bebida' | 'sobremesa';
}

/** Cardápio fictício do restaurante da demonstração. */
export const MENU_SEED: readonly MenuSeedItem[] = [
  // Chapa
  { key: 'hamburguer', name: 'Hambúrguer Artesanal', description: 'Blend 180 g, queijo prato, alface e tomate no pão brioche', station: 'chapa', targetMinutes: 12, priceCents: 3890, popularity: 10, course: 'principal' },
  { key: 'smash', name: 'Smash Burger Duplo', description: 'Dois smash de 90 g, cheddar e cebola caramelizada', station: 'chapa', targetMinutes: 10, priceCents: 3590, popularity: 9, course: 'principal' },
  { key: 'picanha', name: 'Picanha na Chapa', description: '300 g de picanha com farofa e vinagrete', station: 'chapa', targetMinutes: 18, priceCents: 7990, popularity: 6, course: 'principal' },
  { key: 'frango', name: 'Frango Grelhado com Legumes', description: 'Filé de frango, legumes salteados e arroz', station: 'chapa', targetMinutes: 14, priceCents: 4290, popularity: 7, course: 'principal' },
  { key: 'misto', name: 'Misto Quente', description: 'Pão de forma, presunto e queijo', station: 'chapa', targetMinutes: 6, priceCents: 1890, popularity: 4, course: 'principal' },
  // Fritura
  { key: 'batata', name: 'Batata Frita', description: 'Porção com 400 g e maionese da casa', station: 'fritura', targetMinutes: 8, priceCents: 2490, popularity: 10, course: 'acompanhamento' },
  { key: 'mandioca', name: 'Mandioca Frita', description: 'Porção crocante com manteiga de garrafa', station: 'fritura', targetMinutes: 9, priceCents: 2290, popularity: 5, course: 'acompanhamento' },
  { key: 'pastel', name: 'Pastéis Sortidos', description: 'Seis mini pastéis de carne, queijo e palmito', station: 'fritura', targetMinutes: 7, priceCents: 2690, popularity: 6, course: 'acompanhamento' },
  { key: 'isca', name: 'Isca de Peixe', description: 'Tilápia empanada com molho tártaro', station: 'fritura', targetMinutes: 10, priceCents: 3990, popularity: 4, course: 'principal' },
  { key: 'bolinho', name: 'Bolinho de Bacalhau', description: 'Oito unidades', station: 'fritura', targetMinutes: 8, priceCents: 3490, popularity: 4, course: 'acompanhamento' },
  // Saladas
  { key: 'caesar', name: 'Salada Caesar', description: 'Alface americana, croutons, parmesão e molho caesar', station: 'saladas', targetMinutes: 6, priceCents: 2990, popularity: 6, course: 'principal' },
  { key: 'tropical', name: 'Salada Tropical', description: 'Folhas, manga, palmito e molho de maracujá', station: 'saladas', targetMinutes: 5, priceCents: 2790, popularity: 4, course: 'acompanhamento' },
  { key: 'caprese', name: 'Salada Caprese', description: 'Tomate, muçarela de búfala e manjericão', station: 'saladas', targetMinutes: 5, priceCents: 3190, popularity: 3, course: 'acompanhamento' },
  { key: 'quinoa', name: 'Bowl de Quinoa', description: 'Quinoa, grão-de-bico, legumes assados e tahine', station: 'saladas', targetMinutes: 7, priceCents: 3690, popularity: 4, course: 'principal' },
  // Bebidas
  { key: 'laranja', name: 'Suco de Laranja', description: '500 ml, feito na hora', station: 'bebidas', targetMinutes: 3, priceCents: 1190, popularity: 7, course: 'bebida' },
  { key: 'limonada', name: 'Limonada Suíça', description: '500 ml', station: 'bebidas', targetMinutes: 4, priceCents: 1290, popularity: 8, course: 'bebida' },
  { key: 'caipirinha', name: 'Caipirinha de Limão', description: 'Cachaça artesanal', station: 'bebidas', targetMinutes: 5, priceCents: 2190, popularity: 5, course: 'bebida' },
  { key: 'refri', name: 'Refrigerante Lata', description: '350 ml', station: 'bebidas', targetMinutes: 1, priceCents: 690, popularity: 9, course: 'bebida' },
  { key: 'expresso', name: 'Café Expresso', description: 'Grãos do sul de Minas', station: 'bebidas', targetMinutes: 2, priceCents: 690, popularity: 5, course: 'bebida' },
  // Sobremesas
  { key: 'pudim', name: 'Pudim de Leite', description: 'Fatia com calda de caramelo', station: 'sobremesas', targetMinutes: 3, priceCents: 1590, popularity: 6, course: 'sobremesa' },
  { key: 'petit', name: 'Petit Gâteau', description: 'Com sorvete de creme', station: 'sobremesas', targetMinutes: 12, priceCents: 2490, popularity: 5, course: 'sobremesa' },
  { key: 'brigadeiro', name: 'Brigadeiro de Colher', description: 'Com granulado belga', station: 'sobremesas', targetMinutes: 2, priceCents: 1290, popularity: 4, course: 'sobremesa' },
  { key: 'acai', name: 'Açaí na Tigela', description: '400 ml com banana e granola', station: 'sobremesas', targetMinutes: 5, priceCents: 2290, popularity: 5, course: 'sobremesa' },
  { key: 'mousse', name: 'Mousse de Maracujá', description: 'Taça individual', station: 'sobremesas', targetMinutes: 3, priceCents: 1490, popularity: 3, course: 'sobremesa' },
];
