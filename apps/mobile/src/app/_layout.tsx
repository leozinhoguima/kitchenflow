import '../global.css';

import { DarkTheme, ThemeProvider } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { StatusBar } from 'expo-status-bar';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: '#0c0a09', card: '#1c1917', primary: '#f59e0b' } };

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <NativeTabs backgroundColor="#1c1917" indicatorColor="#44403c" labelStyle={{ selected: { color: '#f59e0b' } }} tintColor="#f59e0b">
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Cozinha</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'flame', selected: 'flame.fill' }} md="skillet" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="salao">
          <NativeTabs.Trigger.Label>Salão</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'list.clipboard', selected: 'list.clipboard.fill' }} md="room_service" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="cardapio">
          <NativeTabs.Trigger.Label>Cardápio</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'book', selected: 'book.fill' }} md="menu_book" />
        </NativeTabs.Trigger>
      </NativeTabs>
    </ThemeProvider>
  );
}
