import mongoose from "mongoose";

// Define a schema for counter collection
const counterSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.model("Counter", counterSchema);

/**
 * Generate a sequential ID with a custom prefix and padding
 * @param name Counter name
 * @param prefix Prefix for the ID
 * @param padding Number of digits to pad
 * @returns Sequential ID string
 */
export const generateSequentialId = async (
  name: string,
  prefix: string,
  padding: number = 4
): Promise<string> => {
  try {
    // Find and increment the counter, or create if it doesn't exist
    const counter = await Counter.findOneAndUpdate(
      { name },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );

    // Pad the number with leading zeros
    const paddedNumber = counter.seq.toString().padStart(padding, "0");

    // Return the formatted ID
    return `${prefix}${paddedNumber}`;
  } catch (error) {
    console.error(`Error generating sequential ID for ${name}:`, error);
    throw error;
  }
};
