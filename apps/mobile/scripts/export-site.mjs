// Gera a versão web do app e copia para apps/web/public/app (moldura de celular no site).
import { execSync } from 'node:child_process';
import { rmSync, cpSync } from 'node:fs';

const out = '../web/public/app';
execSync('npx expo export --platform web --output-dir dist-web --clear', {
  stdio: 'inherit',
  env: { ...process.env, EXPO_WEB_BASE_URL: '/app' },
});
rmSync(out, { recursive: true, force: true });
cpSync('dist-web', out, { recursive: true });
rmSync('dist-web', { recursive: true, force: true });
console.log(`App web copiado para ${out}`);
