import Product from "../models/product.model";
import OrderModel from "../models/orders.model";
import PurchaseOrder from "../models/purchaseOrder.model";
import { PurchaseReceive } from "../models/purchase-receive.model";
import { logger } from "../winston";

interface ReplenishmentRowRequest {
  days: number;
  search?: string;
  page: number;
  limit: number;
  skus?: string[] | null;
  timezone?: string;
}

interface ReplenishmentRowResponseItem {
  productId: string;
  productName: string;
  sku: string;
  currentStock: number;
  productsYetToBeReceived: number;
  lastNDaysDemand: number;
  maximumPeriodUsage: number;
  averageDailyUsage: number;
  avgLeadTimeDays: number;
  maxLeadTimeDays: number;
  leadTimeDemand: number;
  safetyStock: number;
  rop: number;
  estimate: number;
  lowStockValue: number;
}

export class ReplenishmentService {
  private ceil(n: number): number {
    if (!isFinite(n)) return 0;
    return Math.ceil(n);
  }

  async getRows(
    payload: ReplenishmentRowRequest
  ): Promise<{ total: number; page: number; limit: number; rows: ReplenishmentRowResponseItem[] }> {
    const { days, search = "", page = 1, limit = 50, skus = null, timezone = "Asia/Kolkata" } = payload;

    // 1) Identify SKUs and base product/variant info
    const skip = (page - 1) * limit;

    let variantDocs: Array<{
      productId: string;
      productName: string;
      combination?: string;
      sku: string;
      onHand: number;
      avgLeadTimeDays: number;
      avgDailyUsageNumber: number | null;
      maxLeadTimeDays: number;
    }> = [];
    let total = 0;

    if (Array.isArray(skus) && skus.length > 0) {
      // Fetch by explicit SKU list
      const products = await Product.aggregate([
        {
          $match: {
            isDeleted: false,
            ...(search
              ? { title: { $regex: search, $options: "i" } }
              : {}),
          },
        },
        { $project: { title: 1, variantConfigs: { $objectToArray: "$variantConfigurations" }, avgLeadTimeDays: 1, avgDailyUsageNumber: 1, maxLeadTimeDays: 1 } },
        { $unwind: "$variantConfigs" },
        {
          $project: {
            productId: "$_id",
            productName: "$title",
            combination: "$variantConfigs.v.combination",
            sku: "$variantConfigs.v.inventory.sku",
            onHand: "$variantConfigs.v.inventory.location.onHand",
            avgLeadTimeDays: "$avgLeadTimeDays",
            avgDailyUsageNumber: "$avgDailyUsageNumber",
            maxLeadTimeDays: "$maxLeadTimeDays",
          },
        },
        { $match: { sku: { $in: skus } } },
      ]);
      total = products.length;
      variantDocs = products;
    } else {
      // Paginate entire set filtered by search
      const [items, count] = await Promise.all([
        Product.aggregate([
          {
            $match: {
              isDeleted: false,
              ...(search ? { $or: [ { title: { $regex: search, $options: "i" } } ] } : {}),
            },
          },
          { $project: { title: 1, variantConfigs: { $objectToArray: "$variantConfigurations" }, avgLeadTimeDays: 1, avgDailyUsageNumber: 1, maxLeadTimeDays: 1 } },
          { $unwind: "$variantConfigs" },
          {
            $project: {
              productId: "$_id",
              productName: "$title",
              combination: "$variantConfigs.v.combination",
              sku: "$variantConfigs.v.inventory.sku",
              onHand: "$variantConfigs.v.inventory.location.onHand",
              avgLeadTimeDays: "$avgLeadTimeDays",
              avgDailyUsageNumber: "$avgDailyUsageNumber",
              maxLeadTimeDays: "$maxLeadTimeDays",
            },
          },
          { $match: { sku: { $ne: null, $exists: true }, ...(search ? { sku: { $regex: search, $options: "i" } } : {}) } },
          { $skip: skip },
          { $limit: limit },
        ]),
        Product.aggregate([
          { $match: { isDeleted: false, ...(search ? { $or: [ { title: { $regex: search, $options: "i" } } ] } : {}) } },
          { $project: { variantConfigs: { $objectToArray: "$variantConfigurations" } } },
          { $unwind: "$variantConfigs" },
          { $match: { "variantConfigs.v.inventory.sku": { $ne: null, $exists: true }, ...(search ? { "variantConfigs.v.inventory.sku": { $regex: search, $options: "i" } } : {}) } },
          { $count: "total" },
        ]),
      ]);
      total = count?.[0]?.total || 0;
      variantDocs = items;
    }

    const skuList = variantDocs.map((d) => d.sku);
    if (skuList.length === 0) {
      return { total, page, limit, rows: [] };
    }

    // 2) Compute sales analytics per SKU for last N days
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - days);

    // Group orders by SKU using orders.model (internal order system)
    const orders = await OrderModel.aggregate([
      { $match: { isDeleted: false, createdAt: { $gte: start, $lte: end } } },
      { $unwind: "$products" },
      { $match: { "products.sku": { $in: skuList } } },
      {
        $project: {
          sku: "$products.sku",
          qty: "$products.qty",
          createdAt: 1,
        },
      },
      {
        $group: {
          _id: {
            sku: "$sku",
            day: { $dateToString: { date: "$createdAt", timezone, format: "%Y-%m-%d" } },
          },
          totalQty: { $sum: "$qty" },
        },
      },
      {
        $group: {
          _id: "$_id.sku",
          daily: { $push: { date: "$_id.day", qty: "$totalQty" } },
          total: { $sum: "$totalQty" },
        },
      },
    ]);

