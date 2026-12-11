import QRCode from 'qrcode';

/** Link do Expo Go para o canal "production" do EAS Update (cada `eas update` novo chega por ele). */
const DEFAULT_EXPO_URL =
  'exp://u.expo.dev/a29de6d8-09e3-447c-9c74-f0bbaa0b9faf?channel-name=production&runtime-version=exposdk:58.0.0';

/** QR code para abrir o app no Expo Go. Dá para trocar o link com NEXT_PUBLIC_EXPO_URL. */
export async function AppQrCode() {
  const url = process.env.NEXT_PUBLIC_EXPO_URL || DEFAULT_EXPO_URL;
  if (!url) {
    return (
      <div className="grid h-56 w-56 place-items-center rounded-2xl border-2 border-dashed border-stone-700 p-6 text-center text-sm text-stone-500">
        O QR code aparece aqui quando o app for publicado no Expo.
      </div>
    );
  }
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, color: { dark: '#0c0a09', light: '#ffffff' } });
  return (
    <div className="w-56">
      <div className="rounded-2xl bg-white p-3" role="img" aria-label="QR code para abrir o KitchenFlow no Expo Go" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}
