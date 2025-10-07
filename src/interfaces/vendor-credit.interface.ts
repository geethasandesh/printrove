export interface PaginatedVendorCredit {
  date: string;
  creditNumber: string;
  purchaseBill: string;
  vendorName: string;
  status: string;
  amount: {
    value: number;
    formatted: string;
  };
}
