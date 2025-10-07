import { format } from "date-fns";
import { logger } from "../winston";

/**
 * Format order data for Pragma API
 * @param order Order from our database
 * @param planningRecords Array of planning records for this order
 * @returns Formatted order data for Pragma
 */
export const formatOrderForPragma = (order: any, planningRecords: any[]) => {
  // Log order structure for debugging
  logger.debug(
    "Order data structure for Pragma:",
    JSON.stringify(order, null, 2)
  );

  // Extract customer name from shipping address
  const fullName = order.shippingAddress?.fullName || "Customer Name";
  const nameParts = fullName.split(" ");
  const firstName = nameParts[0] || "Customer";
  const lastName = nameParts.slice(1).join(" ") || "Name";

  // Ensure required fields have fallback values
  const phone = "9999999999"; // Fallback phone number
  const email = "customer@example.com"; // Fallback email

  // Format customer information with required fields
  const customer = {
    id: order._id.toString(),
    note: null,
    tags: "",
    email: email,
    phone: phone,
    state: "active",
    currency: "INR",
    last_name: lastName,
    created_at: format(
      new Date(order.createdAt || Date.now()),
      "yyyy-MM-dd'T'HH:mm:ssxxx"
    ),
    first_name: firstName,
    tax_exempt: false,
    updated_at: format(
      new Date(order.updatedAt || Date.now()),
      "yyyy-MM-dd'T'HH:mm:ssxxx"
    ),
  };

  // Function to ensure zip code is at least 6 characters
  const ensureValidZip = (zip: string | undefined): string => {
    const defaultZip = "110001"; // 6-character default zip code for Delhi

    if (!zip || zip.length < 6) {
      return defaultZip;
    }

    return zip;
  };

  // Enhanced mapping for shipping address from our model structure

  // Add more comprehensive debug logging
  logger.debug("Shipping address in order:", order.shippingAddress);

  // Update the mapping to handle field name differences
  const billingAddress = {
    id: order._id.toString(),
    zip: ensureValidZip(
      order.shippingAddress?.zip || order.shippingAddress?.postalCode
    ),
    city: order.shippingAddress?.city || "New Delhi",
    phone: phone,
    country: order.shippingAddress?.country || "India",
    default: true,
    address1:
      order.shippingAddress?.address1 ||
      order.shippingAddress?.line1 ||
      "123 Main Street",
    address2:
      order.shippingAddress?.address2 || order.shippingAddress?.line2 || "",
    province: order.shippingAddress?.state || "Delhi",
    country_code: "IN",
    country_name: "India",
    province_code: "DL",
  };

  // Similarly update shipping address mapping
  const shippingAddress = {
    id: order._id.toString(),
    zip: ensureValidZip(
      order.shippingAddress?.zip || order.shippingAddress?.postalCode
    ),
    city: order.shippingAddress?.city || "New Delhi",
    phone: phone,
    country: order.shippingAddress?.country || "India",
    default: true,
    address1:
      order.shippingAddress?.address1 ||
      order.shippingAddress?.line1 ||
      "123 Main Street",
    address2:
      order.shippingAddress?.address2 || order.shippingAddress?.line2 || "",
    province: order.shippingAddress?.state || "Delhi",
    country_code: "IN",
    country_name: "India",
    province_code: "DL",
  };

  // Format line items from planning records
  const lineItems = planningRecords.map((record, index) => {
    const product = record.product || {};

    return {
      id: record._id.toString(),
      sku: product.sku || `SKU-${index}`,
      name: product.name || "Product Item",
      title: product.title || product.name || "Product Item",
      grams: product.weight || 500,
      total_tax: "0.00",
      total_discounts: "0.00",
      price_without_tax: (record.price || 0).toFixed(2),
      total_price: (record.price || 0).toFixed(2),
      quantity: record.quantity || 1,
      product_id: product.id || record._id.toString(),
      variant_id: product.variantId || record._id.toString(),
    };
  });

  // Ensure we have at least one line item
  if (lineItems.length === 0) {
    lineItems.push({
      id: "default-item",
      sku: "DEFAULT-SKU",
      name: "Default Product",
      title: "Default Product",
      grams: 500,
      total_tax: "0.00",
      total_discounts: "0.00",
      price_without_tax: "100.00",
      total_price: "100.00",
      quantity: 1,
      product_id: "default-product",
      variant_id: "default-variant",
    });
  }

  // Calculate totals
  const totalPrice = lineItems.reduce(
    (sum, item) => sum + parseFloat(item.total_price) * item.quantity,
    0
  );
  const shippingCost = 0;
  const totalTax = 0;

  // Create the final order object for Pragma
  const baseUrl = process.env.BASE_URL || "https://printrove-api.vizdale.com";
  const orderId =
    order.orderId &&
    typeof order.orderId === "string" &&
    order.orderId.trim() !== ""
      ? order.orderId.trim()
      : order._id.toString();

  // Log for debugging
  logger.debug(
    `Creating Pragma order with ID: ${orderId}, using base URL: ${baseUrl}`
  );

  const pragmaOrder = {
    id: orderId,
    sub_merchant: null,
    note: "Order from Printrove",
    tags: "",
    first_name: firstName,
    last_name: lastName,
    email: email,
    phone: phone,
    currency: "INR",
    shipping_cost: shippingCost.toFixed(2),
    total_tax: totalTax.toFixed(2),
    total_discounts: "0.00",
    price_without_tax: totalPrice.toFixed(2),
    total_price: totalPrice.toFixed(2),
    created_at: format(
      new Date(order.createdAt || Date.now()),
      "yyyy-MM-dd'T'HH:mm:ssxxx"
    ),
    customer: customer,
    line_items: lineItems,
    checkout_id: order._id.toString(),
    source_name: "web",
    order_number: orderId,
    discount_codes: [],
    billing_address: billingAddress,
    financial_status: "pending",
    shipping_address: shippingAddress,
    payment_gateway_names: ["online"],
    buyer_accepts_marketing: false,
    order_status_url: `${baseUrl}/api/order/webhook/pragma/${orderId}`,
  };

  // Log the final payload for verification
  logger.debug(
    "Formatted Pragma payload:",
    JSON.stringify(pragmaOrder, null, 2)
  );

  return pragmaOrder;
};
