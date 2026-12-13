import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DemoService } from '../src/demo/demo.service.js';
import { DEMO_TICK_MS, RealtimeGateway } from '../src/realtime/realtime.gateway.js';
import type { RealtimeService } from '../src/realtime/realtime.service.js';

describe('demo andando sozinha enquanto há aparelhos conectados', () => {
  let connected = 0;
  const realtime = { get connectedClients() { return connected; } } as unknown as RealtimeService;
  const tick = vi.fn(() => Promise.resolve());
  const gateway = new RealtimeGateway(realtime, { tick } as unknown as DemoService);

  beforeEach(() => {
    vi.useFakeTimers();
    tick.mockClear();
    connected = 0;
  });
  afterEach(() => {
    gateway.onModuleDestroy();
    vi.useRealTimers();
  });

  it('sem ninguém conectado, não roda', () => {
    vi.advanceTimersByTime(DEMO_TICK_MS * 3);
    expect(tick).not.toHaveBeenCalled();
  });

  it('roda a cada intervalo e para quando o último aparelho sai', () => {
    connected = 2;
    gateway.handleConnection();
    gateway.handleConnection(); // segunda conexão não cria um segundo relógio
    vi.advanceTimersByTime(DEMO_TICK_MS * 3);
    expect(tick).toHaveBeenCalledTimes(3);

    connected = 1;
    gateway.handleDisconnect();
    vi.advanceTimersByTime(DEMO_TICK_MS);
    expect(tick).toHaveBeenCalledTimes(4);

    connected = 0;
    gateway.handleDisconnect();
    vi.advanceTimersByTime(DEMO_TICK_MS * 3);
    expect(tick).toHaveBeenCalledTimes(4);
  });

  it('uma falha da demo não derruba o relógio', async () => {
    tick.mockImplementationOnce(() => Promise.reject(new Error('banco fora')));
    connected = 1;
    gateway.handleConnection();
    await vi.advanceTimersByTimeAsync(DEMO_TICK_MS * 2);
    expect(tick).toHaveBeenCalledTimes(2);
  });
});
