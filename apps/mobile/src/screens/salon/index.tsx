import { REALTIME_EVENTS, STATION_LABELS, STATIONS, type MenuItemDto, type OrderDto } from '@kitchenflow/shared';
import { useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, SectionList, Text, TextInput, View } from 'react-native';
import { ErrorBar } from '@/components/error-bar';
import { Screen } from '@/components/screen';
import { Skeleton } from '@/components/skeleton';
import { DESKTOP_LIST_MAX_WIDTH, useLayout } from '@/hooks/use-layout';
import { useLiveData } from '@/hooks/use-live-data';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/format';

const TABLES = Array.from({ length: 30 }, (_, i) => i + 1);
/** Sem tempo real, consulta o cardápio com frequência: outro aparelho pode marcar um item como esgotado. */
const MENU_POLL_MS = 15_000;
const MENU_LIVE_POLL_MS = 60_000;

interface CartLine {
  quantity: number;
  notes: string;
}

export function SalonScreen() {
  const { isWide, isDesktop } = useLayout();
  const {
    data: menu,
    error,
    loading,
    refresh: refreshMenu,
  } = useLiveData(api.menu, { events: [REALTIME_EVENTS.menuUpdated], pollMs: MENU_POLL_MS, livePollMs: MENU_LIVE_POLL_MS });
  const [table, setTable] = useState<number | null>(null);
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [orderNotes, setOrderNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'erro'; text: string } | null>(null);

  const sections = useMemo(
    () =>
      STATIONS.map((s) => ({ title: STATION_LABELS[s], data: (menu ?? []).filter((m) => m.station === s) })).filter(
        (s) => s.data.length,
      ),
    [menu],
  );
  const byId = useMemo(() => new Map((menu ?? []).map((m) => [m.id, m])), [menu]);
  const lines = Object.entries(cart).filter(([, l]) => l.quantity > 0);
  const totalItems = lines.reduce((n, [, l]) => n + l.quantity, 0);
  const totalCents = lines.reduce((n, [id, l]) => n + (byId.get(id)?.priceCents ?? 0) * l.quantity, 0);
  /** Itens do carrinho que esgotaram depois de adicionados: o envio fica bloqueado até tirar. */
  const soldOutInCart = lines.filter(([id]) => byId.get(id)?.available === false).map(([id]) => byId.get(id)!.name);

  const setQty = (id: string, delta: number) => {
    if (delta > 0 && byId.get(id)?.available === false) return; // esgotado: só dá para tirar
    setFeedback(null);
    setCart((c) => {
      const current = c[id] ?? { quantity: 0, notes: '' };
      const quantity = Math.max(0, Math.min(20, current.quantity + delta));
      if (quantity === 0) {
        const { [id]: _, ...rest } = c;
        return rest;
      }
      return { ...c, [id]: { ...current, quantity } };
    });
  };
  const setNotes = (id: string, notes: string) => setCart((c) => ({ ...c, [id]: { ...c[id], notes } }));

  const canSend = table !== null && lines.length > 0 && soldOutInCart.length === 0 && !sending;
  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setFeedback(null);
    try {
      const order: OrderDto = await api.createOrder({
        tableNumber: table,
        notes: orderNotes.trim() || undefined,
        items: lines.map(([menuItemId, l]) => ({ menuItemId, quantity: l.quantity, notes: l.notes.trim() || undefined })),
      });
      setFeedback({ kind: 'ok', text: `Pedido #${order.number} da mesa ${order.tableNumber} enviado para a cozinha.` });
      setCart({});
      setOrderNotes('');
      setTable(null);
    } catch (e) {
      setFeedback({ kind: 'erro', text: e instanceof Error ? e.message : String(e) });
      void refreshMenu(); // ex.: item esgotou neste meio-tempo: a lista passa a mostrar
    } finally {
      setSending(false);
    }
  };

  const summary = (
    <OrderSummary
      table={table}
      lines={lines}
      byId={byId}
      orderNotes={orderNotes}
      onOrderNotes={setOrderNotes}
      totalItems={totalItems}
      totalCents={totalCents}
      soldOutInCart={soldOutInCart}
      canSend={canSend}
      sending={sending}
      onSend={send}
      feedback={feedback}
      compact={!isWide}
    />
  );

  return (
    <Screen title="Salão" subtitle="Lance o pedido da mesa">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ErrorBar message={error} />
        <View className={`flex-1 ${isWide ? 'flex-row' : ''}`}>
          <View className="flex-1">
            <View style={isDesktop ? { width: '100%', maxWidth: DESKTOP_LIST_MAX_WIDTH, alignSelf: 'center' } : undefined}>
              <TablePicker value={table} onChange={(t) => (setTable(t), setFeedback(null))} wrap={isDesktop} />
            </View>
            {loading ? (
              <View className="px-4">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="mb-2 h-16 w-full" />
                ))}
              </View>
            ) : (
              <SectionList
                sections={sections}
                keyExtractor={(m) => m.id}
                stickySectionHeadersEnabled
                keyboardShouldPersistTaps="handled"
                contentContainerClassName="pb-4"
                contentContainerStyle={isDesktop ? { width: '100%', maxWidth: DESKTOP_LIST_MAX_WIDTH, alignSelf: 'center' } : undefined}
                renderSectionHeader={({ section }) => (
                  <Text className="bg-stone-950 px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-wider text-stone-400">
                    {section.title}
                  </Text>
                )}
                renderItem={({ item }) => (
                  <MenuRow
                    item={item}
                    line={cart[item.id]}
                    onMinus={() => setQty(item.id, -1)}
                    onPlus={() => setQty(item.id, +1)}
                    onNotes={(n) => setNotes(item.id, n)}
                  />
                )}
              />
            )}
          </View>
          {isWide ? <View className="w-96 border-l border-stone-800">{summary}</View> : summary}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** No computador as mesas quebram em linhas: com mouse não dá para rolar uma fileira para o lado. */
