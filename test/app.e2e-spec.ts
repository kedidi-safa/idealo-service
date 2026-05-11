import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import * as fs from 'fs';
import { GalleryUpdateEvent } from 'src/events/events.service';
import { createServer } from 'http';

const TEST_EVENT_FILE = 'test_events.log';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.EVENT_LOG_FILE = 'test_events.log';
    process.env.GALLERY_UPDATE_WEBHOOK_URL = '';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    if (fs.existsSync(TEST_EVENT_FILE)) {
      fs.unlinkSync(TEST_EVENT_FILE);
    }
  });

  const baseOffer = {
    offer_id: 'offer-test-001',
    product_id: 'EAN:4006381333931',
    merchant_id: 'shop-77',
    merchant_score: 42,
    timestamp: '2026-02-01T16:30:00Z',
    images: [
      'https://cdn.merchant.de/images/1234-front.jpg',
      'https://cdn.merchant.de/images/1234-side.jpg',
    ],
    price: 49.99,
    currency: 'EUR',
  };

  it('/offers (POST) -> 201 Created', async () => {
    const response = await request(app.getHttpServer())
      .post('/offers')
      .send(baseOffer)
      .expect(201);

    expect(response.body).toEqual({
      accepted: true,
      offer_id: baseOffer.offer_id,
      message: 'new offer added successfully',
    });
  });

  it('/offers (POST) -> idempotently: no event emitted', async () => {
    await request(app.getHttpServer())
      .post('/offers')
      .send(baseOffer)
      .expect(201);

    const response = await request(app.getHttpServer())
      .post('/offers')
      .send(baseOffer)
      .expect(201);

    expect(response.body).toEqual({
      accepted: true,
      offer_id: baseOffer.offer_id,
      message: 'offer already processed',
    });

    await new Promise((r) => setTimeout(r, 100));

    const lines = fs
      .readFileSync(TEST_EVENT_FILE, 'utf8')
      .split('\n')
      .filter(Boolean);

    expect(lines.length).toBe(1);
  });

  it('/offers (POST) -> invalid URLs: no event emitted', async () => {
    const response = await request(app.getHttpServer())
      .post('/offers')
      .send({
        offer_id: 'offer-test-001',
        product_id: 'EAN:4006381333931',
        merchant_id: 'shop-77',
        merchant_score: 42,
        timestamp: '2026-02-01T16:30:00Z',
        images: ['random-string-not-a-url'],
        price: 49.99,
        currency: 'EUR',
      })
      .expect(201);

    expect(response.body).toEqual({
      accepted: true,
      offer_id: baseOffer.offer_id,
      message: 'no valid image URLs found',
    });

    await new Promise((r) => setTimeout(r, 100));
    const exists = fs.existsSync(TEST_EVENT_FILE);
    if (exists) {
      const lines = fs
        .readFileSync(TEST_EVENT_FILE, 'utf8')
        .split('\n')
        .filter(Boolean);
      expect(lines.length).toBe(0);
    } else {
      expect(exists).toBe(false);
    }
  });

  it('POST /offers missing required fields → 400', async () => {
    const response = await request(app.getHttpServer())
      .post('/offers')
      .send({ offer_id: 'offer-test-001' })
      .expect(400);

    const body = response.body as { statusCode: number; message: string };

    expect(body.statusCode).toBe(400);
    expect(body.message).toBeDefined();
  });

  it('POST /offers unvalid merchant_score → 400', async () => {
    await request(app.getHttpServer())
      .post('/offers')
      .send({
        offer_id: 'offer-bad',
        product_id: 'EAN:004',
        merchant_id: 'shop-1',
        merchant_score: '50',
        images: ['https://cdn.example.com/img.jpg'],
      })
      .expect(400);
  });

  it('/offers (POST) -> emit first_images event', async () => {
    await request(app.getHttpServer())
      .post('/offers')
      .send(baseOffer)
      .expect(201);

    await new Promise((r) => setTimeout(r, 100));
    expect(fs.existsSync(TEST_EVENT_FILE)).toBe(true);

    const lines = fs
      .readFileSync(TEST_EVENT_FILE, 'utf8')
      .split('\n')
      .filter(Boolean);

    const event = JSON.parse(lines[0]) as GalleryUpdateEvent;
    expect(event.event_type).toBe('gallery:update');
    expect(event.product_id).toBe(baseOffer.product_id);
    expect(event.reason).toBe('first_images');
    expect(event.images.length).toBeGreaterThan(0);
    expect(event.triggered_at).toBeDefined();
  });

  it('/offers (POST) -> emit top_image_changed  event', async () => {
    await request(app.getHttpServer())
      .post('/offers')
      .send({
        offer_id: 'offer-e2e-005a',
        product_id: 'EAN:005',
        merchant_id: 'shop-1',
        merchant_score: 10,
        images: ['https://cdn.example.com/low.jpg'],
      })
      .expect(201);

    if (fs.existsSync(TEST_EVENT_FILE)) fs.unlinkSync(TEST_EVENT_FILE);

    await request(app.getHttpServer())
      .post('/offers')
      .send({
        offer_id: 'offer-e2e-005b',
        product_id: 'EAN:005',
        merchant_id: 'shop-2',
        merchant_score: 99,
        images: [
          'https://cdn.example.com/high1.jpg',
          'https://cdn.example.com/high2.jpg',
          'https://cdn.example.com/high3.jpg',
        ],
      })
      .expect(201);

    await new Promise((r) => setTimeout(r, 100));

    const lines = fs
      .readFileSync(TEST_EVENT_FILE, 'utf8')
      .split('\n')
      .filter(Boolean);

    const event = JSON.parse(lines[0]) as GalleryUpdateEvent;
    expect(event.event_type).toBe('gallery:update');
    expect(event.product_id).toBe('EAN:005');
    expect(event.reason).toBe('top_image_changed');
    expect(event.images.length).toBeGreaterThan(0);
    expect(event.triggered_at).toBeDefined();
  });

  it('/offers (POST) -> emit merchant_added  event', async () => {
    await request(app.getHttpServer())
      .post('/offers')
      .send({
        offer_id: 'offer-e2e-005a',
        product_id: 'EAN:005',
        merchant_id: 'shop-1',
        merchant_score: 10,
        images: [
          'https://cdn.example.com/high1.jpg',
          'https://cdn.example.com/high2.jpg',
        ],
      })
      .expect(201);

    if (fs.existsSync(TEST_EVENT_FILE)) fs.unlinkSync(TEST_EVENT_FILE);

    await request(app.getHttpServer())
      .post('/offers')
      .send({
        offer_id: 'offer-e2e-005b',
        product_id: 'EAN:005',
        merchant_id: 'shop-2',
        merchant_score: 9,
        images: ['https://cdn.example.com/low.jpg'],
      })
      .expect(201);

    await new Promise((r) => setTimeout(r, 100));

    const lines = fs
      .readFileSync(TEST_EVENT_FILE, 'utf8')
      .split('\n')
      .filter(Boolean);

    const event = JSON.parse(lines[0]) as GalleryUpdateEvent;
    expect(event.event_type).toBe('gallery:update');
    expect(event.product_id).toBe('EAN:005');
    expect(event.reason).toBe('merchant_added');
    expect(event.images.length).toBeGreaterThan(0);
    expect(event.triggered_at).toBeDefined();
  });

  it('/offers (POST) -> emit event to webhook', async () => {
    let receivedEvent: GalleryUpdateEvent | null = null;

    // Create a simple local webhook receiver
    const webhookServer = createServer((req: any, res: any) => {
      let body = '';
      req.on('data', (chunk: any) => (body += chunk));
      req.on('end', () => {
        receivedEvent = JSON.parse(body);
        res.writeHead(200);
        res.end('ok');
      });
    });

    await new Promise<void>((resolve) => webhookServer.listen(4444, resolve));

    try {
      // Create a new app instance with webhook URL set
      process.env.GALLERY_UPDATE_WEBHOOK_URL = 'http://localhost:4444';

      const moduleFixture = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      const webhookApp = moduleFixture.createNestApplication();
      webhookApp.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
        }),
      );
      await webhookApp.init();

      await request(webhookApp.getHttpServer())
        .post('/offers')
        .send({
          offer_id: 'offer-webhook-001',
          product_id: 'EAN:WEBHOOK001',
          merchant_id: 'shop-1',
          merchant_score: 42,
          images: ['https://cdn.example.com/img.jpg'],
        })
        .expect(201);

      await new Promise((r) => setTimeout(r, 500));

      expect(receivedEvent).not.toBeNull();
      expect(receivedEvent!.event_type).toBe('gallery:update');
      expect(receivedEvent!.product_id).toBe('EAN:WEBHOOK001');
      expect(receivedEvent!.reason).toBe('first_images');
      expect(receivedEvent!.images.length).toBeGreaterThan(0);
      expect(receivedEvent!.triggered_at).toBeDefined();

      await webhookApp.close();
    } finally {
      process.env.GALLERY_UPDATE_WEBHOOK_URL = '';
      await new Promise<void>((resolve) =>
        webhookServer.close(() => resolve()),
      );
    }
  });

  afterEach(async () => {
    await app.close();
    if (fs.existsSync(TEST_EVENT_FILE)) {
      fs.unlinkSync(TEST_EVENT_FILE);
    }
  });
});
