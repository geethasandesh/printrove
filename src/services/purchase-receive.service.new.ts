// filepath: purchase-receive.service.ts
import { logger } from "../winston";
import {
  PurchaseReceive,
  IPurchaseReceive,
} from "../models/purchase-receive.model";
import PurchaseOrder, { IPurchaseOrder } from "../models/purchaseOrder.model";
import Vendor, { IVendor } from "../models/vendor.model";
import ProductItem, { IProductItem } from "../models/productItem.model";
import Bill, { IBill } from "../models/bill.model";
import VendorCredit, { IVendorCredit } from "../models/vendorCredit.model";
import { VendorCreditService } from "./vendor-credit.service";
import { ProductItemService } from "./productItem.service";
import { getNextSequence } from "../utils/sequence.helper";
import { Types } from "mongoose";
import e from "express";

interface CreatePurchaseReceiveDto {
  vendor_id: string;
  date: string;
  bill_number: string;
  packages_count: number;
  shipping_company: string;
  tracking_number: string;
  status?: string;
  line_items: Array<{
    product_id: string;
    received_qty: number;
    rejected_qty: number;
  }>;
}

export class PurchaseReceiveService {
  private vendorCreditService: VendorCreditService;
  private productItemService: ProductItemService;

  constructor() {
    this.vendorCreditService = new VendorCreditService();
    this.productItemService = new ProductItemService();
  }

