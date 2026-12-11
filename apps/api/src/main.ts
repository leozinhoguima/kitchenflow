import './load-env.js';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.factory.js';

// Na Vercel este arquivo é a entrada da Function (precisa importar @nestjs/core diretamente).
async function bootstrap() {
  const app = configureApp(await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] }));
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`KitchenFlow API ouvindo na porta ${port} (Swagger em /api/docs)`);
}

void bootstrap();
