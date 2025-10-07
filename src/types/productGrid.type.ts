// types/productGrid.type.ts

export type PrintArea = "front" | "back" | "sleeve";

export interface GridLine {
  productType: string;
  front_gridline: string;
  back_gridline: string;
  sleeve_gridline: string;
  width: number;
  height: number;
  top: number;
  left: number;
  gridX: number;
  gridY: number;
  print_configurations: PrintArea[];
  key: string;
}
