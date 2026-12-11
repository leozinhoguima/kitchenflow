import { useWindowDimensions } from 'react-native';

/** Tablet (ou celular deitado com tela larga): mostra as colunas lado a lado. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { isWide: width >= 768, isLandscape: width > height, width };
}
