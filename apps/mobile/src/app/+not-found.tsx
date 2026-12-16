import { Link, Redirect, usePathname } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** Caminhos antigos ou fáceis de adivinhar que levam a uma aba. */
const ALIASES: Record<string, '/'> = { '/cozinha': '/' };

/** Página para endereços que não existem (ex.: link digitado errado). */
export default function NotFound() {
  const pathname = usePathname();
  const alias = ALIASES[pathname.replace(/\/+$/, '').toLowerCase()];
  if (alias) return <Redirect href={alias} />;

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-stone-950 px-6">
      <View className="w-full max-w-md items-center rounded-2xl border border-stone-800 bg-stone-900 px-6 py-8">
        <Text className="text-5xl font-bold text-brand">404</Text>
        <Text className="mt-3 text-center text-xl font-bold text-stone-50">Página não encontrada</Text>
        <Text className="mt-2 text-center text-sm text-stone-400">
          O endereço <Text className="font-mono text-stone-300">{pathname}</Text> não existe no KitchenFlow.
        </Text>
        <Link href="/" asChild replace>
          <Pressable accessibilityRole="button" className="mt-6 h-12 w-full items-center justify-center rounded-xl bg-brand active:opacity-80">
            <Text className="text-base font-bold text-stone-950">Voltar para a Cozinha</Text>
          </Pressable>
        </Link>
      </View>
    </SafeAreaView>
  );
}
