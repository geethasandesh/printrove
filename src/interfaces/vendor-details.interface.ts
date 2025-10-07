export interface VendorDetailsResponse {
  personalInfo: {
    firstName: string;
    lastName: string;
    companyName: string;
    displayName: string;
    phone: string;
    email: string;
  };
  otherDetails: {
    msmeType: string;
    panNumber: string;
    website: string;
  };
  bankDetails: Array<{
    accountHolderName?: string;
    accountNumber?: string;
    bankName?: string;
    ifsc?: string;
  }>;
  transactions: {
    bills: Array<{
      date: string;
      billNumber: string;
      orderNumber: string;
      paymentStatus: string;
      amount: number;
      balanceDue: number;
    }>;
    purchaseOrders: Array<{
      date: string;
      poNumber: string;
      referenceNumber: string;
      status: string;
      amount: number;
    }>;
    vendorCredits: Array<{
      date: string;
      creditNumber: string;
      referenceNumber: string;
      status: string;
      amount: number;
    }>;
  };
}
