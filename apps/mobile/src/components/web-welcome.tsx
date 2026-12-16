import { useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useLayout } from '@/hooks/use-layout';

/**
 * Apresentação da versão web: é a primeira coisa que aparece ao abrir o endereço principal no navegador
 * (o link do currículo). "Abrir o app no navegador" fecha a apresentação e mostra a Cozinha; ela não volta
 * na mesma sessão. Links diretos para uma aba (ex.: /salao) e o app no celular não mostram a apresentação.
 */
const SEEN_KEY = 'kitchenflow:apresentacao-vista';
const REPO_URL = 'https://github.com/leozinhoguima/kitchenflow';
const APP_STORE_URL = 'https://apps.apple.com/app/expo-go/id982107779';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=host.exp.exponent';

const FEATURES = [
  ['Cozinha', 'Fila Novo → Preparando → Pronto com cronômetro: amarelo perto do tempo-alvo, vermelho quando atrasa.'],
  ['Salão', 'Mapa de mesas, consumo da mesa e fechamento de conta com serviço, desconto, divisão e pagamento misto.'],
  ['Retirada', 'Painel do balcão com os pedidos prontos em letras grandes e o tempo de espera.'],
  ['Relatórios', 'Caixa do dia, contas fechadas, tempo médio, % no prazo, atrasos por estação e pratos mais pedidos.'],
  ['Cardápio', 'Em Gerenciar, desligue o que acabou: o Salão bloqueia na hora, e a API recusa o pedido.'],
  ['Histórico e cancelamento', 'Cada etapa do pedido fica registrada; cancelar exige justificativa.'],
] as const;

const STACK = 'Expo (React Native) · Expo Router · NativeWind · NestJS · TypeORM · PostgreSQL · Socket.IO · Vercel · Neon';

function shouldShow() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (window.location.pathname !== '/') return false;
  try {
    return window.sessionStorage.getItem(SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

export function WebWelcome() {
  const [visible, setVisible] = useState(shouldShow);
  const { isDesktop } = useLayout();
  if (!visible) return null;

  const enter = () => {
    try {
      window.sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // sem sessionStorage (modo privado antigo): só fecha
    }
    setVisible(false);
  };

  return (
    <View className="absolute inset-0 z-50 bg-stone-950">
      <View className="bg-brand py-1">
        <Text className="text-center text-xs font-semibold text-stone-950">Ambiente de demonstração · dados fictícios</Text>
      </View>
      <ScrollView contentContainerClassName="items-center px-6 py-12">
        <View className="w-full max-w-5xl">
          <View className={isDesktop ? 'flex-row items-center' : ''}>
            {/* Texto e botão principal */}
            <View className={isDesktop ? 'flex-1 pr-12' : ''}>
              <Text className="text-sm font-bold uppercase tracking-widest text-brand">Projeto de portfólio</Text>
              <Text accessibilityRole="header" className="mt-3 text-4xl font-black text-stone-50 lg:text-5xl">
                KitchenFlow: painel de cozinha para restaurantes
              </Text>
              <Text className="mt-4 text-lg leading-7 text-stone-300">
                App de KDS (Kitchen Display System) para celular e tablet: os pedidos entram numa fila, a cozinha marca
                preparando e pronto, e cada pedido mostra um cronômetro. A demonstração está sempre movimentada, sem login.
              </Text>
              <View className="mt-8 flex-row flex-wrap items-center">
                <Pressable
                  onPress={enter}
                  accessibilityRole="button"
                  className="mb-3 mr-3 rounded-xl bg-brand px-7 py-4 hover:opacity-90 active:opacity-80">
                  <Text className="text-lg font-bold text-stone-950">Abrir o app no navegador →</Text>
                </Pressable>
                <Pressable
                  onPress={() => Linking.openURL(REPO_URL)}
                  accessibilityRole="link"
                  className="mb-3 rounded-xl border border-stone-700 px-6 py-4 hover:border-brand active:opacity-80">
                  <Text className="text-base font-semibold text-stone-100">Código no GitHub</Text>
                </Pressable>
              </View>
              <Text className="text-sm text-stone-500">Funciona direto no navegador, sem instalar nada.</Text>
            </View>

            {/* QR code para o celular */}
            <View className={`rounded-3xl border border-stone-800 bg-stone-900 p-6 ${isDesktop ? 'w-80' : 'mt-10'}`}>
              <Text className="text-lg font-bold text-stone-50">Ou abra no celular</Text>
              <View className="mt-4 items-center rounded-2xl bg-white p-3">
                <Image
                  source={require('../../assets/images/expo-go-qr.png')}
                  style={{ width: 208, height: 208 }}
                  accessibilityLabel="QR code para abrir o KitchenFlow no Expo Go"
                />
              </View>
              <Text className="mt-4 text-sm leading-5 text-stone-300">
                1. Instale o Expo Go (grátis):{' '}
                <Text className="text-brand underline" onPress={() => Linking.openURL(APP_STORE_URL)}>
                  App Store
                </Text>{' '}
                ou{' '}
                <Text className="text-brand underline" onPress={() => Linking.openURL(PLAY_URL)}>
                  Google Play
                </Text>
                .
              </Text>
              <Text className="mt-2 text-sm leading-5 text-stone-300">
                2. No iPhone, aponte a câmera para o código. No Android, use &quot;Scan QR code&quot; no Expo Go.
              </Text>
            </View>
          </View>

          {/* O que tem */}
          <View className="mt-14 flex-row flex-wrap" style={{ marginHorizontal: -8 }}>
            {FEATURES.map(([title, text]) => (
              <View key={title} className="p-2" style={{ width: isDesktop ? '33.333%' : '100%' }}>
                <View className="h-full rounded-2xl border border-stone-800 bg-stone-900 p-5">
                  <Text className="font-bold text-brand">{title}</Text>
                  <Text className="mt-1 text-sm leading-5 text-stone-300">{text}</Text>
                </View>
              </View>
            ))}
          </View>
          <Text className="mt-8 text-center text-sm text-stone-500">{STACK}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
