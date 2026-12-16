import {
  computeBill,
  DISCOUNT_REASON_MAX,
  DISCOUNT_REASON_MIN,
  MAX_SPLIT_PEOPLE,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  paymentProgress,
  SERVICE_FEE_PERCENT,
  splitEvenly,
  type AccountDto,
  type DiscountType,
  type PayAccountBody,
  type PaymentMethod,
} from '@kitchenflow/shared';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { centsToInput, formatPrice, formatSince, parseMoney } from '@/lib/format';

/** Motivos comuns de desconto: um toque preenche o campo. */
const QUICK_REASONS = ['Cortesia da casa', 'Demora no atendimento', 'Cliente frequente'];

interface Payment {
  key: number;
  method: PaymentMethod;
  /** Quanto abate da conta. */
  amountCents: number;
  /** Só dinheiro: valor entregue pelo cliente. */
  receivedCents: number | null;
}

interface Props {
  /** Conta a fechar; null fecha a janela. */
  account: AccountDto | null;
  now: Date;
  onClose: () => void;
  /** Envia o pagamento. Se der erro, a janela continua aberta com a mensagem. */
  onPay: (account: AccountDto, body: PayAccountBody) => Promise<void>;
}

/**
 * Fechamento da conta: resumo, serviço de 10%, desconto com motivo, divisão por pessoa
 * e pagamento misto (vários lançamentos até completar o total, com troco no dinheiro).
 * Os cálculos são os mesmos que a API usa para conferir.
 */
export function CloseAccountSheet({ account, now, onClose, onPay }: Props) {
  return (
    <Modal visible={account !== null} transparent animationType="slide" onRequestClose={onClose}>
      {/* `key`: outra conta começa com o formulário limpo. */}
      {account ? <SheetBody key={account.id} account={account} now={now} onClose={onClose} onPay={onPay} /> : null}
    </Modal>
  );
}

