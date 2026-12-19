import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { MediaUrlInterceptor } from './common/media-url.interceptor';

/** Origines autorisées (CORS), ex. "https://mon-site.vercel.app,https://www.mondomaine.com". */
function originesAutorisees(): string[] {
  return (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger('Bootstrap');

  // Derrière le proxy de l’hébergeur (Render…) : vraie IP client pour la limitation de débit.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      // Le PDF et les médias sont lus depuis le domaine du frontend.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.setGlobalPrefix('api');

  const origines = originesAutorisees();
  if (origines.length > 0) {
    app.enableCors({ origin: origines });
  } else {
    logger.warn(
      'CORS_ORIGINS non défini : API ouverte à toutes les origines. Définissez-le en production.',
    );
    app.enableCors();
  }

  app.useGlobalInterceptors(new MediaUrlInterceptor());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`Bibliothec API : http://localhost:${port}/api`);
  console.log(`  (réseau local : http://<IP-du-PC>:${port}/api)`);
}

bootstrap().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error('❌ Démarrage impossible:', message);
  if (err instanceof Error && err.stack) {
    console.error(err.stack.split('\n').slice(0, 8).join('\n'));
  }
  process.exit(1);
});
