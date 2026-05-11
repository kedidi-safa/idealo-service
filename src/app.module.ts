import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ProductsModule } from './products/products.module';
import { OffersService } from './offers/offers.service';
import { OffersModule } from './offers/offers.module';
import { EventsModule } from './events/events.module';

@Module({
  imports: [ProductsModule, OffersModule, EventsModule],
  controllers: [AppController],
  providers: [AppService, OffersService],
})
export class AppModule {}
