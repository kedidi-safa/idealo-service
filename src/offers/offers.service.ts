import { Injectable, Logger } from '@nestjs/common';
import { filterValidImageUrls } from '../utils/image-validator';
import { CreateOfferDto } from './dto/create-offfer.dto';
import { ProductsService } from '../products/products.service';
import { EventsService } from '../events/events.service';

export interface OfferResult {
  accepted: boolean;
  offer_id: string;
  message: string;
}

@Injectable()
export class OffersService {
  constructor(
    private readonly productsService: ProductsService,
    private readonly eventsService: EventsService,
  ) {}

  // In-memory idempotency store: offer_id -> hash of the offer content
  private readonly processedOffers = new Map<string, string>();

  private readonly logger = new Logger(OffersService.name);

  async createOffer(createOfferDto: CreateOfferDto): Promise<OfferResult> {
    const offerHash = this.hashOffer(createOfferDto);
    const existingHash = this.processedOffers.get(createOfferDto.offer_id);

    if (existingHash === offerHash) {
      return {
        accepted: true,
        offer_id: createOfferDto.offer_id,
        message: 'offer already processed',
      };
    }

    this.processedOffers.set(createOfferDto.offer_id, offerHash);

    const validImages = filterValidImageUrls(createOfferDto.images || []);

    if (validImages.length === 0) {
      this.logger.warn(
        `Offer ${createOfferDto.offer_id} has no valid image URLs — accepted but no event emitted`,
      );
      return {
        accepted: true,
        offer_id: createOfferDto.offer_id,
        message: 'no valid image URLs found',
      };
    }

    const result = this.productsService.processImages(
      createOfferDto.product_id,
      validImages,
      createOfferDto.merchant_score,
    );

    if (result.changed && result.images.length > 0) {
      await this.eventsService.emitGalleryUpdate(
        createOfferDto.product_id,
        result.images,
        result.reason ?? '',
      );
    }
    return {
      accepted: true,
      offer_id: createOfferDto.offer_id,
      message: 'new offer added successfully',
    };
  }

  private hashOffer(dto: CreateOfferDto): string {
    const normalized = {
      offer_id: dto.offer_id,
      product_id: dto.product_id,
      merchant_id: dto.merchant_id,
      merchant_score: dto.merchant_score,
      images: [...(dto.images || [])].sort(),
    };
    return JSON.stringify(normalized);
  }
}
