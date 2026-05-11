/* eslint-disable @typescript-eslint/no-unsafe-call */
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateOfferDto {
  @IsString()
  offer_id!: string;

  @IsString()
  product_id!: string;

  @IsString()
  merchant_id!: string;

  @IsNumber()
  @Min(0)
  merchant_score!: number;

  @IsDateString()
  @IsOptional()
  timestamp?: string;

  @IsArray()
  @IsOptional()
  @ArrayMaxSize(50)
  images?: string[];

  @IsNumber()
  @IsOptional()
  @Min(0)
  price?: number;

  @IsString()
  @IsOptional()
  currency?: string;
}