function SheetBody({ account, now, onClose, onPay }: Props & { account: AccountDto }) {
  const insets = useSafeAreaInsets();
  const [serviceFee, setServiceFee] = useState(true);
  const [discountOn, setDiscountOn] = useState(false);
  const [discountType, setDiscountType] = useState<DiscountType>('valor');
  const [discountText, setDiscountText] = useState('');
  const [reason, setReason] = useState('');
  const [people, setPeople] = useState(1);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [amountText, setAmountText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subtotal = account.subtotalCents;
  const discountValue =
    discountType === 'valor' ? parseMoney(discountText) : discountText.trim() ? Number(discountText.replace(',', '.')) : null;
  const trimmedReason = reason.trim();
  const discountProblem = !discountOn
    ? null
    : !discountValue || discountValue <= 0
      ? 'Informe o valor do desconto'
      : discountType === 'percentual' && (!Number.isInteger(discountValue) || discountValue > 100)
        ? 'Use uma porcentagem inteira de 1 a 100'
        : discountType === 'valor' && discountValue > subtotal
          ? 'O desconto não pode passar do consumo'
          : trimmedReason.length < DISCOUNT_REASON_MIN
            ? `Explique o motivo do desconto (mínimo de ${DISCOUNT_REASON_MIN} caracteres)`
            : null;
  const discount = discountOn && !discountProblem ? { type: discountType, value: discountValue!, reason: trimmedReason } : null;
  const bill = computeBill({ subtotalCents: subtotal, serviceFee, discount });
  const perPerson = splitEvenly(bill.totalCents, people);
  const { paidCents, remainingCents } = paymentProgress(bill.totalCents, payments);
  const overpaid = paidCents - bill.totalCents;
  const canConfirm = !discountProblem && remainingCents === 0 && overpaid <= 0 && !sending;

  const typed = parseMoney(amountText);
  const cashChange = method === 'dinheiro' && typed !== null ? Math.max(0, typed - remainingCents) : 0;

  const addPayment = () => {
    setInputError(null);
    if (typed === null || typed <= 0) return setInputError('Digite um valor');
    if (remainingCents === 0) return setInputError('A conta já está paga: confirme o pagamento');
    if (method !== 'dinheiro' && typed > remainingCents) {
      return setInputError(`Mais que o que falta (${formatPrice(remainingCents)})`);
    }
    // No dinheiro, o que passar do que falta vira troco.
    const amountCents = Math.min(typed, remainingCents);
    setPayments((p) => [...p, { key: Date.now(), method, amountCents, receivedCents: method === 'dinheiro' ? typed : null }]);
    setAmountText('');
  };

  const confirm = async () => {
    if (!canConfirm) return;
    setSending(true);
    setError(null);
    try {
      await onPay(account, {
        serviceFee,
        discount,
        payments: payments.map((p) => ({
          method: p.method,
          amountCents: p.amountCents,
          ...(p.receivedCents !== null ? { receivedCents: p.receivedCents } : {}),
        })),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
      <Pressable className="flex-1 justify-end bg-black/60" onPress={sending ? undefined : onClose} accessibilityLabel="Fechar sem pagar">
        <Pressable
          onPress={() => {}}
          className="max-h-[92%] w-full max-w-xl self-center rounded-t-3xl border border-stone-800 bg-stone-900"
          style={{ paddingBottom: insets.bottom + 12 }}>
          <View className="px-5 pt-4">
            <View className="mb-3 h-1 w-10 self-center rounded-full bg-stone-700" />
            <Text className="text-lg font-bold text-stone-50">Fechar conta · Mesa {account.tableNumber}</Text>
            <Text className="text-sm text-stone-400">
              Aberta há {formatSince(account.openedAt, now)} · {plural(account.orders.filter((o) => o.status !== 'cancelado').length, 'pedido', 'pedidos')}
            </Text>
          </View>

          <ScrollView className="px-5" contentContainerClassName="pb-3 pt-3" keyboardShouldPersistTaps="handled">
            {/* Resumo */}
            <Section>
              <Row label="Consumo" value={formatPrice(bill.subtotalCents)} />
              {bill.discountCents ? <Row label="Desconto" value={`− ${formatPrice(bill.discountCents)}`} tone="text-red-300" /> : null}
              <View className="flex-row items-center justify-between py-1">
                <Text className="text-sm text-stone-300">Serviço ({SERVICE_FEE_PERCENT}%)</Text>
                <View className="flex-row items-center">
                  <Text className="mr-2 text-sm tabular-nums text-stone-200">{formatPrice(bill.serviceCents)}</Text>
                  <Switch
                    value={serviceFee}
                    onValueChange={setServiceFee}
                    trackColor={{ false: '#44403c', true: '#16a34a' }}
                    thumbColor="#fafaf9"
                    {...{ activeThumbColor: '#fafaf9' }}
                    accessibilityLabel={`Cobrar serviço de ${SERVICE_FEE_PERCENT}%`}
                  />
                </View>
              </View>
              <View className="mt-1 flex-row items-baseline justify-between border-t border-stone-800 pt-2">
                <Text className="text-base font-bold text-stone-50">Total</Text>
                <Text className="text-2xl font-bold tabular-nums text-brand">{formatPrice(bill.totalCents)}</Text>
              </View>
            </Section>

            {/* Desconto / cortesia */}
            <Section>
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-stone-200">Desconto ou cortesia</Text>
                <Switch
                  value={discountOn}
                  onValueChange={setDiscountOn}
                  trackColor={{ false: '#44403c', true: '#16a34a' }}
                  thumbColor="#fafaf9"
                  {...{ activeThumbColor: '#fafaf9' }}
                  accessibilityLabel="Dar desconto"
                />
              </View>
              {discountOn ? (
                <View className="mt-2">
                  <View className="flex-row items-center">
                    <Segmented
                      options={[
                        { value: 'valor', label: 'R$' },
                        { value: 'percentual', label: '%' },
                      ]}
                      value={discountType}
                      onChange={(v) => (setDiscountType(v), setDiscountText(''))}
                    />
                    <TextInput
                      value={discountText}
                      onChangeText={setDiscountText}
                      placeholder={discountType === 'valor' ? '0,00' : '10'}
                      placeholderTextColor="#78716c"
                      keyboardType="decimal-pad"
                      accessibilityLabel={discountType === 'valor' ? 'Desconto em reais' : 'Desconto em porcentagem'}
                      className="ml-2 h-11 flex-1 rounded-lg bg-stone-800 px-3 text-base text-stone-100"
                    />
                  </View>
                  <View className="mt-2 flex-row flex-wrap">
                    {QUICK_REASONS.map((r) => (
                      <Pressable
                        key={r}
                        onPress={() => setReason(r)}
                        accessibilityRole="button"
                        className={`mb-2 mr-2 rounded-full border px-3 py-1 active:opacity-70 ${
                          trimmedReason === r ? 'border-brand bg-brand/20' : 'border-stone-700 bg-stone-800'
                        }`}>
                        <Text className="text-xs text-stone-200">{r}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={reason}
                    onChangeText={setReason}
                    placeholder="Motivo do desconto (obrigatório)"
                    placeholderTextColor="#78716c"
                    maxLength={DISCOUNT_REASON_MAX}
                    accessibilityLabel="Motivo do desconto"
                    className="h-11 rounded-lg bg-stone-800 px-3 text-sm text-stone-100"
                  />
                  {discountProblem ? <Text className="mt-1 text-xs text-amber-300">{discountProblem}</Text> : null}
                </View>
              ) : null}
            </Section>

            {/* Dividir */}
            <Section>
              <View className="flex-row items-center justify-between">
                <View>
                  <Text className="text-sm font-semibold text-stone-200">Dividir a conta</Text>
                  <Text className="text-xs text-stone-400">
                    {people === 1
                      ? 'Uma pessoa paga tudo'
                      : `${formatPrice(perPerson[perPerson.length - 1])} por pessoa${perPerson[0] !== perPerson[perPerson.length - 1] ? ` (${perPerson.filter((v) => v === perPerson[0]).length} pagam ${formatPrice(perPerson[0])})` : ''}`}
                  </Text>
                </View>
                <View className="flex-row items-center">
                  <RoundButton label="−" onPress={() => setPeople((n) => Math.max(1, n - 1))} a11y="Menos uma pessoa" />
                  <Text className="w-10 text-center text-lg font-bold text-stone-50">{people}</Text>
                  <RoundButton label="+" onPress={() => setPeople((n) => Math.min(MAX_SPLIT_PEOPLE, n + 1))} a11y="Mais uma pessoa" />
                </View>
              </View>
            </Section>

            {/* Pagamentos */}
            <Section>
              <View className="mb-2 flex-row items-baseline justify-between">
                <Text className="text-sm font-semibold text-stone-200">Pagamentos</Text>
                <Text className={`text-sm font-bold ${remainingCents ? 'text-amber-300' : 'text-green-300'}`}>
                  {remainingCents ? `Falta ${formatPrice(remainingCents)}` : overpaid > 0 ? '' : '✓ Pago'}
                </Text>
              </View>

              {payments.map((p) => (
                <View key={p.key} className="mb-1.5 flex-row items-center rounded-lg bg-stone-800 px-3 py-2">
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-stone-100">
                      {PAYMENT_METHOD_LABELS[p.method]} · {formatPrice(p.amountCents)}
                    </Text>
                    {p.receivedCents !== null ? (
                      <Text className="text-xs text-stone-400">
                        Recebido {formatPrice(p.receivedCents)} · troco {formatPrice(p.receivedCents - p.amountCents)}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() => setPayments((list) => list.filter((x) => x.key !== p.key))}
                    accessibilityRole="button"
                    accessibilityLabel={`Remover pagamento em ${PAYMENT_METHOD_LABELS[p.method]}`}
                    hitSlop={8}
                    className="h-8 w-8 items-center justify-center rounded-full bg-stone-700 active:opacity-70">
                    <Text className="text-base font-bold text-stone-200">✕</Text>
                  </Pressable>
                </View>
              ))}
              {overpaid > 0 ? (
                <Text className="mb-2 text-xs text-red-300">
                  Os pagamentos passam do total em {formatPrice(overpaid)}: remova um e lance de novo.
                </Text>
              ) : null}

              {remainingCents > 0 ? (
                <View className="mt-1">
                  <View className="mb-2 flex-row flex-wrap">
                    {PAYMENT_METHODS.map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => (setMethod(m), setInputError(null))}
                        accessibilityRole="button"
                        accessibilityState={{ selected: method === m }}
                        className={`mb-1.5 mr-1.5 rounded-full border px-3.5 py-1.5 active:opacity-70 ${
                          method === m ? 'border-brand bg-brand' : 'border-stone-700 bg-stone-800'
                        }`}>
                        <Text className={`text-sm font-semibold ${method === m ? 'text-stone-950' : 'text-stone-200'}`}>{PAYMENT_METHOD_LABELS[m]}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View className="flex-row items-center">
                    <TextInput
                      value={amountText}
                      onChangeText={(t) => (setAmountText(t), setInputError(null))}
                      onSubmitEditing={addPayment}
                      placeholder={method === 'dinheiro' ? 'Valor recebido' : 'Valor'}
                      placeholderTextColor="#78716c"
                      keyboardType="decimal-pad"
                      accessibilityLabel={method === 'dinheiro' ? 'Valor recebido em dinheiro' : `Valor no ${PAYMENT_METHOD_LABELS[method]}`}
                      className="h-11 flex-1 rounded-lg bg-stone-800 px-3 text-base text-stone-100"
                    />
                    <Pressable
                      onPress={addPayment}
                      accessibilityRole="button"
                      className="ml-2 h-11 items-center justify-center rounded-lg bg-stone-200 px-4 active:opacity-70">
                      <Text className="text-sm font-bold text-stone-950">Lançar</Text>
                    </Pressable>
                  </View>
                  <View className="mt-2 flex-row flex-wrap">
                    <Chip label={`Restante ${formatPrice(remainingCents)}`} onPress={() => setAmountText(centsToInput(remainingCents))} />
                    {people > 1 ? (
                      <Chip
                        label={`1 parte ${formatPrice(Math.min(perPerson[0], remainingCents))}`}
                        onPress={() => setAmountText(centsToInput(Math.min(perPerson[0], remainingCents)))}
                      />
                    ) : null}
                  </View>
                  {method === 'dinheiro' && cashChange > 0 ? (
                    <Text className="mt-1 text-sm font-semibold text-green-300">Troco: {formatPrice(cashChange)}</Text>
                  ) : null}
                  {inputError ? <Text className="mt-1 text-xs text-red-300">{inputError}</Text> : null}
                </View>
              ) : null}
            </Section>

            {error ? <Text className="mb-2 text-sm text-red-300">{error}</Text> : null}
          </ScrollView>

          <View className="flex-row px-5 pt-2">
            <Pressable
              onPress={onClose}
              disabled={sending}
              accessibilityRole="button"
              className="mr-2 h-14 items-center justify-center rounded-xl bg-stone-800 px-5 active:opacity-70">
              <Text className="text-base font-semibold text-stone-200">Voltar</Text>
            </Pressable>
            <Pressable
              onPress={confirm}
              disabled={!canConfirm}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canConfirm }}
              className={`h-14 flex-1 items-center justify-center rounded-xl ${canConfirm ? 'bg-ok active:opacity-80' : 'bg-stone-700'}`}>
              {sending ? (
                <ActivityIndicator color="#0c0a09" />
              ) : (
                <Text className={`text-base font-bold ${canConfirm ? 'text-stone-950' : 'text-stone-400'}`}>
                  {remainingCents ? `Falta ${formatPrice(remainingCents)}` : `Confirmar pagamento · ${formatPrice(bill.totalCents)}`}
                </Text>
              )}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

function Section({ children }: { children: ReactNode }) {
  return <View className="mb-3 rounded-2xl border border-stone-800 bg-stone-950/50 p-3">{children}</View>;
}

function Row({ label, value, tone = 'text-stone-200' }: { label: string; value: string; tone?: string }) {
  return (
    <View className="flex-row items-center justify-between py-1">
      <Text className="text-sm text-stone-300">{label}</Text>
      <Text className={`text-sm tabular-nums ${tone}`}>{value}</Text>
    </View>
  );
}

function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View className="flex-row rounded-lg bg-stone-800 p-0.5">
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === o.value }}
          className={`h-10 w-11 items-center justify-center rounded-md ${value === o.value ? 'bg-brand' : ''}`}>
          <Text className={`text-sm font-bold ${value === o.value ? 'text-stone-950' : 'text-stone-300'}`}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function RoundButton({ label, onPress, a11y }: { label: string; onPress: () => void; a11y: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={6}
      className="h-9 w-9 items-center justify-center rounded-full bg-stone-700 active:opacity-70">
      <Text className="text-lg font-bold text-stone-100">{label}</Text>
    </Pressable>
  );
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="mb-1 mr-2 rounded-full border border-stone-700 bg-stone-800 px-3 py-1 active:opacity-70">
      <Text className="text-xs text-stone-200">{label}</Text>
    </Pressable>
  );
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}
