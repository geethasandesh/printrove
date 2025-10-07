import mongoose from "mongoose";
import Order, { IOrder } from "../models/orders.model";
import Product from "../models/product.model";
import { logger } from "../winston";

export class OrderMatchingService {
  /**
   * Validates and processes orders provided explicitly for batch creation
   * @param orderIds Array of order IDs to include in the batch
   * @param dtgCount Required DTG count
   * @param dtfCount Required DTF count
   * @param session Mongoose session
   * @returns Validation result with orders or suggestions
   */
  async validateAndProcessProvidedOrders(
    orderIds: Array<{ id: string; name: string }>,
    dtgCount: number,
    dtfCount: number,
    session: mongoose.ClientSession
  ): Promise<{
    isValid: boolean;
    message?: string;
    orders?: IOrder[];
    suggestions?: Array<any>;
  }> {
    // Fetch orders and related products
    const orders = await Order.find({
      _id: { $in: orderIds.map((o) => o.id) },
      orderStatus: "Created",
      isDeleted: false,
    }).session(session);

    logger.info(`Found orders: ${orders.map((o) => o.id).join(", ")}`);

    // Check if all orders were found
    if (orders.length !== orderIds.length) {
      const foundIds = orders.map((o) => o.id.toString());
      const missingIds = orderIds
        .filter((o) => !foundIds.includes(o.id))
        .map((o) => o.name || o.id);

      return {
        isValid: false,
        message: `Orders not found or not in 'Created' status: ${missingIds.join(
          ", "
        )}`,
      };
    }

    // Check if any order is already in production
    const inProductionOrders = orders.filter(
      (order) => order.orderStatus !== "Created"
    );
    if (inProductionOrders.length > 0) {
      return {
        isValid: false,
        message: `Orders already in production: ${inProductionOrders
          .map((o) => o.orderId)
          .join(", ")}`,
      };
    }

    // Map product SKUs from all orders
    const productSkus = new Set<string>();
    orders.forEach((order) => {
      order.products.forEach((product) => {
        if (product.sku) {
          productSkus.add(product.sku);
        }
      });
    });

    // Get SKU to print type mapping
    const { skuPrintTypeMap } = await this.createSkuMappings(
      productSkus,
      session
    );

    // Count DTG and DTF products in the orders
    let actualDtgCount = 0;
    let actualDtfCount = 0;

    // Also track products by their print type for validation
    const orderProductDetails: Array<{
      orderId: string;
      orderName: string;
      products: Array<{ id: string; printType: string; qty: number }>;
      totalQty: number;
    }> = [];

    orders.forEach((order) => {
      const orderDetail = {
        orderId: order.id.toString(),
        orderName: order.orderId,
        products: [] as Array<{
          id: string;
          printType: string;
          qty: number;
          sku?: string;
        }>,
        totalQty: 0,
      };

      order.products.forEach((product) => {
        let printType: string | undefined = undefined;
        if (product.sku) {
          printType = skuPrintTypeMap.get(product.sku);
        }

        if (printType) {
          if (printType === "DTG") {
            actualDtgCount += product.qty;
          } else if (printType === "DTF") {
            actualDtfCount += product.qty;
          }

          orderDetail.products.push({
            id: product.id,
            sku: product.sku,
            printType,
            qty: product.qty,
          });

          orderDetail.totalQty += product.qty;
        }
      });

      orderProductDetails.push(orderDetail);
    });

    // Check if quantities match exactly
    const dtgMatch = dtgCount === actualDtgCount;
    const dtfMatch = dtfCount === actualDtfCount;

    if (!dtgMatch || !dtfMatch) {
      return {
        isValid: false,
        message: `Selected orders don't match required counts. Required: DTG=${dtgCount}, DTF=${dtfCount}. Found: DTG=${actualDtgCount}, DTF=${actualDtfCount}`,
        suggestions: orderProductDetails,
      };
    }

    // All validations passed
    return {
      isValid: true,
      orders,
    };
  }