function TablePicker({ value, onChange, wrap }: { value: number | null; onChange: (t: number) => void; wrap?: boolean }) {
  const buttons = TABLES.map((t) => (
    <Pressable
      key={t}
      onPress={() => onChange(t)}
      accessibilityRole="button"
      accessibilityLabel={`Mesa ${t}`}
      accessibilityState={{ selected: value === t }}
      className={`mb-2 mr-2 h-11 w-11 items-center justify-center rounded-xl border active:opacity-70 ${
        value === t ? 'border-brand bg-brand' : 'border-stone-700 bg-stone-900'
      }`}>
      <Text className={`text-base font-bold ${value === t ? 'text-stone-950' : 'text-stone-200'}`}>{t}</Text>
    </Pressable>
  ));
  return (
    <View>
      <Text className="px-4 pb-1 text-xs font-bold uppercase tracking-wider text-stone-400">Mesa</Text>
      {wrap ? (
        <View className="flex-row flex-wrap px-4">{buttons}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="grow-0" contentContainerClassName="px-4">
          {buttons}
        </ScrollView>
      )}
    </View>
  );
}

function MenuRow({
  item,
  line,
  onMinus,
  onPlus,
  onNotes,
}: {
  item: MenuItemDto;
  line: CartLine | undefined;
  onMinus: () => void;
  onPlus: () => void;
  onNotes: (n: string) => void;
}) {
  const qty = line?.quantity ?? 0;
  const soldOut = !item.available;
  const border = soldOut && qty ? 'border-late bg-late-soft' : qty ? 'border-brand/60 bg-stone-900' : 'border-stone-800 bg-stone-900/60';
  return (
    <View className={`mx-4 mb-2 rounded-xl border px-3 py-2.5 ${border}`}>
      <View className="flex-row items-center">
        <Pressable
          className={`flex-1 pr-2 ${soldOut ? 'opacity-50' : ''}`}
          onPress={onPlus}
          disabled={soldOut}
          accessibilityRole="button"
          accessibilityState={{ disabled: soldOut }}
          accessibilityLabel={soldOut ? `${item.name}, esgotado` : `Adicionar ${item.name}`}>
          <Text className={`text-base font-semibold text-stone-100 ${soldOut ? 'line-through' : ''}`}>{item.name}</Text>
          <Text className="text-xs text-stone-400">{formatPrice(item.priceCents)}</Text>
        </Pressable>
        {soldOut ? (
          <View className="mr-2 rounded-md bg-late-soft px-2 py-1">
            <Text className="text-xs font-bold uppercase text-red-300">Esgotado</Text>
          </View>
        ) : null}
        {qty > 0 ? (
          <>
            <StepButton label="−" onPress={onMinus} a11y={`Remover um ${item.name}`} />
            <Text className="w-8 text-center text-lg font-bold text-stone-50">{qty}</Text>
          </>
        ) : null}
        {soldOut ? null : <StepButton label="+" onPress={onPlus} a11y={`Adicionar ${item.name}`} primary />}
      </View>
      {qty > 0 ? (
        <TextInput
          value={line?.notes ?? ''}
          onChangeText={onNotes}
          placeholder="Observação (ex.: sem cebola)"
          placeholderTextColor="#78716c"
          maxLength={120}
          className="mt-2 rounded-lg bg-stone-800 px-3 py-2 text-sm text-stone-100"
        />
      ) : null}
    </View>
  );
}

