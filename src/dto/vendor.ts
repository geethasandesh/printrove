export interface Vendor {
  contactId: string;
  contactName: string;
  customerName: string;
  vendorName: string;
  companyName: string;
  website: string;
  languageCode: string;
  languageCodeFormatted: string;
  contactType: string;
  contactTypeFormatted: string;
  status: string;
  customerSubType: string;
  source: string;
  isLinkedWithZohoCrm: boolean;
  paymentTerms: number;
  paymentTermsLabel: string;
  currencyId: string;
  twitter: string;
  facebook: string;
  currencyCode: string;
  outstandingReceivableAmount: number;
  outstandingReceivableAmountBcy: number;
  outstandingPayableAmount: number;
  outstandingPayableAmountBcy: number;
  unusedCreditsReceivableAmount: number;
  unusedCreditsReceivableAmountBcy: number;
  unusedCreditsPayableAmount: number;
  unusedCreditsPayableAmountBcy: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  mobile: string;
  portalStatus: string;
  portalStatusFormatted: string;
  createdTime: string;
  createdTimeFormatted: Date;
  lastModifiedTime: string;
  lastModifiedTimeFormatted: Date;
  customFields: any[];
  customFieldHash: { [key: string]: any };
  tags: string[];
  achSupported: boolean;
  hasAttachment: boolean;
  panNo: string;
}

export interface VendorDetail {
  id: string;
  name: string;
  status: string;
  createdTime: Date;
  lastModifiedTime: Date;
  phone: string;
  email: string;
  panNo: string;
}