  /**
   * Finds best matching orders to satisfy DTG and DTF count requirements
   * Using a FIFO approach
   * @param dtgCount Required DTG count
   * @param dtfCount Required DTF count
   * @param merchants Optional filter by merchants
   * @param session Mongoose session
   * @returns Best matching orders or suggestions
   */
  async findBestMatchingOrders(
    dtgCount: number,
    dtfCount: number,
    merchants: Array<{ id: string; name: string }> = [],
    session: mongoose.ClientSession
  ): Promise<{
    isValid: boolean;
    message?: string;
    orders?: IOrder[];
    suggestions?: Array<any>;
  }> {
    // Build query to find eligible orders
    const query: any = {
      orderStatus: "Created",
      isDeleted: false,
    };

    // Add merchant filter if provided
    if (merchants.length > 0) {
      query["merchant.id"] = { $in: merchants.map((m) => m.id) };
    }

    // Get all eligible orders, sorted by creation date (FIFO)
    const eligibleOrders = await Order.find(query)
      .sort({ createdAt: 1 })
      .session(session);

    if (eligibleOrders.length === 0) {
      return {
        isValid: false,
        message: "No eligible orders found",
      };
    }

    // Map product SKUs from all eligible orders
    const productSkus = new Set<string>();
    eligibleOrders.forEach((order) => {
      order.products.forEach((product) => {
        if (product.sku) {
          productSkus.add(product.sku);
        }
      });
    });

    logger.info(
      `Found ${eligibleOrders.length} eligible orders with SKUs: ${Array.from(
        productSkus
      ).join(", ")}`
    );

    // Get SKU mappings
    const { skuToProductMap } = await this.createSkuMappings(
      productSkus,
      session
    );

    // Separate orders into DTG and DTF orders based on their products
    const { dtgOrders, dtfOrders } = this.categorizeOrdersByPrintType(
      eligibleOrders,
      skuToProductMap
    );

    // Find best combination for DTG orders
    const dtgResult = this.findBestOrderCombination(dtgOrders, dtgCount);

    // Find best combination for DTF orders
    const dtfResult = this.findBestOrderCombination(dtfOrders, dtfCount);

    // Build error messages and suggestions if needed
    if (!dtgResult.exactMatch && dtgCount > 0) {
      return {
        isValid: false,
        message: `No valid combination found for DTG count ${dtgCount}`,
        suggestions: dtgResult.closestOrders.map((item) => ({
          id: item.order._id,
          name: item.order.orderId,
          products: item.products,
          totalQty: item.count,
        })),
      };
    }

    if (!dtfResult.exactMatch && dtfCount > 0) {
      return {
        isValid: false,
        message: `No valid combination found for DTF count ${dtfCount}`,
        suggestions: dtfResult.closestOrders.map((item) => ({
          id: item.order._id,
          name: item.order.orderId,
          products: item.products,
          totalQty: item.count,
        })),
      };
    }

    // Combine selected orders from both DTG and DTF results
    const selectedOrders = new Map<string, IOrder>();

    // Add DTG orders to the map if DTG count > 0
    if (dtgCount > 0) {
      dtgResult.selectedOrders.forEach((item) => {
        selectedOrders.set(item.order.id.toString(), item.order);
      });
    }

    // Add DTF orders to the map if DTF count > 0
    if (dtfCount > 0) {
      dtfResult.selectedOrders.forEach((item) => {
        selectedOrders.set(item.order.id.toString(), item.order);
      });
    }

    return {
      isValid: true,
      orders: Array.from(selectedOrders.values()),
    };
  }