function StepButton({ label, onPress, a11y, primary }: { label: string; onPress: () => void; a11y: string; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={6}
      className={`h-10 w-10 items-center justify-center rounded-full active:opacity-70 ${primary ? 'bg-brand' : 'bg-stone-700'}`}>
      <Text className={`text-xl font-bold ${primary ? 'text-stone-950' : 'text-stone-100'}`}>{label}</Text>
    </Pressable>
  );
}

function OrderSummary(props: {
  table: number | null;
  lines: [string, CartLine][];
  byId: Map<string, MenuItemDto>;
  orderNotes: string;
  onOrderNotes: (s: string) => void;
  totalItems: number;
  totalCents: number;
  soldOutInCart: string[];
  canSend: boolean;
  sending: boolean;
  onSend: () => void;
  feedback: { kind: 'ok' | 'erro'; text: string } | null;
  compact: boolean;
}) {
  const { table, lines, byId, totalItems, totalCents, soldOutInCart, canSend, sending, feedback, compact } = props;
  const hint =
    table === null
      ? 'Escolha a mesa'
      : lines.length === 0
        ? 'Adicione itens do cardápio'
        : soldOutInCart.length
          ? 'Tire os itens esgotados'
          : null;

  return (
    <View className={`bg-stone-900 px-4 pt-3 ${compact ? 'border-t border-stone-800 pb-3' : 'flex-1 pb-6'}`}>
      {feedback ? (
        <View className={`mb-3 rounded-lg px-3 py-2 ${feedback.kind === 'ok' ? 'bg-ok-soft' : 'bg-late-soft'}`}>
          <Text className={`text-sm font-semibold ${feedback.kind === 'ok' ? 'text-green-300' : 'text-red-200'}`}>
            {feedback.kind === 'ok' ? '✓ ' : ''}
            {feedback.text}
          </Text>
        </View>
      ) : null}

      {soldOutInCart.length ? (
        <View className="mb-3 rounded-lg bg-late-soft px-3 py-2">
          <Text className="text-sm font-semibold text-red-200">
            Esgotou enquanto você montava o pedido: {soldOutInCart.join(', ')}. Tire do pedido para enviar.
          </Text>
        </View>
      ) : null}

      {!compact ? (
        <>
          <Text className="mb-2 text-lg font-bold text-stone-50">{table ? `Mesa ${table}` : 'Pedido'}</Text>
          <ScrollView className="mb-3 flex-1">
            {lines.length === 0 ? (
              <Text className="text-sm text-stone-500">Nenhum item ainda.</Text>
            ) : (
              lines.map(([id, l]) => (
                <View key={id} className="mb-2">
                  <Text className={`text-base ${byId.get(id)?.available === false ? 'text-red-300 line-through' : 'text-stone-100'}`}>
                    <Text className="font-bold text-brand">{l.quantity}× </Text>
                    {byId.get(id)?.name}
                  </Text>
                  {l.notes.trim() ? <Text className="ml-6 text-sm text-amber-300">↳ {l.notes.trim()}</Text> : null}
                </View>
              ))
            )}
          </ScrollView>
        </>
      ) : null}

      <TextInput
        value={props.orderNotes}
        onChangeText={props.onOrderNotes}
        placeholder="Observação do pedido (opcional)"
        placeholderTextColor="#78716c"
        maxLength={200}
        className="mb-3 rounded-lg bg-stone-800 px-3 py-2.5 text-sm text-stone-100"
      />

      <Pressable
        disabled={!canSend}
        onPress={props.onSend}
        accessibilityRole="button"
        className={`h-14 flex-row items-center justify-center rounded-xl ${canSend ? 'bg-brand active:opacity-80' : 'bg-stone-700'}`}>
        {sending ? (
          <ActivityIndicator color="#0c0a09" />
        ) : (
          <Text className={`text-base font-bold ${canSend ? 'text-stone-950' : 'text-stone-400'}`}>
            {hint ?? `Enviar para a cozinha · ${totalItems} ${totalItems === 1 ? 'item' : 'itens'} · ${formatPrice(totalCents)}`}
          </Text>
        )}
      </Pressable>
    </View>
  );
}