  async createPurchaseReceive(
    data: CreatePurchaseReceiveDto
  ): Promise<IPurchaseReceive> {
    try {
      // Validate MongoDB ObjectIds
      if (!Types.ObjectId.isValid(data.vendor_id)) {
        throw new Error(`Invalid vendor_id: ${data.vendor_id}`);
      }

      for (const item of data.line_items) {
        if (!Types.ObjectId.isValid(item.product_id)) {
          throw new Error(`Invalid product_id: ${item.product_id}`);
        }
      }

      // Get vendor
      const vendor = await Vendor.findById(data.vendor_id).lean();
      if (!vendor) {
        throw new Error(`Vendor not found with ID: ${data.vendor_id}`);
      }
      logger.info(`Vendor found: ${vendor._id}`);

      const productIds = data.line_items.map(
        (item) => new Types.ObjectId(item.product_id)
      );

      const productItemIds = await this.productItemService.getProductItemsByIds(
        productIds.map((id) => id.toString())
      );

      logger.info(
        `Searching for purchase orders for vendor: ${
          vendor.contact_id
        } with product IDs: ${productItemIds.map((item) => item.item_id)}`
      );

      // Get all open POs for this vendor sorted by creation date (FIFO)
      const purchaseOrders = await PurchaseOrder.find({
        vendor_id: vendor.contact_id,
        status: "open",
        "line_items.item_id": {
          $in: productItemIds.map((item) => item.item_id),
        },
      })
        .sort({ created_at: 1 }) // FIFO order
        .lean();

      logger.info(`Found ${purchaseOrders.length} related purchase orders`);

      // Process each line item against POs in FIFO order
      const remainingQtys = new Map<string, number>(); // Map to track remaining quantities per item
      const poUpdates = []; // Track POs that need updating

      logger.info("Starting PO processing in FIFO order");

      // Initialize remaining quantities from the received items
      data.line_items.forEach(
        (item: { product_id: string; received_qty: number }) => {
          // Since IProductItem extends Document, it will have _id
          const productItem = productItemIds.find(
            (p: IProductItem) => p._id?.toString() === item.product_id
          );
          if (productItem?.item_id) {
            logger.info(
              `Setting initial remaining quantity for item ${productItem.item_id}: ${item.received_qty}`
            );
            remainingQtys.set(productItem.item_id, item.received_qty);
          }
        }
      );

      // Process POs in FIFO order
      for (const po of purchaseOrders) {
        for (const poLineItem of po.line_items) {
          const remainingQty = remainingQtys.get(poLineItem.item_id as string);

          if (remainingQty && remainingQty > 0) {
            // Calculate how much we can fulfill from this PO
            const qtyToFulfill = Math.min(
              remainingQty,
              poLineItem.quantity as number
            );

            // Update remaining quantity
            remainingQtys.set(
              poLineItem.item_id as string,
              remainingQty - qtyToFulfill
            );

            // Update PO line item received quantity
            poLineItem.received_quantity =
              ((poLineItem.received_quantity as number) || 0) + qtyToFulfill;

            // Check if PO is fully received
            const isPoComplete = po.line_items.every(
              (li: any) =>
                ((li.received_quantity as number) || 0) >=
                (li.quantity as number)
            );

            logger.info(`PO ${po._id} line items status:`, {
              poId: po._id,
              lineItems: po.line_items.map((li: any) => ({
                itemId: li.item_id,
                quantity: li.quantity,
                receivedQuantity: li.received_quantity || 0,
                isComplete: (li.received_quantity || 0) >= li.quantity,
              })),
            });

            if (isPoComplete) {
              logger.info(
                `Marking PO ${po._id} as closed - all line items fulfilled`
              );
              poUpdates.push({
                updateOne: {
                  filter: {
                    _id: po._id,
                    "line_items.item_id": poLineItem.item_id,
                  },
                  update: {
                    $set: {
                      status: "closed",
                      "line_items.$.received_quantity":
                        poLineItem.received_quantity,
                      "line_items.$.quantity": poLineItem.quantity,
                    },
                  },
                },
              });
            } else {
              logger.info(
                `Updating PO ${po._id} line items - not yet complete for item ${poLineItem.item_id}`
              );
              poUpdates.push({
                updateOne: {
                  filter: {
                    _id: po._id,
                    "line_items.item_id": poLineItem.item_id,
                  },
                  update: {
                    $set: {
                      "line_items.$.received_quantity":
                        poLineItem.received_quantity,
                      "line_items.$.quantity": poLineItem.quantity,
                    },
                  },
                },
              });
            }
          }
        }
      }

      // Execute PO updates if any
      if (poUpdates.length > 0) {
        logger.info(`Executing ${poUpdates.length} PO updates`);
        try {
          const result = await PurchaseOrder.bulkWrite(poUpdates);
          logger.info("PO updates completed:", {
            matchedCount: result.matchedCount,
            modifiedCount: result.modifiedCount,
            upsertedCount: result.upsertedCount,
          });
        } catch (error) {
          logger.error("Error updating POs:", error);
          throw error;
        }
      } else {
        logger.info("No PO updates required");
      }

      // Get the latest affected PO for reference
      const latestPO = purchaseOrders.length > 0 ? purchaseOrders[0] : null;

      // Check if there's an existing bill with the same number
      const existingBill = await Bill.findOne({
        bill_number: data.bill_number,
        vendor_id: vendor._id,
      }).lean();

      if (existingBill) {
        logger.info(`Found existing bill: ${existingBill._id}`);
      }

      // Enhance line items with Zoho item_ids
      const enhancedLineItems = await Promise.all(
        data.line_items.map(async (item) => {
          // Fetch the product to get its Zoho item_id
          const productItem = await ProductItem.findById(item.product_id);

          // Validate product exists
          if (!productItem) {
            throw new Error(`Product not found with ID: ${item.product_id}`);
          }

          // Validate Zoho item_id exists
          if (!productItem.item_id) {
            logger.warn(`Zoho item_id missing for product: ${item.product_id}`);
            throw new Error(
              `Zoho item_id is required but missing for product: ${item.product_id}`
            );
          }

          logger.info(
            `Found product with Zoho item_id: ${productItem.item_id}`
          );

          // Return enhanced line item with Zoho item_id
          return {
            ...item,
            zoho_item_id: productItem.item_id,
          };
        })
      );

      console.log("Enhanced Line Items:", {
        enhancedLineItems: enhancedLineItems,
      });

      // Process the enhanced line items
      const processedLineItems = await this.processLineItems(
        enhancedLineItems,
        latestPO
      );

      // Get next sequence number for purchase_receive_id
      const purchaseReceiveId = await getNextSequence("purchase_receive", "PR");
      logger.info(`Generated purchase_receive_id: ${purchaseReceiveId}`);

      logger.info("Processed line items:", { items: processedLineItems });

      // Create the purchase receive record
      const purchaseReceive = new PurchaseReceive({
        ...data,
        purchase_receive_id: purchaseReceiveId,
        po_id: latestPO?._id,
        po_mapping_status: latestPO ? "mapped" : "no_po_available",
        bill_id: existingBill ? existingBill._id : null, // Set bill_id only if it exists
        status: data.status || "pending",
        line_items: processedLineItems,
        vendor_credit_flag: processedLineItems.some(
          (item) => item.deficit_qty > 0 || item.rejected_qty > 0
        ),
      });

      // Save using a session for atomicity
      const session = await PurchaseReceive.startSession();
      let savedPurchaseReceive: IPurchaseReceive = purchaseReceive;

      try {
        await session.withTransaction(async () => {
          savedPurchaseReceive = await purchaseReceive.save({ session });


          // We don't need to create a new bill, only log if we found an existing one
          if (existingBill && data.bill_number) {
            logger.info(
              `Associated Purchase Receive with existing Bill ID: ${existingBill._id}`
            );
          } else if (data.bill_number) {
            logger.info(
              `No existing bill found for bill number: ${data.bill_number}. No bill association created.`
            );
          }
        });
      } finally {
        await session.endSession();
      }

      try {
        if (
          savedPurchaseReceive.line_items.some((li) => (li.rejected_qty || 0) > 0)
        ) {
          await this.createVendorCreditForRejections(
            savedPurchaseReceive,
            latestPO,
            vendor.contact_id
          );
        }
      } catch (err) {
        logger.error("Post-commit vendor credit creation failed:", err);
        await PurchaseReceive.findByIdAndUpdate(savedPurchaseReceive._id, {
          vendor_credit_status: "failed",
        });
      }

      return savedPurchaseReceive;
    } catch (error) {
      logger.error("Error creating purchase receive:", error);
      throw error;
    }
  }

