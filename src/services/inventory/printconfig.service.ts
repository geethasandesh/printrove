import mongoose from "mongoose";
import PrintConfig, { IPrintConfig } from "../../models/printConfig.model";
import Product from "../../models/product.model";
import { s3Service } from "../s3.service";

// Define an interface for the associated products we'll return
interface AssociatedProduct {
  id: string;
  title: string;
  image: string; // This will be a signed URL
  status: string;
}

// Enhanced PrintConfig with associated products
interface EnhancedPrintConfig extends IPrintConfig {
  associatedProducts: AssociatedProduct[];
}

export class PrintConfigService {
  static async getAll(
    page = 1,
    limit = 10
  ): Promise<{ data: IPrintConfig[]; total: number }> {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      PrintConfig.find().skip(skip).limit(limit),
      PrintConfig.countDocuments(),
    ]);
    return { data, total };
  }

  static async getById(id: string): Promise<(any & { _id: any }) | null> {
    if (!mongoose.Types.ObjectId.isValid(id))
      throw new Error("Invalid ID format");

    // Get the print config
    const printConfig = await PrintConfig.findById(id);

    if (!printConfig) return null;

    // Find products that use this print config
    const products = await Product.find({
      printTypes: id,
      isDeleted: false,
    })
      .select("_id title status thumbnails mockImages")
      .lean();

    // Create the associated products array with signed images
    const associatedProducts: AssociatedProduct[] = await Promise.all(
      products.map(async (product) => {
        // Get either a thumbnail or mockup image, preferring thumbnails
        const imageKey =
          product.thumbnails && product.thumbnails.length > 0
            ? product.thumbnails[0].key
            : product.mockImages && product.mockImages.length > 0
            ? product.mockImages[0].key
            : null;

        // Generate a signed URL if we have an image
        let signedUrl = "";
        if (imageKey) {
          try {
            signedUrl = (await s3Service.generatePreSignedUrl(imageKey)) || "";
          } catch (error) {
            console.error(`Failed to sign URL for image ${imageKey}:`, error);
          }
        }

        return {
          id: product._id.toString(),
          title: product.title || "Untitled Product",
          image: signedUrl,
          status: product.status || "inactive",
        };
      })
    );

    // Return the enhanced print config with associated products
    return {
      ...printConfig.toObject(),
      associatedProducts,
    };
  }

  static async create(data: Partial<IPrintConfig>): Promise<IPrintConfig> {
    if (!data.name || typeof data.name !== "string") {
      throw new Error("PrintConfig name is required and must be a string");
    }

    // New behavior: options should be an array of plain string values
    // e.g. ["Left Sleeve", "Right Sleeve"]
    if (data.options && !Array.isArray(data.options)) {
      throw new Error("PrintConfig options must be an array of strings");
    }

    if (Array.isArray(data.options)) {
      const invalid = data.options.some((opt) => typeof opt !== "string");
      if (invalid) {
        throw new Error("Each option must be a string representing a value");
      }
    }

    const config = new PrintConfig({
      name: data.name,
      options: (data.options as any[]) || [],
      associatedProductIds: data.associatedProductIds || [],
    });

    return config.save();
  }

  static async update(
    id: string,
    data: Partial<IPrintConfig>
  ): Promise<IPrintConfig | null> {
    if (!mongoose.Types.ObjectId.isValid(id))
      throw new Error("Invalid ID format");

    if (data.name && typeof data.name !== "string") {
      throw new Error("PrintConfig name must be a string");
    }

    // Validate options shape if provided. New behavior: options must be array of strings
    if (data.options !== undefined) {
      if (!Array.isArray(data.options)) {
        throw new Error("PrintConfig options must be an array of strings");
      }
      const invalid = (data.options as any[]).some(
        (opt) => typeof opt !== "string"
      );
      if (invalid) {
        throw new Error("Each option must be a string representing a value");
      }
    }

    return PrintConfig.findByIdAndUpdate(id, data, { new: true });
  }

  static async delete(id: string): Promise<IPrintConfig | null> {
    if (!mongoose.Types.ObjectId.isValid(id))
      throw new Error("Invalid ID format");
    return PrintConfig.findByIdAndDelete(id);
  }
}
