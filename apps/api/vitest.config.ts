import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Os testes de integração usam o mesmo banco (e o limpam antes de cada teste): um arquivo por vez.
    fileParallelism: false,
  },
});
