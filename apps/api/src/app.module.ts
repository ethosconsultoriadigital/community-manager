import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { join } from 'node:path';
import { AccessModule } from './access/access.module';
import { AdminModule } from './admin/admin.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AgenciesModule } from './agencies/agencies.module';
import { AuthModule } from './auth/auth.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ClientsModule } from './clients/clients.module';
import { DbModule } from './db/db.module';
import { GenerationsModule } from './generations/generations.module';
import { ContentSourcesModule } from './content-sources/content-sources.module';
import { JobsModule } from './jobs/jobs.module';
import { OauthModule } from './oauth/oauth.module';
import { MediaModule } from './media/media.module';
import { NotificationsModule } from './notifications/notifications.module';
import { LibraryModule } from './library/library.module';
import { PlatformsModule } from './platforms/platforms.module';
import { PostsModule } from './posts/posts.module';
import { SocialAccountsModule } from './social-accounts/social-accounts.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: join(__dirname, '..', '..', '..', '.env'),
    }),
    DbModule,
    NotificationsModule,
    AccessModule,
    AuthModule,
    AdminModule,
    AgenciesModule,
    ClientsModule,
    PlatformsModule,
    OauthModule,
    SocialAccountsModule,
    PostsModule,
    GenerationsModule,
    ContentSourcesModule,
    JobsModule,
    MediaModule,
    LibraryModule,
    AnalyticsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
