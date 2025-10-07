import { PrintArea } from "../types/productGrid.type";

/**
 * DTO for creating a new grid
 */
export interface CreateProductGridDto {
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
}

/**
 * DTO for updating an existing grid
 */
export interface UpdateProductGridDto {
  front_gridline?: string;
  back_gridline?: string;
  sleeve_gridline?: string;
  width?: number;
  height?: number;
  top?: number;
  left?: number;
  gridX?: number;
  gridY?: number;
  print_configurations?: PrintArea[];
}
