import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import { Logger } from '@nestjs/common';

export interface GalleryUpdateEvent {
  event_type: 'gallery:update';
  product_id: string;
  triggered_at: string;
  images: string[];
  reason: string;
}

@Injectable()
export class EventsService {
  private readonly eventLogFile = process.env.EVENT_LOG_FILE || 'events.log';
  private readonly logger = new Logger(EventsService.name);
  private readonly webhookUrl = process.env.GALLERY_UPDATE_WEBHOOK_URL;

  private appendToFile(event: GalleryUpdateEvent) {
    try {
      fs.appendFileSync(
        this.eventLogFile,
        JSON.stringify(event) + '\n',
        'utf8',
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to write event to file: ${message}`);
    }
  }

  private async postWithRetry(event: GalleryUpdateEvent, retries: number) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const response = await fetch(this.webhookUrl!, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(event),
        });

        if (response.ok) {
          return;
        } else {
          this.logger.warn(
            `Webhook POST failed (attempt ${attempt}): ${response.status} ${response.statusText}`,
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `Error posting to webhook (attempt ${attempt}): ${message}`,
        );
      }

      if (attempt < retries) {
        await new Promise((resolve) =>
          setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)),
        );
      }
    }

    this.logger.error(
      `Failed to post event to webhook after ${retries} attempts: ${JSON.stringify(
        event,
      )}`,
    );
    this.appendToFile(event);
  }
  async emitGalleryUpdate(productId: string, images: string[], reason: string) {
    const event: GalleryUpdateEvent = {
      event_type: 'gallery:update',
      product_id: productId,
      triggered_at: new Date().toISOString(),
      images,
      reason,
    };

    if (this.webhookUrl) {
      await this.postWithRetry(event, 3);
    } else {
      console.log('[gallery:update]', JSON.stringify(event, null, 2));
      this.appendToFile(event);
    }
  }
}
