## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
$ npm run start

```
Service runs on **http://localhost:3000**

## Run tests

```bash

# e2e tests
$ npm run test:e2e

```

## Docker Image build and run

```bash
$ docker build -t product-gallery-ingest .
$ docker run -p 3000:3000 -e GALLERY_UPDATE_WEBHOOK_URL="" -e EVENT_LOG_FILE="events.log" product-gallery-ingest

```

## Run tests

```bash

# e2e tests
$ docker run --rm product-gallery-inges npm run test:e2e

```
# Design Decisions
## Idempotency
Each offer hashed by key fields (offer_id, product_id, merchant_id, merchant_score, sorted images). Same content under same offer_id is ignored but a message is returned.
## Image validation
Syntactic URL validation only — well-formed http/https URLs. No network requests. Fully offline.
## Grouping and Ranking
Each image URL is tracked individually with two signals:
1. image_count (primary)
2. merchant_score (secondary)
Up to 5 candidate URLs kept per product across all the offers of the product.
## Event delivery
With webhook: HTTP POST with exponential backoff retry (3 attempts). On failure → falls back to log file.
Without webhook: stdout + log file.
# Future Enhancement
- **Persistent state**: Product image state is currently held in memory and lost on restart. A production system would persist it to a database

- **Idempotency store**: The in-memory idempotency map grows indefinitely and resets on restart. Replacing it with Redis caching would give automatic expiry, memory safety, and shared state across multiple service instances.

- **Queue-based ingestion**: The HTTP endpoint handles the required throughput for this PoC. 
  At production scale, replacing it with an SQS or BullMQ consumer would decouple 
  ingestion from processing, absorb traffic spikes naturally without overwhelming the service.

- **Network image validation**: Currently only syntactic URL validation is performed. Adding an optional HEAD request check would catch broken or deleted images.