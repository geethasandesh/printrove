export interface IVariant {
  _id: string;
  name: string;
  values: string[];
}

export interface IBoundingBox {
  width_pixel: number;
  width_inch: number;
  height_pixel: number;
  height_inch: number;
  top: number;
  left: number;
}

export interface IGridline {
  key: string;
  url: string;
}

export interface IPrintLocation {
  location: string;
  productType?: string;
  front_gridline?: string;
  back_gridline?: string;
  sleeve_gridline?: string;
  basePrice?: string;
  fontRate?: string;
  boundingBox: IBoundingBox;
  gridlines?: IGridline[];
}

export interface IPrintConfiguration {
  name: string;
  productType: String;
  front_gridline: String;
  back_gridline: String;
  sleeve_gridline: String;
  width: Number;
  height: Number;
  top: Number;
  left: Number;
  gridX: Number;
  gridY: Number;
  // print_configurations: [String];
  productType: String;
  front_gridline: String;
  back_gridline: String;
  sleeve_gridline: String;
  width: Number;
  height: Number;
  top: Number;
  left: Number;
  gridX: Number;
  gridY: Number;
  // print_configurations: [String];
  locations: IPrintLocation[];
}

export interface IInventoryLocation {
  name?: string;
  unavailable?: number;
  committed?: number;
  available?: number;
  onHand?: number;
}

export interface IInventory {
  sku: string;
  zohoItemId?: string;
  location: IInventoryLocation;
}

export interface IShipping {
  productWeight?: string;
  shippingWeight?: string;
}

export interface IPricing {
  price: string;
  compareAtPrice: string;
  costPerItem: string;
}

export interface IVariantConfigurationValue {
  name: string;
  value: string;
}

export interface IThumbnail {
  key: string;
  url: string;
  _id?: string;
  signedUrl?: string;
}

export interface IVariantConfiguration {
  variantNumber: string;
  combination?: string;
  values: IVariantConfigurationValue[];
  pricing?: IPricing;
  inventory: IInventory;
  shipping?: IShipping;
  printConfigurations?: IPrintConfiguration[];
  thumbnails?: IThumbnail[];
  isZohoSynced?: boolean;
  zohoItemId?: string;
  zohoSyncedAt?: Date;
}

export interface IProductData {
  _id?: string;
  title: string;
  description: string;
  status: "active" | "inactive";
  collections: string[];
  printTypes: string[];
  variants: IVariant[];
  avgLeadTime: string;
  avgDailyUsage: string;
  // Replenishment planning fields
  avgLeadTimeDays?: number;
  maxLeadTimeDays?: number;
  avgDailyUsageNumber?: number | null;
  additionalInfo: string;
  productNumber?: string;
  thumbnails: IThumbnail[];
  mockImages: IThumbnail[];
  variantConfigurations: Map<string, IVariantConfiguration>;
  productionType: "In-house-non-tshirt" | "outsourced";
  isDeleted?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ICompleteProduct {
  product: IProductData;
  variantConfigurations: {
    [key: string]: IVariantConfiguration;
  };
}
