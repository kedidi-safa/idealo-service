import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  getAllProducts() {
    return this.productsService.getAllProducts();
  }

  @Get(':product_id')
  getProduct(@Param('product_id') product_id: string) {
    const state = this.productsService.getProduct(product_id);
    if (!state) {
      throw new NotFoundException(`Product ${product_id} not found`);
    }
    return state;
  }
}
