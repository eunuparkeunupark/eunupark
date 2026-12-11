// Pixel positions from the design spec (1920×1080 canvas).
export const STAGE_W = 1920, STAGE_H = 1080;
export const TILE_X = [67.46, 246.87, 432.05, 611.46, 793.78, 973.19, 1158.37, 1337.78, 1512.87, 1692.28];
export const TILE_Y = [27.68, 201.66, 379.33, 553.31, 725.31, 899.29];
export const SLOT_X = [640.12, 737.25, 832.13, 928.28, 1023.05].map((x) => x - 630.18);
// interior 3×3 cells, relative to the white panel (index 4 = center)
const CX = [67.7, 386.97, 706.76], CY = [53.21, 359.65, 668.28];
export const CELL_POS = Array.from({ length: 9 }, (_, i) => [CX[i % 3], CY[Math.floor(i / 3)]] as const);
/** border cells in reading order (skipping the center) → work slot index 0..7 */
export const BORDER_CELLS = [0, 1, 2, 3, 5, 6, 7, 8];
