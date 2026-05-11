import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CreateOfferDto } from './dto/create-offfer.dto';
import { OffersService } from './offers.service';

@Controller('offers')
export class OffersController {
  constructor(private readonly offersService: OffersService) {}
  @Post()
  @HttpCode(HttpStatus.CREATED)
  createOffers(@Body() createOfferDto: CreateOfferDto) {
    return this.offersService.createOffer(createOfferDto);
  }
}
