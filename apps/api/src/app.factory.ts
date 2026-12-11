import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/**
 * Configura a aplicação Nest (prefixo, CORS, validação e Swagger).
 * Usado pelo main.ts, que é a mesma entrada no Docker e na Vercel Function.
 */
export function configureApp(app: INestApplication): INestApplication {

  app.setGlobalPrefix('api');
  // API pública da demo (sem login e sem cookies): por padrão aceita qualquer origem
  // (inclui a versão web do app).
  // Para restringir, defina CORS_ORIGIN com a lista de endereços separados por vírgula.
  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  app.enableCors({
    origin: !corsOrigin || corsOrigin === '*' ? true : corsOrigin.split(',').map((o) => o.trim()),
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const config = new DocumentBuilder()
    .setTitle('KitchenFlow API')
    .setDescription('API do painel de cozinha KitchenFlow. Ambiente de demonstração com dados fictícios.')
    .setVersion('0.1.0')
    .build();
  // Na Vercel a função não serve os arquivos estáticos do Swagger UI: eles vêm de uma CDN.
  const swaggerCdn = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.35.0';
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), {
    customSiteTitle: 'KitchenFlow API · Swagger',
    ...(process.env.VERCEL
      ? {
          customCssUrl: `${swaggerCdn}/swagger-ui.css`,
          customJs: [`${swaggerCdn}/swagger-ui-bundle.js`, `${swaggerCdn}/swagger-ui-standalone-preset.js`],
        }
      : {}),
  });

  return app;
}
