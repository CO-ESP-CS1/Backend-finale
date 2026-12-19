import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { LivresModule } from './livres/livres.module';
import { CategoriesModule } from './categories/categories.module';
import { AchatsModule } from './achats/achats.module';
import { PawapayModule } from './pawapay/pawapay.module';
import { LectureModule } from './lecture/lecture.module';
import { AdminModule } from './admin/admin.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AppBootstrapService } from './app-bootstrap.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    AuthModule,
    LivresModule,
    CategoriesModule,
    AchatsModule,
    PawapayModule,
    LectureModule,
    AdminModule,
    NotificationsModule,
  ],
  providers: [
    AppBootstrapService,
    // Limitation de débit globale par IP (surcharge possible par route avec @Throttle).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
