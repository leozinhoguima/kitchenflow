import {
  REALTIME_EVENTS,
  STATION_LABELS,
  STATIONS,
  TABLE_COUNT,
  TABLE_STATUS_LABELS,
  TABLE_STATUSES,
  tableStatusOf,
  type AccountDto,
  type MenuItemDto,
  type OrderDto,
  type PayAccountBody,
  type TableStatus,
} from '@kitchenflow/shared';
import { useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, SectionList, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountConsumption } from '@/components/account-consumption';
import { CloseAccountSheet } from '@/components/close-account-sheet';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ErrorBar } from '@/components/error-bar';
import { Screen } from '@/components/screen';
import { Skeleton } from '@/components/skeleton';
import { DESKTOP_LIST_MAX_WIDTH, useLayout } from '@/hooks/use-layout';
import { useLiveData } from '@/hooks/use-live-data';
import { useNow } from '@/hooks/use-now';
import { api } from '@/lib/api';
import { formatPrice, formatSince } from '@/lib/format';

const TABLES = Array.from({ length: TABLE_COUNT }, (_, i) => i + 1);
/** Sem tempo real, consulta o cardápio com frequência: outro aparelho pode marcar um item como esgotado. */
const MENU_POLL_MS = 15_000;
const MENU_LIVE_POLL_MS = 60_000;
/** Mesas e contas mudam com pedidos novos, a cozinha e os pagamentos (também os da demonstração). */
const TABLE_EVENTS = [
  REALTIME_EVENTS.tablesChanged,
  REALTIME_EVENTS.orderCreated,
  REALTIME_EVENTS.orderUpdated,
  REALTIME_EVENTS.ordersChanged,
];
const TABLES_POLL_MS = 10_000;
const TABLES_LIVE_POLL_MS = 60_000;

interface CartLine {
  quantity: number;
  notes: string;
}

type Feedback = { kind: 'ok' | 'erro'; text: string } | null;

