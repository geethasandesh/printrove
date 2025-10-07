import mongoose from "mongoose";

const SequenceSchema = new mongoose.Schema({
  _id: String,
  value: Number,
});

const Sequence = mongoose.model("Sequence", SequenceSchema);

export async function getNextSequence(
  name: string,
  prefix: string
): Promise<string> {
  const sequence = await Sequence.findByIdAndUpdate(
    name,
    { $inc: { value: 1 } },
    { new: true, upsert: true }
  );

  if (!sequence || typeof sequence.value !== "number") {
    throw new Error("Failed to generate sequence value");
  }
  return `${prefix}${sequence.value.toString().padStart(6, "0")}`;
}
