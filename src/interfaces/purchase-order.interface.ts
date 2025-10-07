export interface ZohoPurchaseOrderResponse {
  purchaseorder: {
    purchaseorder_id: string;
    purchaseorder_number: string;
    status: string;
    reference_number: string;
    date: string;
    delivery_date: string;
    vendor_id: string;
    vendor_name: string;
    total: number;
    // Add other fields as needed
  };
}
