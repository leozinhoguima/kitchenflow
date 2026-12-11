/** Carrega o arquivo .env (se existir) sem dependências extras. No Docker e na Vercel as variáveis já vêm do ambiente. */
try {
  process.loadEnvFile();
} catch {
  // sem .env: segue com as variáveis do ambiente
}