  private async processLineItems(
    lineItems: Array<{
      product_id: string;
      received_qty: number;
      rejected_qty: number;
      zoho_item_id?: string;
    }>,
    po: IPurchaseOrder | null
  ) {
    return await Promise.all(
      lineItems.map(async (item) => {
        logger.info(
          `Processing line item for product_id: ${item.product_id}, received_qty: ${item.received_qty}, rejected_qty: ${item.rejected_qty}`
        );
        logger.info(po ? `PO found: ${po._id}` : "No PO found");
        // Find matching PO line item using product_id
        const poItem = po?.line_items?.find((poLineItem: any) => {
          logger.info(
            `Checking PO item with product_id: ${poLineItem.item_id} against item.product_id: ${item.zoho_item_id}`
          );
          return (
            item.zoho_item_id !== undefined &&
            poLineItem.item_id.toString() === item.zoho_item_id.toString()
          );
        });

        if (poItem) {
          logger.info(
            `Found matching PO item for product_id: ${item.product_id}`
          );
        } else {
          logger.warn(
            `No matching PO item found for product_id: ${item.product_id}`
          );
        }

        const product = await this.productItemService.getProductItemById(
          item.product_id
        );

        if (!product) {
          throw new Error(`Product not found: ${item.product_id}`);
        }

        // Double-check Zoho item_id if not provided in enhanced line item
        const zohoItemId = item.zoho_item_id || product.item_id;
        if (!zohoItemId) {
          logger.warn(`Zoho item_id missing for product: ${item.product_id}`);
        }

        const actualQty = item.received_qty - item.rejected_qty;
        let surplusQty = 0;
        let deficitQty = 0;
        let status = "perfect";

        // Compare with PO quantity if a PO item was found
        if (poItem) {
          if (actualQty > poItem.quantity) {
            surplusQty = actualQty - poItem.quantity;
            status = "surplus";
          } else if (actualQty < poItem.quantity) {
            deficitQty = poItem.quantity - actualQty;
            status = "deficit";
          }
        }

        return {
          product_id: item.product_id,
          received_qty: item.received_qty,
          rejected_qty: item.rejected_qty,
          product_name: product.name,
          item_id: zohoItemId, // Include Zoho item_id
          surplus_qty: surplusQty,
          deficit_qty: deficitQty,
          status,
        };
      })
    );
  }

  private async createVendorCreditForRejections(
    purchaseReceive: IPurchaseReceive,
    po: IPurchaseOrder | null,
    vendorContactId: string
  ): Promise<void> {
    try {
      // Collect rejected items
      const rejectedItems = purchaseReceive.line_items.filter(
        (item) => (item.rejected_qty || 0) > 0
      );

      if (!rejectedItems.length) {
        logger.info("No rejected items found; skipping vendor credit creation.");
        return;
      }

      const itemMappings = rejectedItems.map((item) => {
        let rate = 0;
        if (po && Array.isArray((po as any).line_items)) {
          const poItem = (po as any).line_items.find(
            (li: any) =>
              li.product_id?.toString?.() === item.product_id.toString?.() ||
              li.item_id?.toString?.() === (item as any).item_id?.toString?.()
          );
          rate = poItem?.rate || 0;
        }

        return {
          item_id: item.product_id?.toString?.() || "",
          quantity: item.rejected_qty,
          rate,
        };
      });

      const vendorCreditData = {
        vendor_id: vendorContactId,
        reference_number: `VCN-${purchaseReceive.bill_number || purchaseReceive.purchase_receive_id}`,
        purchase_bill_reference: purchaseReceive.bill_number,
        date: new Date(purchaseReceive.date).toISOString().split("T")[0],
        line_items: itemMappings,
      } as const;

      await this.vendorCreditService.createVendorCredit(vendorCreditData as any);

      await PurchaseReceive.findByIdAndUpdate(purchaseReceive._id, {
        vendor_credit_status: "completed",
      });
    } catch (error) {
      logger.error("Failed to create vendor credit for rejections:", error);
      throw error;
    }
  }

