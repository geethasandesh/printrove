import {
  CreateProductGridDto,
  UpdateProductGridDto,
} from "../../dto/productGrid.dto";
import ProductGridModel, { IProductGrid } from "../../models/ProductGrid.model";

export class ProductGridService {
  static async getAll(): Promise<IProductGrid[]> {
    return await ProductGridModel.find();
  }

  static async getById(id: string): Promise<IProductGrid | null> {
    return await ProductGridModel.findById(id);
  }

  static async create(data: CreateProductGridDto): Promise<IProductGrid> {
    const exists = await ProductGridModel.findOne({
      productType: data.productType,
    });
    if (exists) throw new Error("Grid for this product type already exists");

    const grid = new ProductGridModel({
      ...data,
      key: `${data.productType}-grid`,
    });

    return await grid.save();
  }

  static async updateById(
    id: string,
    newData: UpdateProductGridDto
  ): Promise<IProductGrid | null> {
    const existing = await ProductGridModel.findById(id);
    if (!existing) return null;

    const updatedData = {
      ...existing.toObject(),
      ...newData,
      key: `${existing.productType}-grid`,
    };

    return await ProductGridModel.findByIdAndUpdate(id, updatedData, {
      new: true,
    });
  }

  static async deleteById(id: string): Promise<boolean> {
    const result = await ProductGridModel.deleteOne({ _id: id });
    return result.deletedCount === 1;
  }
}
