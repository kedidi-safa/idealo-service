import { Module } from '@nestjs/common';
import { OffersController } from './offers.controller';
import { ProductsModule } from '../products/products.module';
import { OffersService } from './offers.service';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [ProductsModule, EventsModule],
  controllers: [OffersController],
  providers: [OffersService],
})
export class OffersModule {}