  private async createVendorCredit(
    purchaseReceive: IPurchaseReceive,
    po: IPurchaseOrder,
    vendorContactId: string
  ): Promise<void> {
    try {
      logger.info("Starting vendor credit creation:", {
        purchase_receive_id: purchaseReceive._id,
        po_number: po.purchaseorder_number,
      });

      // Filter items with deficit quantity
      const deficitItems = purchaseReceive.line_items.filter(
        (item) => item.deficit_qty > 0
      );

      if (deficitItems.length === 0) {
        logger.info("No deficit items found, skipping vendor credit creation");
        return;
      }

      // Get product mappings for all deficit items
      const itemMappings = await Promise.all(
        deficitItems.map(async (item) => {
          const product = await ProductItem.findById(item.product_id).lean();
          if (!product?.item_id) {
            throw new Error(
              `No Zoho mapping found for product: ${item.product_id}`
            );
          }
          return {
            ...item,
            zoho_item_id: product.item_id,
          };
        })
      );
      logger.info("Deficit items mapped to Zoho IDs:", itemMappings);
      const vendorCreditData = {
        vendor_id: vendorContactId,
        reference_number: `VCN-${purchaseReceive.bill_number}`,
        // Convert Date to ISO string and take only the date part
        date: new Date(purchaseReceive.date).toISOString().split("T")[0],
        line_items: itemMappings.map((item) => ({
          item_id: item.zoho_item_id,
          quantity: item.deficit_qty,
          rate:
            po.line_items.find(
              (poItem: any) => poItem.item_id === item.zoho_item_id
            )?.rate || 0,
        })),
      };

      await this.vendorCreditService.createVendorCredit(vendorCreditData);

      // Update purchase receive status
      await PurchaseReceive.findByIdAndUpdate(purchaseReceive._id, {
        vendor_credit_status: "created",
      });
    } catch (error) {
      logger.error("Failed to create vendor credit:", error);
      throw error;
    }
  }

  private async createLocalVendorCredit(
    purchaseReceive: IPurchaseReceive,
    po: IPurchaseOrder,
    vendor: IVendor,
    session: any
  ): Promise<void> {
    try {
      logger.info("Starting vendor credit creation:", {
        purchase_receive_id: purchaseReceive._id,
        po_number: po.purchaseorder_number,
      });

      // Filter items with deficit quantity
      const deficitItems = purchaseReceive.line_items.filter(
        (item) => item.deficit_qty > 0
      );

      if (deficitItems.length === 0) {
        logger.info("No deficit items found, skipping vendor credit creation");
        return;
      }

      // Calculate total credit amount based on PO rates
      let totalCreditAmount = 0;
      const creditLineItems = [];

      for (const item of deficitItems) {
        const poItem = po.line_items.find(
          (poLineItem: any) =>
            poLineItem.product_id.toString() === item.product_id.toString()
        );

        const rate = poItem?.rate || 0;
        const creditAmount = item.deficit_qty * rate;
        totalCreditAmount += creditAmount;

        creditLineItems.push({
          product_id: item.product_id,
          quantity: item.deficit_qty,
          rate: rate,
          amount: creditAmount,
        });
      }

      // Create a new vendor credit record
      const vendorCredit = new VendorCredit({
        vendor_credit_number: `VCN-${purchaseReceive.purchase_receive_id}`,
        vendor_id: vendor._id,
        reference_number: `Credit for ${purchaseReceive.bill_number}`,
        purchase_receive_id: purchaseReceive._id,
        po_id: po._id,
        date: new Date(purchaseReceive.date),
        status: "active",
        total: totalCreditAmount,
        line_items: creditLineItems,
        created_time: new Date(),
        last_modified_time: new Date(),
      });

      await vendorCredit.save({ session });

      // Update purchase receive status
      await PurchaseReceive.findByIdAndUpdate(
        purchaseReceive._id,
        { vendor_credit_status: "completed" },
        { session }
      );

      logger.info("Vendor credit created successfully:", {
        vendor_credit_id: vendorCredit._id,
        total: totalCreditAmount,
      });
    } catch (error) {
      logger.error("Failed to create vendor credit:", error);
      throw error;
    }
  }

