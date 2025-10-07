export interface CreateDispatchManifestDto {
  pickupPerson: string;
  pickupPersonNumber: string;
  shippingCompany: string;
}

export interface UpdateDispatchOrdersDto {
  manifestId: string;
  orderIds: string[];
}

export interface DispatchManifestResponseDto {
  manifestId: string;
  createdTime: Date;
  pickupPerson: string;
  pickupPersonNumber: string;
  shippingCompany: string;
  orderIds: string[];
  status: string;
}

export interface PaginatedDispatchManifestResponse {
  success: boolean;
  data: DispatchManifestResponseDto[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  message?: string;
}
