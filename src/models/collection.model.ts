import mongoose, { Schema, Document } from "mongoose";

export enum CollectionType {
  LISTED = "LISTED",
  UNLISTED = "UNLISTED",
}

export interface ICollection extends Document {
  name: string;
  type: CollectionType;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CollectionSchema: Schema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    type: {
      type: String,
      enum: Object.values(CollectionType),
      default: CollectionType.LISTED,
      required: true,
    },
    description: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model<ICollection>("Collection", CollectionSchema);
