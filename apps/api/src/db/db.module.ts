import { Global, Module, OnModuleDestroy } from '@nestjs/common';
import {
  AgenciesRepository,
  ApprovalsRepository,
  ClientsRepository,
  ContentSourcesRepository,
  createPrismaClient,
  disconnectPrisma,
  GenerationsRepository,
  MediaAssetsRepository,
  LibraryItemsRepository,
  PostInsightsRepository,
  PostsRepository,
  SocialAccountsRepository,
  SourceItemsRepository,
  UserClientAssignmentsRepository,
  UsersRepository,
  PasswordResetTokensRepository,
  NotificationsRepository,
  NotificationPreferencesRepository,
  PushSubscriptionsRepository,
} from '@cm/db';

export const PRISMA_CLIENT = Symbol('PRISMA_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: PRISMA_CLIENT,
      useFactory: () => createPrismaClient(),
    },
    {
      provide: AgenciesRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new AgenciesRepository(prisma),
    },
    {
      provide: ClientsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new ClientsRepository(prisma),
    },
    {
      provide: UsersRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new UsersRepository(prisma),
    },
    {
      provide: PasswordResetTokensRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new PasswordResetTokensRepository(prisma),
    },
    {
      provide: UserClientAssignmentsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new UserClientAssignmentsRepository(prisma),
    },
    {
      provide: SocialAccountsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new SocialAccountsRepository(prisma),
    },
    {
      provide: PostInsightsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new PostInsightsRepository(prisma),
    },
    {
      provide: PostsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new PostsRepository(prisma),
    },
    {
      provide: ApprovalsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new ApprovalsRepository(prisma),
    },
    {
      provide: GenerationsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new GenerationsRepository(prisma),
    },
    {
      provide: MediaAssetsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new MediaAssetsRepository(prisma),
    },
    {
      provide: LibraryItemsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new LibraryItemsRepository(prisma),
    },
    {
      provide: ContentSourcesRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new ContentSourcesRepository(prisma),
    },
    {
      provide: SourceItemsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new SourceItemsRepository(prisma),
    },
    {
      provide: NotificationsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new NotificationsRepository(prisma),
    },
    {
      provide: PushSubscriptionsRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new PushSubscriptionsRepository(prisma),
    },
    {
      provide: NotificationPreferencesRepository,
      inject: [PRISMA_CLIENT],
      useFactory: (prisma: ReturnType<typeof createPrismaClient>) =>
        new NotificationPreferencesRepository(prisma),
    },
  ],
  exports: [
    PRISMA_CLIENT,
    AgenciesRepository,
    ClientsRepository,
    UsersRepository,
    PasswordResetTokensRepository,
    UserClientAssignmentsRepository,
    SocialAccountsRepository,
    PostsRepository,
    ApprovalsRepository,
    GenerationsRepository,
    MediaAssetsRepository,
    LibraryItemsRepository,
    PostInsightsRepository,
    ContentSourcesRepository,
    SourceItemsRepository,
    NotificationsRepository,
    PushSubscriptionsRepository,
    NotificationPreferencesRepository,
  ],
})
export class DbModule implements OnModuleDestroy {
  async onModuleDestroy() {
    await disconnectPrisma();
  }
}