  async getPurchaseReceivesWithPagination(
    page: number = 1,
    limit: number = 10,
    search?: string
  ) {
    try {
      const skip = (page - 1) * limit;

      const searchQuery = search
        ? {
            $or: [
              { bill_number: { $regex: search, $options: "i" } },
              { shipping_company: { $regex: search, $options: "i" } },
              { tracking_number: { $regex: search, $options: "i" } },
            ],
          }
        : {};

      const [receives, total] = await Promise.all([
        PurchaseReceive.find(searchQuery)
          .populate("vendor_id", "contact_name company_name")
          .populate("po_id", "purchaseorder_number")
          .sort({ date: -1 })
          .skip(skip)
          .limit(limit),
        PurchaseReceive.countDocuments(searchQuery),
      ]);

      const formattedData = receives.map((receive) => {
        // Calculate accepted and rejected quantities
        const totalItems = receive.line_items.reduce(
          (sum, item) => sum + item.received_qty,
          0
        );
        const acceptedItems = receive.line_items.reduce(
          (sum, item) => sum + (item.received_qty - item.rejected_qty),
          0
        );
        const rejectedItems = receive.line_items.reduce(
          (sum, item) => sum + item.rejected_qty,
          0
        );

        return {
          id: receive._id,
          purchase_receive_id: receive.purchase_receive_id, // Include the sequence number
          date: receive.date,
          bill_number: receive.bill_number,
          vendor_name:
            typeof receive.vendor_id === "object" &&
            receive.vendor_id !== null &&
            "contact_name" in receive.vendor_id
              ? (receive.vendor_id as any).contact_name
              : "Unknown Vendor",
          po_number:
            typeof receive.po_id === "object" &&
            receive.po_id !== null &&
            "purchaseorder_number" in receive.po_id
              ? (receive.po_id as any).purchaseorder_number
              : "No PO",
          status: receive.status,
          packages_count: receive.packages_count,
          // Added new fields
          total_items: totalItems,
          accepted_items: acceptedItems,
          rejected_items: rejectedItems,
        };
      });

      return {
        data: formattedData,
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      };
    } catch (error) {
      logger.error("Error fetching paginated purchase receives:", error);
      throw error;
    }
  }

  async getPurchaseReceiveById(id: string): Promise<IPurchaseReceive | null> {
    try {
      const purchaseReceive = await PurchaseReceive.findById(id)
        .populate("vendor_id", "contact_name company_name")
        .populate("po_id", "purchaseorder_number")
        .populate("line_items.product_id", "name sku");
      return purchaseReceive;
    } catch (error) {
      logger.error("Error fetching purchase receive by ID:", error);
      throw error;
    }
    return null;
  }

  async findByVendorBillNumber(vendorBillNumber: string, vendorId?: string) {
    try {
      logger.info(
        `Finding purchase receives by bill number: ${vendorBillNumber}${
          vendorId ? ` and vendor ID: ${vendorId}` : ""
        }`
      );

      // Build the query object
      const query: any = { bill_number: vendorBillNumber };
      // Add vendor_id to query if provided
      if (vendorId) {
        query.vendor_id = vendorId;
      }

      // Use the same populate options as getPurchaseReceiveById
      const purchaseReceives = await PurchaseReceive.find(query)
        .populate("vendor_id", "contact_name company_name")
        .populate("po_id", "purchaseorder_number line_items status total")
        .populate("line_items.product_id", "name sku")
        .lean();

      if (!purchaseReceives.length) {
        logger.info(
          `No purchase receives found for bill number: ${vendorBillNumber}${
            vendorId ? ` and vendor ID: ${vendorId}` : ""
          }`
        );
      }

      // Return the documents directly without formatting
      return purchaseReceives;
    } catch (error) {
      logger.error(
        `Error finding purchase receives by bill number: ${vendorBillNumber}${
          vendorId ? ` and vendor ID: ${vendorId}` : ""
        }`,
        error
      );
      throw error;
    }
  }
}
