import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { UpdateAvailabilityDto } from '../src/menu/dto.js';
import { CancelOrderDto, UpdateStatusDto } from '../src/orders/dto.js';

/** Valida como o ValidationPipe da API (transform + whitelist). */
async function errorsOf<T extends object>(cls: new () => T, body: object): Promise<string[]> {
  const errors = await validate(plainToInstance(cls, body), { whitelist: true });
  return errors.flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('validação da justificativa do cancelamento', () => {
  it('aceita uma justificativa normal e tira os espaços das pontas', async () => {
    expect(await errorsOf(CancelOrderDto, { reason: 'Cliente desistiu' })).toEqual([]);
    expect(plainToInstance(CancelOrderDto, { reason: '  Mesa foi embora  ' }).reason).toBe('Mesa foi embora');
  });
  it('exige a justificativa', async () => {
    expect(await errorsOf(CancelOrderDto, {})).not.toEqual([]);
    expect(await errorsOf(CancelOrderDto, { reason: 123 })).toContain('A justificativa deve ser um texto');
  });
  it('recusa justificativa curta demais, mesmo com espaços em volta', async () => {
    expect((await errorsOf(CancelOrderDto, { reason: '   ok   ' }))[0]).toMatch(/mínimo de 5/);
  });
  it('recusa justificativa com mais de 200 caracteres', async () => {
    expect(await errorsOf(CancelOrderDto, { reason: 'a'.repeat(200) })).toEqual([]);
    expect((await errorsOf(CancelOrderDto, { reason: 'a'.repeat(201) }))[0]).toMatch(/no máximo 200/);
  });
});

describe('validação da mudança de status', () => {
  it('não deixa cancelar pela rota de avançar (o cancelamento exige justificativa)', async () => {
    expect(await errorsOf(UpdateStatusDto, { status: 'cancelado' })).not.toEqual([]);
    expect(await errorsOf(UpdateStatusDto, { status: 'preparando' })).toEqual([]);
  });
});

describe('validação da disponibilidade do cardápio', () => {
  it('aceita true e false', async () => {
    expect(await errorsOf(UpdateAvailabilityDto, { available: false })).toEqual([]);
    expect(await errorsOf(UpdateAvailabilityDto, { available: true })).toEqual([]);
  });
  it('recusa valor ausente ou que não seja booleano (ex.: o texto "false")', async () => {
    expect(await errorsOf(UpdateAvailabilityDto, {})).toContain('available deve ser true ou false');
    expect(await errorsOf(UpdateAvailabilityDto, { available: 'false' })).toContain('available deve ser true ou false');
    expect(await errorsOf(UpdateAvailabilityDto, { available: 0 })).toContain('available deve ser true ou false');
  });
});
