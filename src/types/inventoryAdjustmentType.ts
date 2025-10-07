// Request DTOs
export interface StockAdjustmentItemDto {
  productId: string;
  binNumber: string;
  newQty: number;
  reason: string;
}

export interface StockAdjustmentRequestDto {
  items: StockAdjustmentItemDto[];
}

export interface CycleCountConfirmItemDto {
  stockId: string;
  productId: string;
  binNumber: string;
  currentQty: number;
  newQty: number;
  reason?: string;
}

export interface CycleCountConfirmRequestDto {
  items: CycleCountConfirmItemDto[];
}

// Response DTOs
export interface BinDto {
  id: string;
  name: string;
  category: string;
}

export interface StockItemDto {
  id: string;
  productId: string;
  productName?: string;
  productSku?: string;
  binNumber: string;
  binName: string;
  qty: number;
}

export interface CycleCountStockItemDto extends StockItemDto {
  // Additional fields specific to cycle count if needed
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface InventoryAdjustmentDto {
  id: string;
  productId: string;
  productName?: string;
  productSku?: string;
  binNumber: string;
  binName: string;
  oldQty: number;
  newQty: number;
  reason: string;
  type: "MANUAL" | "CYCLE_COUNT";
  adjustedBy: string;
  adjustedAt: Date;
}

export interface AdjustmentHistoryDto {
  id: string;
  createdDate: Date; // Mapped from adjustedAt
  stockAdjustment: string; // Will be formatted like "+5" or "-3"
  createdBy: string; // Mapped from adjustedBy
  lastUpdated: Date; // Also mapped from adjustedAt since that's when the adjustment occurred
}

// Updated PaginatedResponse to use our simplified DTO
export interface PaginatedAdjustmentHistory {
  data: AdjustmentHistoryDto[];
  total: number;
  page: number;
  limit: number;
}
