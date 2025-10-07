export const zohoConfig = {
  api: {
    contacts: "/contacts?organization_id=%s&contact_type=%s",
    items: "/items?organization_id=%s&page=%d&per_page=%d",
    token: "/token",
    users: "/users?organization_id=%s",
    saleOrders: "/salesorders?organization_id=%s&reference_number=%s",
    salesOrder: "/salesorders/%s?organization_id=%s",
  },
  authUrl: "https://accounts.zoho.in/oauth/v2",
  booksUrl: "https://www.zohoapis.in/books/v3",
  clientId: process.env.ZOHO_CLIENT_ID || "1000.B4LE28B7XSE9LUXIZSHK4Q9XXU5QNY",
  clientSecret: process.env.ZOHO_CLIENT_SECRET || "8e633b27db678f6ed73a031f1495d6f592f694e4aa",
  contactType: "vendor",
  organizationId: "60033415861",
  redirectUri: process.env.ZOHO_REDIRECT_URI || "https://staging-backend.product2.app/callback/zoho",
};
