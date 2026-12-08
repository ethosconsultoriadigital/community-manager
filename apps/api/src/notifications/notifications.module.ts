import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushController } from './push.controller';
import { PushService } from './push.service';

/** Global: cualquier módulo puede inyectar NotificationsService sin importarlo. */
@Global()
@Module({
  // PushController va primero para que sus rutas fijas no choquen con /notifications/:id.
  controllers: [PushController, NotificationsController],
  providers: [PushService, NotificationsService],
  exports: [NotificationsService, PushService],
})
export class NotificationsModule {}
