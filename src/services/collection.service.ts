import mongoose from "mongoose";
import Collection, { ICollection } from "../models/collection.model";
import { eventBus } from "../eventBus";

interface CollectionWithProductCount extends ICollection {
  productCount: number;
}

interface AssociatedProduct {
  _id: string;
  title: string;
  status: string;
  thumbnailImage?: string;
}

/**
 * Service to handle collection operations
 */
export class CollectionService {
  /**
   * Creates a new collection
   * @param collectionData - Data for creating the collection
   * @returns The created collection document
   */
  static async create(
    collectionData: Partial<ICollection>
  ): Promise<ICollection> {
    this.validateCollectionData(collectionData);

    // Check for duplicate names
    const existingCollection = await Collection.findOne({
      name: collectionData.name,
    });
    if (existingCollection) {
      throw new Error(
        `Collection with name "${collectionData.name}" already exists`
      );
    }

    const collection = await Collection.create(collectionData);

    // Emit event for collection creation
    eventBus.emit("collection.created", { collectionId: collection._id });

    return collection;
  }

  /**
   * Retrieves a paginated list of collections
   * @param page - Page number (1-based)
   * @param limit - Items per page
   * @param filter - Optional filter criteria
   * @returns Paginated collections with metadata
   */
  static async getAll(
    page: number = 1,
    limit: number = 10,
    filter: Record<string, any> = {}
  ): Promise<{
    data: CollectionWithProductCount[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const skip = (page - 1) * limit;

    // Get collections with product counts using aggregation
    const collections = await Collection.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: "products",
          let: { collectionId: { $toString: "$_id" } }, // Convert ObjectId to string
          pipeline: [
            {
              $match: {
                $expr: {
                  $in: ["$$collectionId", "$collections"], // Match against collections array
                },
              },
            },
            {
              $count: "count",
            },
          ],
          as: "productData",
        },
      },
      {
        $addFields: {
          productCount: {
            $ifNull: [{ $arrayElemAt: ["$productData.count", 0] }, 0],
          },
        },
      },
      {
        $project: {
          _id: 1,
          name: 1,
          type: 1,
          description: 1,
          createdAt: 1,
          updatedAt: 1,
          productCount: 1,
        },
      },
      {
        $sort: { createdAt: -1 },
      },
      {
        $skip: skip,
      },
      {
        $limit: limit,
      },
    ]);

    const total = await Collection.countDocuments(filter);

    return {
      data: collections,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Retrieves a collection by its ID
   * @param id - Collection ID
   * @returns Collection document or null if not found
   */
  static async getById(
    id: string
  ): Promise<
    (ICollection & { associatedProducts?: AssociatedProduct[] }) | null
  > {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid collection ID format");
    }

    // Use aggregation to get collection with associated products
    const [collection] = await Collection.aggregate([
      {
        $match: { _id: new mongoose.Types.ObjectId(id) },
      },
      {
        $lookup: {
          from: "products",
          let: { collectionId: { $toString: "$_id" } },
          pipeline: [
            {
              $match: {
                $expr: {
                  $in: ["$$collectionId", "$collections"],
                },
              },
            },
            {
              $project: {
                _id: 1,
                title: 1,
                status: 1,
                thumbnailImage: 1,
              },
            },
          ],
          as: "associatedProducts",
        },
      },
    ]);

    return collection;
  }

  /**
   * Updates an existing collection
   * @param id - Collection ID
   * @param updateData - Data to update
   * @returns Updated collection document
   */
  static async update(
    id: string,
    updateData: Partial<ICollection>
  ): Promise<ICollection | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid collection ID format");
    }

    // Check if collection exists
    const collection = await Collection.findById(id);
    if (!collection) {
      throw new Error("Collection not found");
    }

    // Check for name uniqueness if name is being updated
    if (updateData.name && updateData.name !== collection.name) {
      const duplicateCollection = await Collection.findOne({
        name: updateData.name,
        _id: { $ne: id }, // Exclude current collection
      });

      if (duplicateCollection) {
        throw new Error(
          `Collection with name "${updateData.name}" already exists`
        );
      }
    }

    const updatedCollection = await Collection.findByIdAndUpdate(
      id,
      updateData,
      {
        new: true,
        runValidators: true,
      }
    );

    // Emit update event
    if (updatedCollection) {
      eventBus.emit("collection.updated", {
        collectionId: updatedCollection._id,
        updates: updateData,
      });
    }

    return updatedCollection;
  }

  /**
   * Deletes a collection
   * @param id - Collection ID
   * @returns true if deleted, false if not found
   */
  static async delete(id: string): Promise<boolean> {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid collection ID format");
    }

    const result = await Collection.findByIdAndDelete(id);

    if (result) {
      // Emit delete event
      eventBus.emit("collection.deleted", { collectionId: id });
      return true;
    }

    return false;
  }

  /**
   * Searches collections by name
   * @param query - Search query
   * @param page - Page number
   * @param limit - Items per page
   * @returns Matching collections with pagination
   */
  static async search(
    query: string,
    page: number = 1,
    limit: number = 10
  ): Promise<{
    data: ICollection[];
    total: number;
    page: number;
    limit: number;
    pages: number;
  }> {
    const searchRegex = new RegExp(query, "i");
    const filter = { name: searchRegex };

    return this.getAll(page, limit, filter);
  }

  /**
   * Validates collection data
   * @param collectionData - Data to validate
   */
  private static validateCollectionData(
    collectionData: Partial<ICollection>
  ): void {
    if (
      !collectionData.name ||
      typeof collectionData.name !== "string" ||
      !collectionData.name.trim()
    ) {
      throw new Error("Collection name is required");
    }
  }
}