  /**
   * Finds the best combination of orders that exactly match the required count
   * Uses a greedy approach first (FIFO), then tries backtracking if needed
   * @param orderItems Array of order items with counts
   * @param targetCount Target count to match
   * @returns Result with selected orders or closest match
   */
  findBestOrderCombination(
    orderItems: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }>,
    targetCount: number
  ): {
    exactMatch: boolean;
    selectedOrders: typeof orderItems;
    closestOrders: typeof orderItems;
  } {
    // If target is 0, no orders needed
    if (targetCount === 0) {
      return {
        exactMatch: true,
        selectedOrders: [],
        closestOrders: [],
      };
    }

    // Sort by creation date (FIFO)
    const sortedItems = [...orderItems].sort(
      (a, b) => a.order.createdAt.getTime() - b.order.createdAt.getTime()
    );

    // Try greedy approach first (FIFO)
    let currentSum = 0;
    let selectedOrders: typeof orderItems = [];

    for (const item of sortedItems) {
      if (currentSum + item.count <= targetCount) {
        selectedOrders.push(item);
        currentSum += item.count;

        if (currentSum === targetCount) {
          // Found exact match with greedy approach
          return {
            exactMatch: true,
            selectedOrders,
            closestOrders: [],
          };
        }
      }
    }

    // If greedy didn't find exact match, try backtracking
    const result = this.findSubsetWithSum(sortedItems, targetCount);

    if (result.exactMatch) {
      return {
        exactMatch: true,
        selectedOrders: result.selectedOrders,
        closestOrders: [],
      };
    }

    // If no exact match, return closest orders as suggestions
    let closestSum = 0;
    const closestOrders: typeof orderItems = [];

    for (const item of sortedItems) {
      if (closestSum + item.count <= targetCount) {
        closestOrders.push(item);
        closestSum += item.count;
      }
    }

    return {
      exactMatch: false,
      selectedOrders: [],
      closestOrders:
        closestOrders.length > 0 ? closestOrders : sortedItems.slice(0, 10),
    };
  }

  /**
   * Uses backtracking to find a subset of orders that sum exactly to target
   * @param items Array of order items with counts
   * @param target Target count to match
   * @returns Result with selected orders or empty array
   */
  private findSubsetWithSum(
    items: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }>,
    target: number
  ): {
    exactMatch: boolean;
    selectedOrders: typeof items;
  } {
    // Use dynamic programming approach for subset sum problem
    const n = items.length;
    const dp: boolean[][] = Array(n + 1)
      .fill(null)
      .map(() => Array(target + 1).fill(false));

    // Empty set has sum 0
    for (let i = 0; i <= n; i++) {
      dp[i][0] = true;
    }

    // Fill the dp table
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= target; j++) {
        if (j < items[i - 1].count) {
          dp[i][j] = dp[i - 1][j];
        } else {
          dp[i][j] = dp[i - 1][j] || dp[i - 1][j - items[i - 1].count];
        }
      }
    }

    // If there's no solution that equals the target sum
    if (!dp[n][target]) {
      return {
        exactMatch: false,
        selectedOrders: [],
      };
    }

    // Backtrack to find the items in the solution
    const selectedOrders: typeof items = [];
    let remainingSum = target;

    for (let i = n; i > 0 && remainingSum > 0; i--) {
      // If the current item is included in the solution
      if (!dp[i - 1][remainingSum]) {
        selectedOrders.push(items[i - 1]);
        remainingSum -= items[i - 1].count;
      }
    }

    return {
      exactMatch: true,
      selectedOrders,
    };
  }

  /**
   * Create SKU to product and print type mappings
   * @param productSkus Set of product SKUs to map
   * @param session Mongoose session
   * @returns SKU mappings
   */
  private async createSkuMappings(
    productSkus: Set<string>,
    session: mongoose.ClientSession
  ): Promise<{
    skuToProductMap: Map<string, any>;
    skuPrintTypeMap: Map<string, string>;
  }> {
    // Fetch products based on variant configurations SKU
    const products = await Product.find({
      [`variantConfigurations`]: { $exists: true },
      isDeleted: false,
    }).session(session);

    // Filter products that have matching SKUs in their variantConfigurations
    const filteredProducts = products.filter((product) => {
      if (!product.variantConfigurations) {
        return false;
      }

      return Object.entries(product.variantConfigurations).some(
        ([variantKey, variantConfig]) => {
          return (
            variantConfig?.inventory?.sku &&
            productSkus.has(variantConfig.inventory.sku)
          );
        }
      );
    });

    // Create mappings
    const skuToProductMap = new Map<string, any>();
    const skuPrintTypeMap = new Map<string, string>();

    logger.info(
      `Filtered products with variant configurations: ${filteredProducts.length}`
    );

    filteredProducts.forEach((product) => {
      Object.entries(product.variantConfigurations).forEach(
        ([variantKey, variantConfig]) => {
          if (
            variantConfig?.inventory?.sku &&
            productSkus.has(variantConfig.inventory.sku)
          ) {
            skuToProductMap.set(variantConfig.inventory.sku, product);

            // If product has printTypes, also map the SKU to its print type
            if (
              product.printTypes &&
              Array.isArray(product.printTypes) &&
              product.printTypes.length > 0
            ) {
              skuPrintTypeMap.set(
                variantConfig.inventory.sku,
                product.printTypes[0]
              );
            }
          }
        }
      );
    });

    return { skuToProductMap, skuPrintTypeMap };
  }

  /**
   * Categorize orders by print type (DTG/DTF)
   * @param orders Array of orders to categorize
   * @param skuToProductMap SKU to product mapping
   * @returns Categorized orders
   */
  private categorizeOrdersByPrintType(
    orders: IOrder[],
    skuToProductMap: Map<string, any>
  ): {
    dtgOrders: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }>;
    dtfOrders: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }>;
  } {
    const dtgOrders: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }> = [];

    const dtfOrders: Array<{
      order: IOrder;
      count: number;
      products: Array<{ id: string; printType: string; qty: number }>;
    }> = [];

    orders.forEach((order) => {
      let dtgCount = 0;
      let dtfCount = 0;
      const products: Array<{
        id: string;
        printType: string;
        qty: number;
        sku?: string;
      }> = [];

      order.products.forEach((product) => {
        let printType: any = undefined;
        if (product.sku) {
          const productData = skuToProductMap.get(product.sku);
          if (productData && productData.variantConfigurations) {
            for (const [variantKey, variantConfig] of Object.entries(
              productData.variantConfigurations
            )) {
              if (
                variantConfig &&
                typeof variantConfig === "object" &&
                "inventory" in variantConfig &&
                (variantConfig as any).inventory &&
                typeof (variantConfig as any).inventory === "object" &&
                "sku" in (variantConfig as any).inventory
              ) {
                if (
                  variantConfig &&
                  typeof variantConfig === "object" &&
                  "printConfigurations" in variantConfig &&
                  Array.isArray((variantConfig as any).printConfigurations) &&
                  (variantConfig as any).printConfigurations.length > 0
                ) {
                  printType = (variantConfig as any).printConfigurations[0]
                    .name;
                }
              }
            }
          }
        }

        logger.info(
          `Processing product ${product.id} with SKU ${product.sku} and print type ${printType}`
        );

        if (printType === "DTG") {
          dtgCount += product.qty;
          products.push({
            id: product.id,
            printType: "DTG",
            qty: product.qty,
            sku: product.sku,
          });
        } else if (printType === "DTF") {
          dtfCount += product.qty;
          products.push({
            id: product.id,
            printType: "DTF",
            qty: product.qty,
            sku: product.sku,
          });
        }
      });

      // Only add to respective arrays if relevant print type is found
      if (dtgCount > 0) {
        dtgOrders.push({ order, count: dtgCount, products });
      }

      if (dtfCount > 0) {
        dtfOrders.push({ order, count: dtfCount, products });
      }
    });

    return { dtgOrders, dtfOrders };
  }
}