export function SalonScreen() {
  const { isWide, isDesktop } = useLayout();
  const now = useNow(30_000);
  const {
    data: menu,
    error,
    loading,
    refresh: refreshMenu,
  } = useLiveData(api.menu, { events: [REALTIME_EVENTS.menuUpdated], pollMs: MENU_POLL_MS, livePollMs: MENU_LIVE_POLL_MS });
  const [table, setTable] = useState<number | null>(null);
  const tables = useLiveData(api.tables, { events: TABLE_EVENTS, pollMs: TABLES_POLL_MS, livePollMs: TABLES_LIVE_POLL_MS });
  const tableAccount = useLiveData(() => (table ? api.tableAccount(table) : Promise.resolve(null)), {
    events: TABLE_EVENTS,
    pollMs: TABLES_POLL_MS,
    livePollMs: TABLES_LIVE_POLL_MS,
    key: String(table),
  });
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [orderNotes, setOrderNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  /** Itens ainda na cozinha quando o garçom pediu para fechar (pede confirmação). */
  const [kitchenWarning, setKitchenWarning] = useState<number | null>(null);
  const [closing, setClosing] = useState<AccountDto | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);
  const [showConsumption, setShowConsumption] = useState(false);

  const statuses = useMemo(() => new Map((tables.data?.tables ?? []).map((t) => [t.number, t.status])), [tables.data]);
  const account = table !== null ? (tableAccount.data?.account ?? null) : null;
  const tableStatus: TableStatus = account ? tableStatusOf(account) : table !== null ? (statuses.get(table) ?? 'livre') : 'livre';
  const itemsInKitchen = (account?.orders ?? [])
    .filter((o) => o.status === 'novo' || o.status === 'preparando' || o.status === 'pronto')
    .reduce((n, o) => n + o.items.reduce((s, i) => s + i.quantity, 0), 0);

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

  const refreshTables = () => {
    void tables.refresh();
    void tableAccount.refresh();
  };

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

  /** Fechando a conta ou paga aguardando a entrega: a mesa não aceita pedido novo. */
  const locked = tableStatus === 'fechando' || tableStatus === 'aguardando';
  const canSend = table !== null && !locked && lines.length > 0 && soldOutInCart.length === 0 && !sending;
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
      // A mesa continua selecionada: o pedido aparece na hora no consumo da mesa.
      refreshTables();
    } catch (e) {
      setFeedback({ kind: 'erro', text: e instanceof Error ? e.message : String(e) });
      void refreshMenu(); // ex.: item esgotou neste meio-tempo: a lista passa a mostrar
      refreshTables(); // ex.: outro aparelho pediu a conta desta mesa
    } finally {
      setSending(false);
    }
  };

  /** Fechar conta: avisa se ainda há itens na cozinha (sem bloquear). */
  const startClosing = () => {
    if (!account) return;
    if (account.status === 'aberta' && itemsInKitchen > 0) setKitchenWarning(itemsInKitchen);
    else void openPayment();
  };

  /** Coloca a mesa em "fechando" (não aceita pedidos novos) e abre o pagamento. */
  const openPayment = async () => {
    setKitchenWarning(null);
    if (!account) return;
    setAccountBusy(true);
    setFeedback(null);
    try {
      const current = account.status === 'aberta' ? await api.requestBill(account.id) : account;
      setShowConsumption(false);
      setClosing(current);
      refreshTables();
    } catch (e) {
      setFeedback({ kind: 'erro', text: e instanceof Error ? e.message : String(e) });
      refreshTables();
    } finally {
      setAccountBusy(false);
    }
  };

  const reopen = async () => {
    if (!account) return;
    setAccountBusy(true);
    setFeedback(null);
    try {
      await api.reopenAccount(account.id);
      setFeedback({ kind: 'ok', text: `Mesa ${account.tableNumber} reaberta: pode lançar pedidos de novo.` });
    } catch (e) {
      setFeedback({ kind: 'erro', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setAccountBusy(false);
      refreshTables();
    }
  };

  const pay = async (acc: AccountDto, body: PayAccountBody) => {
    const paid = await api.payAccount(acc.id, body);
    setClosing(null);
    const after = paid.status === 'aguardando' ? 'A mesa fica livre quando tudo for entregue.' : 'Mesa livre.';
    setFeedback({ kind: 'ok', text: `Conta da mesa ${paid.tableNumber} paga · ${formatPrice(paid.totalCents)}. ${after}` });
    refreshTables();
  };

  const accountActions = account ? (
    <AccountActions account={account} busy={accountBusy} onClose={startClosing} onReopen={reopen} onPay={openPayment} />
  ) : null;

  const summary = (
    <OrderSummary
      table={table}
      tableStatus={tableStatus}
      account={account}
      accountLoading={table !== null && tableAccount.loading}
      now={now}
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
      accountActions={accountActions}
      onShowConsumption={() => setShowConsumption(true)}
    />
  );

  return (
    <Screen title="Salão" subtitle="Lance o pedido e feche a conta da mesa">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ErrorBar message={error ?? tables.error} />
        <View className={`flex-1 ${isWide ? 'flex-row' : ''}`}>
          <View className="flex-1">
            <View style={isDesktop ? { width: '100%', maxWidth: DESKTOP_LIST_MAX_WIDTH, alignSelf: 'center' } : undefined}>
              <TablePicker value={table} statuses={statuses} onChange={(t) => (setTable(t), setFeedback(null))} wrap={isDesktop} />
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

      <ConsumptionSheet
        visible={showConsumption && account !== null}
        account={account}
        now={now}
        actions={accountActions}
        onClose={() => setShowConsumption(false)}
      />
      <ConfirmDialog
        visible={kitchenWarning !== null}
        title={`${kitchenWarning} ${kitchenWarning === 1 ? 'item ainda em preparo' : 'itens ainda em preparo'}`}
        message="A mesa será liberada quando tudo for entregue."
        confirmLabel="Continuar"
        onConfirm={() => void openPayment()}
        onCancel={() => setKitchenWarning(null)}
      />
      <CloseAccountSheet account={closing} now={now} onClose={() => setClosing(null)} onPay={pay} />
    </Screen>
  );
}

/**
 * Cores do mapa: livre (cinza), ocupada (laranja), fechando a conta (azul) e paga aguardando a entrega (violeta).
 * A selecionada fica preenchida.
 */
const TABLE_STYLE: Record<TableStatus, { idle: string; idleText: string; selected: string; dot: string }> = {
  livre: { idle: 'border-stone-700 bg-stone-900', idleText: 'text-stone-200', selected: 'border-brand bg-brand', dot: 'bg-stone-600' },
  ocupada: { idle: 'border-brand/70 bg-brand/15', idleText: 'text-amber-300', selected: 'border-brand bg-brand', dot: 'bg-brand' },
  fechando: { idle: 'border-sky-500 bg-sky-950', idleText: 'text-sky-300', selected: 'border-sky-400 bg-sky-500', dot: 'bg-sky-500' },
  aguardando: {
    idle: 'border-violet-500 bg-violet-950',
    idleText: 'text-violet-300',
    selected: 'border-violet-400 bg-violet-500',
    dot: 'bg-violet-500',
  },
};
/** Rótulos curtos da legenda do mapa. */
const LEGEND: Record<TableStatus, string> = { livre: 'Livre', ocupada: 'Ocupada', fechando: 'Fechando', aguardando: 'Paga · aguardando' };

/** No computador as mesas quebram em linhas: com mouse não dá para rolar uma fileira para o lado. */
function TablePicker({
  value,
  statuses,
  onChange,
  wrap,
}: {
  value: number | null;
  statuses: Map<number, TableStatus>;
  onChange: (t: number) => void;
  wrap?: boolean;
}) {
  const buttons = TABLES.map((t) => {
    const status = statuses.get(t) ?? 'livre';
    const style = TABLE_STYLE[status];
    const selected = value === t;
    return (
      <Pressable
        key={t}
        onPress={() => onChange(t)}
        accessibilityRole="button"
        accessibilityLabel={`Mesa ${t}, ${TABLE_STATUS_LABELS[status].toLowerCase()}`}
        accessibilityState={{ selected }}
        className={`mb-2 mr-2 h-11 w-11 items-center justify-center rounded-xl border active:opacity-70 ${selected ? style.selected : style.idle}`}>
        <Text className={`text-base font-bold ${selected ? 'text-stone-950' : style.idleText}`}>{t}</Text>
      </Pressable>
    );
  });
  return (
    <View>
      <View className="flex-row items-center px-4 pb-1">
        <Text className="mr-1 text-xs font-bold uppercase tracking-wider text-stone-400">Mesa</Text>
        <View className="flex-1 flex-row flex-wrap justify-end">
          {TABLE_STATUSES.map((s) => (
            <View key={s} className="ml-3 flex-row items-center">
              <View className={`mr-1 h-2 w-2 rounded-full ${TABLE_STYLE[s].dot}`} />
              <Text className="text-[11px] text-stone-400">{LEGEND[s]}</Text>
            </View>
          ))}
        </View>
      </View>
      {wrap ? (
        <View className="flex-row flex-wrap px-4">{buttons}</View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="shrink-0 grow-0" contentContainerClassName="px-4">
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

const STATUS_PILL: Record<TableStatus, string> = {
  livre: 'bg-stone-800 text-stone-300',
  ocupada: 'bg-brand/20 text-amber-300',
  fechando: 'bg-sky-950 text-sky-300',
  aguardando: 'bg-violet-950 text-violet-300',
};

/**
 * Botões da conta: Fechar conta (mesa ocupada), Reabrir / Ir para pagamento (mesa fechando) ou,
 * depois de paga com pedidos na cozinha, só o aviso de que a mesa fica livre sozinha.
 */
function AccountActions({
  account,
  busy,
  onClose,
  onReopen,
  onPay,
}: {
  account: AccountDto;
  busy: boolean;
  onClose: () => void;
  onReopen: () => void;
  onPay: () => void;
}) {
  if (account.status === 'aguardando') {
    return (
      <View className="rounded-xl border border-violet-500/60 bg-violet-950 px-3 py-2.5">
        <Text className="text-sm font-semibold text-violet-200">
          Conta paga · {formatPrice(account.totalCents)}. A mesa fica livre quando tudo for entregue.
        </Text>
      </View>
    );
  }
  if (account.status === 'fechando') {
    return (
      <View className="flex-row">
        <Pressable
          onPress={onReopen}
          disabled={busy}
          accessibilityRole="button"
          className="mr-2 h-12 flex-1 items-center justify-center rounded-xl border border-stone-600 active:opacity-70">
          <Text className="text-sm font-bold text-stone-200">Reabrir mesa</Text>
        </Pressable>
        <Pressable
          onPress={onPay}
          disabled={busy}
          accessibilityRole="button"
          className="h-12 flex-1 items-center justify-center rounded-xl bg-sky-500 active:opacity-80">
          {busy ? <ActivityIndicator color="#0c0a09" /> : <Text className="text-sm font-bold text-stone-950">Ir para pagamento</Text>}
        </Pressable>
      </View>
    );
  }
  if (account.orders.length === 0) return null;
  return (
    <Pressable
      onPress={onClose}
      disabled={busy}
      accessibilityRole="button"
      className="h-12 flex-row items-center justify-center rounded-xl border border-brand active:opacity-70">
      {busy ? (
        <ActivityIndicator color="#f59e0b" />
      ) : (
        <Text className="text-base font-bold text-brand">Fechar conta · {formatPrice(account.subtotalCents)}</Text>
      )}
    </Pressable>
  );
}

function OrderSummary(props: {
  table: number | null;
  tableStatus: TableStatus;
  account: AccountDto | null;
  accountLoading: boolean;
  now: Date;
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
  feedback: Feedback;
  compact: boolean;
  accountActions: React.ReactNode;
  onShowConsumption: () => void;
}) {
  const { table, tableStatus, account, now, lines, byId, totalItems, totalCents, soldOutInCart, canSend, sending, feedback, compact } = props;
  const hint =
    table === null
      ? 'Escolha a mesa'
      : tableStatus === 'fechando'
        ? 'Mesa fechando a conta'
        : tableStatus === 'aguardando'
          ? 'Mesa aguardando a entrega'
        : lines.length === 0
          ? 'Adicione itens do cardápio'
          : soldOutInCart.length
            ? 'Tire os itens esgotados'
            : null;

  const statusLine = table !== null && (
    <View className="flex-row items-center">
      <View className={`rounded-md px-1.5 py-0.5 ${STATUS_PILL[tableStatus].split(' ')[0]}`}>
        <Text className={`text-[11px] font-bold uppercase ${STATUS_PILL[tableStatus].split(' ')[1]}`}>{TABLE_STATUS_LABELS[tableStatus]}</Text>
      </View>
      {account ? <Text className="ml-2 text-xs text-stone-400">Aberta há {formatSince(account.openedAt, now)}</Text> : null}
    </View>
  );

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
          <View className="mb-2">
            <Text className="text-lg font-bold text-stone-50">{table ? `Mesa ${table}` : 'Pedido'}</Text>
            {statusLine}
          </View>
          <ScrollView className="mb-3 flex-1">
            {table !== null && (account || props.accountLoading) ? (
              <View className="mb-4">
                <SectionTitle>Consumo da mesa</SectionTitle>
                {account ? <AccountConsumption account={account} compact /> : <Skeleton className="h-24 w-full" />}
              </View>
            ) : null}
            <SectionTitle>Novo pedido</SectionTitle>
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
      ) : account ? (
        <Pressable
          onPress={props.onShowConsumption}
          accessibilityRole="button"
          accessibilityLabel={`Consumo da mesa ${account.tableNumber}: ${formatPrice(account.subtotalCents)}`}
          className="mb-3 flex-row items-center rounded-xl border border-stone-700 bg-stone-950/60 px-3 py-2.5 active:opacity-70">
          <View className="flex-1">
            <Text className="text-sm font-semibold text-stone-100">
              Consumo da mesa {account.tableNumber} · {formatPrice(account.subtotalCents)}
            </Text>
            {statusLine}
          </View>
          <Text className="text-lg text-stone-400">›</Text>
        </Pressable>
      ) : null}

      {(tableStatus === 'fechando' || tableStatus === 'aguardando') && compact ? <View className="mb-3">{props.accountActions}</View> : null}

      <TextInput
        value={props.orderNotes}
        onChangeText={props.onOrderNotes}
        placeholder="Observação do pedido (opcional)"
        placeholderTextColor="#78716c"
        maxLength={200}
        editable={tableStatus !== 'fechando' && tableStatus !== 'aguardando'}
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

      {!compact && props.accountActions ? <View className="mt-2">{props.accountActions}</View> : null}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-400">{children}</Text>;
}

/** No celular, o consumo da mesa e o Fechar conta abrem numa folha (não há espaço para o painel lateral). */
function ConsumptionSheet({
  visible,
  account,
  now,
  actions,
  onClose,
}: {
  visible: boolean;
  account: AccountDto | null;
  now: Date;
  actions: React.ReactNode;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/60" onPress={onClose} accessibilityLabel="Fechar consumo da mesa">
        <Pressable
          onPress={() => {}}
          className="max-h-[85%] w-full max-w-xl self-center rounded-t-3xl border border-stone-800 bg-stone-900 px-5 pt-4"
          style={{ paddingBottom: insets.bottom + 12 }}>
          <View className="mb-3 h-1 w-10 self-center rounded-full bg-stone-700" />
          {account ? (
            <>
              <Text className="text-lg font-bold text-stone-50">Consumo da mesa {account.tableNumber}</Text>
              <Text className="mb-3 text-sm text-stone-400">
                {TABLE_STATUS_LABELS[tableStatusOf(account)]} · aberta há {formatSince(account.openedAt, now)}
              </Text>
              <ScrollView className="mb-3">
                <AccountConsumption account={account} />
              </ScrollView>
              {actions}
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