    const salesBySku = new Map<string, { daily: Array<{ date: string; qty: number }>; total: number; top7Average: number }>();
    for (const o of orders) {
      const dailySorted = [...o.daily].sort((a, b) => b.qty - a.qty);
      const top7 = dailySorted.slice(0, 7);
      const top7Avg = top7.length > 0 ? top7.reduce((s, d) => s + d.qty, 0) / top7.length : 0;
      salesBySku.set(o._id, {
        daily: o.daily,
        total: o.total || 0,
        top7Average: top7Avg,
      });
    }

    // 3) Compute open PO outstanding per SKU
    // We expect PurchaseOrder documents to include line_items with fields: item_id, sku (if available), quantity
    // Fallback to join via ProductItem.item_id not available here; for now, aggregate by sku present in line items if exists
    const openStatuses = ["open", "approved", "partially_received"];
    const openPoAgg = await PurchaseOrder.aggregate([
      { $match: { status: { $in: openStatuses } } },
      { $unwind: "$line_items" },
      { $project: { sku: "$line_items.sku", quantity: "$line_items.quantity", item_id: "$line_items.item_id", _id: 1 } },
      { $match: { sku: { $in: skuList } } },
      {
        $lookup: {
          from: "purchasereceives",
          localField: "_id",
          foreignField: "po_id",
          as: "receives",
        },
      },
      {
        $project: {
          sku: 1,
          quantity: 1,
          receives: {
            $map: {
              input: "$receives",
              as: "pr",
              in: {
                items: {
                  $filter: {
                    input: "$$pr.line_items",
                    as: "li",
                    cond: { $eq: ["$$li.product_id", "$$ROOT.line_items.item_id"] },
                  },
                },
              },
            },
          },
        },
      },
    ]);

    // Map received qty per PO line item is complex without consistent linking; as a pragmatic approach, compute outstanding per SKU using receives with matching product_name if available
    const outstandingBySku = new Map<string, number>();
    // Initialize
    skuList.forEach((s) => outstandingBySku.set(s, 0));

    // Simpler approach: sum line_items.quantity per SKU across open POs; subtract sum of receive line_items.received_qty where we can match via product_name or sku embedded later
    const poLinesBySku = await PurchaseOrder.aggregate([
      { $match: { status: { $in: openStatuses } } },
      { $unwind: "$line_items" },
      { $match: { "line_items.sku": { $in: skuList } } },
      {
        $group: {
          _id: "$line_items.sku",
          ordered: { $sum: "$line_items.quantity" },
          poIds: { $addToSet: "$_id" },
        },
      },
    ]);

    const receivesAgg = await PurchaseReceive.aggregate([
      { $match: { po_id: { $exists: true, $ne: null } } },
      { $unwind: "$line_items" },
      { $project: { po_id: 1, received_qty: "$line_items.received_qty", product_name: "$line_items.product_name", sku: "$line_items.sku" } },
    ]);

    const receiveByPoAndSku = new Map<string, number>();
    for (const rec of receivesAgg) {
      const skuFromReceive = rec.sku || null;
      if (!skuFromReceive) continue;
      const key = `${rec.po_id}-${skuFromReceive}`;
      receiveByPoAndSku.set(key, (receiveByPoAndSku.get(key) || 0) + (rec.received_qty || 0));
    }

    for (const line of poLinesBySku) {
      const sku = line._id as string;
      const ordered = line.ordered || 0;
      let receivedSum = 0;
      for (const poId of line.poIds as string[]) {
        const key = `${poId}-${sku}`;
        receivedSum += receiveByPoAndSku.get(key) || 0;
      }
      const outstanding = Math.max(0, ordered - receivedSum);
      outstandingBySku.set(sku, outstanding);
    }

    // 4) Assemble rows and compute metrics
    const rows: ReplenishmentRowResponseItem[] = variantDocs.map((doc) => {
      const currentStock = Number.isFinite(doc.onHand) ? doc.onHand : 0;
      const sales = salesBySku.get(doc.sku) || { daily: [], total: 0, top7Average: 0 };
      const lastNDaysDemand = sales.total || 0;
      const maximumPeriodUsage = sales.top7Average || 0;

      const averageDailyUsage = (doc.avgDailyUsageNumber != null && !isNaN(doc.avgDailyUsageNumber))
        ? Number(doc.avgDailyUsageNumber)
        : lastNDaysDemand / Math.max(1, days);

      const avgLeadTimeDays = Number.isFinite(doc.avgLeadTimeDays) ? doc.avgLeadTimeDays : 0;
      const maxLeadTimeDays = Number.isFinite(doc.maxLeadTimeDays) ? doc.maxLeadTimeDays : 0;

      const leadTimeDemand = this.ceil(avgLeadTimeDays * averageDailyUsage);
      const rawSafetyStock = (maximumPeriodUsage * maxLeadTimeDays) - leadTimeDemand;
      const safetyStock = Math.max(0, this.ceil(rawSafetyStock));
      const rop = Math.max(0, this.ceil(safetyStock + leadTimeDemand));

      const productsYetToBeReceived = outstandingBySku.get(doc.sku) || 0;
      const estimate = this.ceil(rop + leadTimeDemand) - currentStock - productsYetToBeReceived;
      const lowStockValue = currentStock - lastNDaysDemand;
      return {
        productId: String(doc.productId),
        productName: doc.combination ? `${doc.productName} ${doc.combination}` : doc.productName,
        sku: doc.sku,
        currentStock,
        productsYetToBeReceived,
        lastNDaysDemand,
        maximumPeriodUsage,
        averageDailyUsage,
        avgLeadTimeDays,
        maxLeadTimeDays,
        leadTimeDemand,
        safetyStock,
        rop,
        estimate,
        lowStockValue,
      };
    });

    return { total, page, limit, rows };
  }
}

export const replenishmentService = new ReplenishmentService();


