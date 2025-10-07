// Service for barcode and PDF generation
import bwipjs from "bwip-js";
import PDFDocument from "pdfkit";

// Minimal options for barcode generation
export interface BarcodeOptions {
  bcid?: string; // Barcode type (default 'code128')
  scale?: number; // Size multiplier (default 3)
  height?: number; // Bar height mm (default 10)
  includetext?: boolean; // Show text (default false)
  textxalign?: "center" | "left" | "right"; // Text alignment (default 'center')
}

// PDF and barcode settings
export interface PDFOptions {
  pdf?: PDFKit.PDFDocumentOptions; // PDF layout options
  barcode?: BarcodeOptions; // Forwarded to PNG generator
}

// Item to render
export interface Item {
  name: string; // Title above barcode
  code: string; // Text to encode
}

// Generate a PNG buffer from a code string
export async function generateBarcodePNG(
  code: string,
  options: BarcodeOptions = {}
): Promise<Buffer> {
  if (!code) throw new Error("Missing code");
  const {
    bcid = "code128",
    scale = 3,
    height = 10,
    includetext = false,
    textxalign = "center",
  } = options;
  return bwipjs.toBuffer({
    bcid,
    text: code,
    scale,
    height,
    includetext,
    textxalign,
  });
}

// Generate a PDF buffer containing barcodes for each item
export async function generateBarcodePDF(
  items: Item[],
  options: PDFOptions = {}
): Promise<Buffer> {
  if (!items.length) throw new Error("No items provided");
  const doc = new PDFDocument({ autoFirstPage: false, ...options.pdf });
  const buffers: Buffer[] = [];
  doc.on("data", (c: Buffer) => buffers.push(c));
  const finished = new Promise<Buffer>((r) =>
    doc.on("end", () => r(Buffer.concat(buffers)))
  );

  for (const { name, code } of items) {
    doc.addPage();
    doc.fontSize(14).text(name, { align: "center" });
    const png = await generateBarcodePNG(code, options.barcode);
    doc.image(png, { fit: [300, 100], align: "center", valign: "center" });
    doc.moveDown().fontSize(12).text(code, { align: "center" });
  }

  doc.end();
  return finished;
}
