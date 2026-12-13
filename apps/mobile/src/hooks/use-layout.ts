import { Platform, useWindowDimensions } from 'react-native';

/** Largura máxima das listas no navegador do computador, para as linhas não ficarem esticadas. */
export const DESKTOP_LIST_MAX_WIDTH = 880;

/**
 * `isWide`: tablet (ou celular deitado com tela larga): mostra as colunas lado a lado.
 * `isDesktop`: versão web numa tela de computador (mouse, sem rolagem lateral cômoda).
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { isWide: width >= 768, isLandscape: width > height, isDesktop: Platform.OS === 'web' && width >= 1024, width };
}
