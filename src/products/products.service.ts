import { Injectable } from '@nestjs/common';

const MAX_CANDIDATES = 5;

export interface ImageCandidate {
  url: string;
  merchant_score: number;
  image_count: number;
}

export interface ProductState {
  product_id: string;
  candidates: ImageCandidate[];
  top_image: string | null;
  updated_at: string;
}

export interface RankingResult {
  changed: boolean;
  reason: string | null;
  images: string[];
  previousTopImage: string | null;
}

@Injectable()
export class ProductsService {
  private readonly store = new Map<string, ProductState>();

  getProduct(product_id: string): ProductState | null {
    return this.store.get(product_id) || null;
  }

  getAllProducts(): ProductState[] {
    return Array.from(this.store.values());
  }

  processImages(
    productId: string,
    urls: string[],
    merchantScore: number,
  ): RankingResult {
    const existingProduct = this.getProduct(productId);
    const previousTopImage = existingProduct?.top_image || null;
    const previousCandidateUrls = new Set(
      existingProduct?.candidates.map((c) => c.url) || [],
    );

    const candidateMap = new Map<string, ImageCandidate>();

    // Add existing candidates to the map
    if (existingProduct) {
      for (const candidate of existingProduct.candidates) {
        candidateMap.set(candidate.url, { ...candidate });
      }
    }

    let changed = false;
    let reason: string | null = null;
    let topCandidates: ImageCandidate[] = [];

    // Process new images
    for (const url of urls) {
      const existingCandidate = candidateMap.get(url);
      if (existingCandidate) {
        // Update if this offer has a better merchant_score
        if (merchantScore > existingCandidate.merchant_score) {
          candidateMap.set(url, {
            url: url,
            merchant_score: merchantScore,
            image_count: urls.length,
          });
        }
      } else {
        candidateMap.set(url, {
          url: url,
          merchant_score: merchantScore,
          image_count: urls.length,
        });
      }
      const rankedCandidates = Array.from(candidateMap.values()).sort(
        (a, b) => {
          if (b.image_count !== a.image_count)
            return b.image_count - a.image_count;
          return b.merchant_score - a.merchant_score;
        },
      );

      topCandidates = rankedCandidates.slice(0, MAX_CANDIDATES);
      const newTopImage = topCandidates[0]?.url || null;

      // trigger event
      const isFirstImages = previousTopImage === null && newTopImage !== null;
      const topImageChanged =
        previousTopImage !== null && newTopImage !== previousTopImage;
      const hasNewUrls = urls.some((url) => !previousCandidateUrls.has(url));

      if (isFirstImages) {
        changed = true;
        reason = 'first_images';
      } else if (topImageChanged) {
        changed = true;
        reason = 'top_image_changed';
      } else if (hasNewUrls) {
        changed = true;
        reason = 'merchant_added';
      }

      this.store.set(productId, {
        product_id: productId,
        candidates: topCandidates,
        top_image: newTopImage,
        updated_at: new Date().toISOString(),
      });
    }

    return {
      changed: changed,
      reason: reason,
      images: topCandidates.map((c) => c.url),
      previousTopImage: previousTopImage,
    };
  }
}
