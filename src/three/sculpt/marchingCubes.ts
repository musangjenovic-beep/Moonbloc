import * as THREE from 'three';
import type { SdfGridResult } from './sdfEngine';

// Standard Paul Bourke Marching Cubes lookup tables (256 cube configs)
// prettier-ignore
const EDGE_TABLE = new Int32Array([
  0x0, 0x109, 0x203, 0x30a, 0x406, 0x50f, 0x605, 0x70c,
  0x80c, 0x905, 0xa0f, 0xb06, 0xc0a, 0xd03, 0xe09, 0xf00,
  0x190, 0x99, 0x393, 0x29a, 0x596, 0x49f, 0x795, 0x69c,
  0x99c, 0x895, 0xb9f, 0xa96, 0xd9a, 0xc93, 0xf99, 0xe90,
  0x230, 0x339, 0x33, 0x13a, 0x636, 0x73f, 0x435, 0x53c,
  0xa3c, 0xb35, 0x83f, 0x936, 0xe3a, 0xf33, 0xc39, 0xd30,
  0x3a0, 0x2a9, 0x1a3, 0xaa, 0x7a6, 0x6af, 0x5a5, 0x4ac,
  0xbac, 0xaa5, 0x9af, 0x8a6, 0xfaa, 0xea3, 0xda9, 0xca0,
  0x460, 0x569, 0x663, 0x76a, 0x66, 0x16f, 0x265, 0x36c,
  0xc6c, 0xd65, 0xe6f, 0xf66, 0x86a, 0x963, 0xa69, 0xb60,
  0x5f0, 0x4f9, 0x7f3, 0x6fa, 0x1f6, 0xff, 0x3f5, 0x2fc,
  0xdfc, 0xcf5, 0xfff, 0xef6, 0x9fa, 0x8f3, 0xbf9, 0xaf0,
  0x650, 0x759, 0x453, 0x55a, 0x256, 0x35f, 0x55, 0x15c,
  0xe5c, 0xf55, 0xc5f, 0xd56, 0xa5a, 0xb53, 0x859, 0x950,
  0x7c0, 0x6c9, 0x5c3, 0x4ca, 0x3c6, 0x2cf, 0x1c5, 0xcc,
  0xfcc, 0xec5, 0xdcf, 0xcc6, 0xbca, 0xac3, 0x9c9, 0x8c0,
  0x8c0, 0x9c9, 0xac3, 0xbca, 0xcc6, 0xdcf, 0xec5, 0xfcc,
  0xcc, 0x1c5, 0x2cf, 0x3c6, 0x4ca, 0x5c3, 0x6c9, 0x7c0,
  0x950, 0x859, 0xb53, 0xa5a, 0xd56, 0xc5f, 0xf55, 0xe5c,
  0x15c, 0x55, 0x35f, 0x256, 0x55a, 0x453, 0x759, 0x650,
  0xaf0, 0xbf9, 0x8f3, 0x9fa, 0xef6, 0xfff, 0xcf5, 0xdfc,
  0x2fc, 0x3f5, 0xff, 0x1f6, 0x6fa, 0x7f3, 0x4f9, 0x5f0,
  0xb60, 0xa69, 0x963, 0x86a, 0xf66, 0xe6f, 0xd65, 0xc6c,
  0x36c, 0x265, 0x16f, 0x66, 0x76a, 0x663, 0x569, 0x460,
  0xca0, 0xda9, 0xea3, 0xfaa, 0x8a6, 0x9af, 0xaa5, 0xbac,
  0x4ac, 0x5a5, 0x6af, 0x7a6, 0xaa, 0x1a3, 0x2a9, 0x3a0,
  0xd30, 0xc39, 0xf33, 0xe3a, 0x936, 0x83f, 0xb35, 0xa3c,
  0x53c, 0x435, 0x73f, 0x636, 0x13a, 0x33, 0x339, 0x230,
  0xe90, 0xf99, 0xc93, 0xd9a, 0xa96, 0xb9f, 0x895, 0x99c,
  0x69c, 0x795, 0x49f, 0x596, 0x29a, 0x393, 0x99, 0x190,
  0xf00, 0xe09, 0xd03, 0xc0a, 0xb06, 0xa0f, 0x905, 0x80c,
  0x70c, 0x605, 0x50f, 0x406, 0x30a, 0x203, 0x109, 0x0,
]);

// prettier-ignore
const TRI_TABLE: number[][] = [
  [-1],
  [0, 8, 3, -1],
  [0, 1, 9, -1],
  [1, 8, 3, 9, 8, 1, -1],
  [1, 2, 10, -1],
  [0, 8, 3, 1, 2, 10, -1],
  [9, 2, 10, 0, 2, 9, -1],
  [2, 8, 3, 2, 10, 8, 10, 9, 8, -1],
  [3, 11, 2, -1],
  [0, 11, 2, 8, 11, 0, -1],
  [1, 9, 0, 2, 3, 11, -1],
  [1, 11, 2, 1, 9, 11, 9, 8, 11, -1],
  [3, 10, 1, 11, 10, 3, -1],
  [0, 10, 1, 0, 8, 10, 8, 11, 10, -1],
  [3, 9, 0, 3, 11, 9, 11, 10, 9, -1],
  [9, 8, 10, 10, 8, 11, -1],
  [4, 7, 8, -1],
  [4, 3, 0, 7, 3, 4, -1],
  [0, 1, 9, 8, 4, 7, -1],
  [4, 1, 9, 4, 7, 1, 7, 3, 1, -1],
  [1, 2, 10, 8, 4, 7, -1],
  [3, 4, 7, 3, 0, 4, 1, 2, 10, -1],
  [9, 2, 10, 9, 0, 2, 8, 4, 7, -1],
  [2, 10, 9, 2, 9, 7, 2, 7, 3, 7, 9, 4, -1],
  [8, 4, 7, 3, 11, 2, -1],
  [11, 4, 7, 11, 2, 4, 2, 0, 4, -1],
  [9, 0, 1, 8, 4, 7, 2, 3, 11, -1],
  [4, 7, 11, 9, 4, 11, 9, 11, 2, 9, 2, 1, -1],
  [3, 10, 1, 3, 11, 10, 7, 8, 4, -1],
  [1, 11, 10, 1, 4, 11, 1, 0, 4, 7, 11, 4, -1],
  [4, 7, 8, 9, 0, 11, 9, 11, 10, 11, 0, 3, -1],
  [4, 7, 11, 4, 11, 9, 9, 11, 10, -1],
  [9, 5, 4, -1],
  [9, 5, 4, 0, 8, 3, -1],
  [0, 5, 4, 1, 5, 0, -1],
  [8, 5, 4, 8, 3, 5, 3, 1, 5, -1],
  [1, 2, 10, 9, 5, 4, -1],
  [3, 0, 8, 1, 2, 10, 4, 9, 5, -1],
  [5, 2, 10, 5, 4, 2, 4, 0, 2, -1],
  [2, 10, 5, 3, 2, 5, 3, 5, 4, 3, 4, 8, -1],
  [9, 5, 4, 2, 3, 11, -1],
  [0, 11, 2, 0, 8, 11, 4, 9, 5, -1],
  [0, 5, 4, 0, 1, 5, 2, 3, 11, -1],
  [2, 1, 5, 2, 5, 8, 2, 8, 11, 4, 8, 5, -1],
  [10, 3, 11, 10, 1, 3, 9, 5, 4, -1],
  [4, 9, 5, 0, 8, 1, 8, 10, 1, 8, 11, 10, -1],
  [5, 4, 0, 5, 0, 11, 5, 11, 10, 11, 0, 3, -1],
  [5, 4, 8, 5, 8, 10, 10, 8, 11, -1],
  [9, 7, 8, 5, 7, 9, -1],
  [9, 3, 0, 9, 5, 3, 5, 7, 3, -1],
  [0, 7, 8, 0, 1, 7, 1, 5, 7, -1],
  [1, 5, 3, 3, 5, 7, -1],
  [9, 7, 8, 9, 5, 7, 10, 1, 2, -1],
  [10, 1, 2, 9, 5, 0, 5, 3, 0, 5, 7, 3, -1],
  [8, 0, 2, 8, 2, 5, 8, 5, 7, 10, 5, 2, -1],
  [2, 10, 5, 2, 5, 3, 3, 5, 7, -1],
  [7, 9, 5, 7, 8, 9, 3, 11, 2, -1],
  [9, 5, 7, 9, 7, 2, 9, 2, 0, 2, 7, 11, -1],
  [2, 3, 11, 0, 1, 8, 1, 7, 8, 1, 5, 7, -1],
  [11, 2, 1, 11, 1, 7, 7, 1, 5, -1],
  [9, 5, 8, 8, 5, 7, 10, 1, 3, 10, 3, 11, -1],
  [5, 7, 0, 5, 0, 9, 7, 11, 0, 1, 0, 10, 11, 10, 0, -1],
  [11, 10, 0, 11, 0, 3, 10, 5, 0, 8, 0, 7, 5, 7, 0, -1],
  [11, 10, 5, 7, 11, 5, -1],
  [10, 6, 5, -1],
  [0, 8, 3, 5, 10, 6, -1],
  [9, 0, 1, 5, 10, 6, -1],
  [1, 8, 3, 1, 9, 8, 5, 10, 6, -1],
  [1, 6, 5, 2, 6, 1, -1],
  [1, 6, 5, 1, 2, 6, 3, 0, 8, -1],
  [9, 6, 5, 9, 0, 6, 0, 2, 6, -1],
  [5, 9, 8, 5, 8, 2, 5, 2, 6, 3, 2, 8, -1],
  [2, 3, 11, 10, 6, 5, -1],
  [11, 0, 8, 11, 2, 0, 10, 6, 5, -1],
  [0, 1, 9, 2, 3, 11, 5, 10, 6, -1],
  [5, 10, 6, 1, 9, 2, 9, 11, 2, 9, 8, 11, -1],
  [6, 3, 11, 6, 5, 3, 5, 1, 3, -1],
  [0, 8, 11, 0, 11, 5, 0, 5, 1, 5, 11, 6, -1],
  [3, 11, 6, 0, 3, 6, 0, 6, 5, 0, 5, 9, -1],
  [6, 5, 9, 6, 9, 11, 11, 9, 8, -1],
  [5, 10, 6, 4, 7, 8, -1],
  [4, 3, 0, 4, 7, 3, 6, 5, 10, -1],
  [1, 9, 0, 5, 10, 6, 8, 4, 7, -1],
  [10, 6, 5, 1, 9, 7, 1, 7, 3, 7, 9, 4, -1],
  [6, 1, 2, 6, 5, 1, 4, 7, 8, -1],
  [1, 2, 5, 5, 2, 6, 3, 0, 4, 3, 4, 7, -1],
  [8, 4, 7, 9, 0, 5, 0, 6, 5, 0, 2, 6, -1],
  [7, 3, 9, 7, 9, 4, 3, 2, 9, 5, 9, 6, 2, 6, 9, -1],
  [3, 11, 2, 7, 8, 4, 10, 6, 5, -1],
  [5, 10, 6, 4, 7, 2, 4, 2, 0, 2, 7, 11, -1],
  [0, 1, 9, 4, 7, 8, 2, 3, 11, 5, 10, 6, -1],
  [9, 2, 1, 9, 11, 2, 9, 4, 11, 7, 11, 4, 5, 10, 6, -1],
  [8, 4, 7, 3, 11, 5, 3, 5, 1, 5, 11, 6, -1],
  [5, 1, 11, 5, 11, 6, 1, 0, 11, 7, 11, 4, 0, 4, 11, -1],
  [0, 5, 9, 0, 6, 5, 0, 3, 6, 11, 6, 3, 8, 4, 7, -1],
  [6, 5, 9, 6, 9, 11, 4, 7, 9, 7, 11, 9, -1],
  [10, 4, 9, 6, 4, 10, -1],
  [4, 10, 6, 4, 9, 10, 0, 8, 3, -1],
  [10, 0, 1, 10, 6, 0, 6, 4, 0, -1],
  [8, 3, 1, 8, 1, 6, 8, 6, 4, 6, 1, 10, -1],
  [1, 4, 9, 1, 2, 4, 2, 6, 4, -1],
  [3, 0, 8, 1, 2, 9, 2, 4, 9, 2, 6, 4, -1],
  [0, 2, 4, 4, 2, 6, -1],
  [8, 3, 2, 8, 2, 4, 4, 2, 6, -1],
  [10, 4, 9, 10, 6, 4, 11, 2, 3, -1],
  [0, 8, 2, 2, 8, 11, 4, 9, 10, 4, 10, 6, -1],
  [3, 11, 2, 0, 1, 6, 0, 6, 4, 6, 1, 10, -1],
  [6, 4, 1, 6, 1, 10, 4, 8, 1, 2, 1, 11, 8, 11, 1, -1],
  [9, 6, 4, 9, 3, 6, 9, 1, 3, 11, 6, 3, -1],
  [8, 11, 1, 8, 1, 0, 11, 6, 1, 9, 1, 4, 6, 4, 1, -1],
  [3, 11, 6, 3, 6, 0, 0, 6, 4, -1],
  [6, 4, 8, 11, 6, 8, -1],
  [7, 10, 6, 7, 8, 10, 8, 9, 10, -1],
  [0, 7, 3, 0, 10, 7, 0, 9, 10, 6, 7, 10, -1],
  [10, 6, 7, 1, 10, 7, 1, 7, 8, 1, 8, 0, -1],
  [10, 6, 7, 10, 7, 1, 1, 7, 3, -1],
  [1, 2, 6, 1, 6, 8, 1, 8, 9, 8, 6, 7, -1],
  [2, 6, 9, 2, 9, 1, 6, 7, 9, 0, 9, 3, 7, 3, 9, -1],
  [7, 8, 0, 7, 0, 6, 6, 0, 2, -1],
  [7, 3, 2, 6, 7, 2, -1],
  [2, 3, 11, 10, 6, 8, 10, 8, 9, 8, 6, 7, -1],
  [2, 0, 7, 2, 7, 11, 0, 9, 7, 6, 7, 10, 9, 10, 7, -1],
  [1, 8, 0, 1, 7, 8, 1, 10, 7, 6, 7, 10, 2, 3, 11, -1],
  [11, 2, 1, 11, 1, 7, 10, 6, 1, 6, 7, 1, -1],
  [8, 9, 6, 8, 6, 7, 9, 1, 6, 11, 6, 3, 1, 3, 6, -1],
  [0, 9, 1, 11, 6, 7, -1],
  [7, 8, 0, 7, 0, 6, 3, 11, 0, 11, 6, 0, -1],
  [7, 11, 6, -1],
  [7, 6, 11, -1],
  [3, 0, 8, 11, 7, 6, -1],
  [0, 1, 9, 11, 7, 6, -1],
  [8, 1, 9, 8, 3, 1, 11, 7, 6, -1],
  [10, 1, 2, 6, 11, 7, -1],
  [1, 2, 10, 3, 0, 8, 6, 11, 7, -1],
  [2, 9, 0, 2, 10, 9, 6, 11, 7, -1],
  [6, 11, 7, 2, 10, 3, 10, 8, 3, 10, 9, 8, -1],
  [7, 2, 3, 6, 2, 7, -1],
  [7, 0, 8, 7, 6, 0, 6, 2, 0, -1],
  [2, 7, 6, 2, 3, 7, 0, 1, 9, -1],
  [1, 6, 2, 1, 8, 6, 1, 9, 8, 8, 7, 6, -1],
  [10, 7, 6, 10, 1, 7, 1, 3, 7, -1],
  [10, 7, 6, 1, 7, 10, 1, 8, 7, 1, 0, 8, -1],
  [0, 3, 7, 0, 7, 10, 0, 10, 9, 6, 10, 7, -1],
  [7, 6, 10, 7, 10, 8, 8, 10, 9, -1],
  [6, 8, 4, 11, 8, 6, -1],
  [3, 6, 11, 3, 0, 6, 0, 4, 6, -1],
  [8, 6, 11, 8, 4, 6, 9, 0, 1, -1],
  [9, 4, 6, 9, 6, 3, 9, 3, 1, 11, 3, 6, -1],
  [6, 8, 4, 6, 11, 8, 2, 10, 1, -1],
  [1, 2, 10, 3, 0, 11, 0, 6, 11, 0, 4, 6, -1],
  [4, 11, 8, 4, 6, 11, 0, 2, 9, 2, 10, 9, -1],
  [10, 9, 3, 10, 3, 2, 9, 4, 3, 11, 3, 6, 4, 6, 3, -1],
  [8, 2, 3, 8, 4, 2, 4, 6, 2, -1],
  [0, 4, 2, 4, 6, 2, -1],
  [1, 9, 0, 2, 3, 4, 2, 4, 6, 4, 3, 8, -1],
  [1, 9, 4, 1, 4, 2, 2, 4, 6, -1],
  [8, 1, 3, 8, 6, 1, 8, 4, 6, 6, 10, 1, -1],
  [10, 1, 0, 10, 0, 6, 6, 0, 4, -1],
  [4, 6, 3, 4, 3, 8, 6, 10, 3, 0, 3, 9, 10, 9, 3, -1],
  [10, 9, 4, 6, 10, 4, -1],
  [4, 9, 5, 7, 6, 11, -1],
  [0, 8, 3, 4, 9, 5, 11, 7, 6, -1],
  [5, 0, 1, 5, 4, 0, 7, 6, 11, -1],
  [11, 7, 6, 8, 3, 4, 3, 5, 4, 3, 1, 5, -1],
  [9, 5, 4, 10, 1, 2, 7, 6, 11, -1],
  [6, 11, 7, 1, 2, 10, 0, 8, 3, 4, 9, 5, -1],
  [7, 6, 11, 5, 4, 10, 4, 2, 10, 4, 0, 2, -1],
  [3, 4, 8, 3, 5, 4, 3, 2, 5, 10, 5, 2, 11, 7, 6, -1],
  [7, 2, 3, 7, 6, 2, 5, 4, 9, -1],
  [9, 5, 4, 0, 8, 6, 0, 6, 2, 6, 8, 7, -1],
  [3, 6, 2, 3, 7, 6, 1, 5, 0, 5, 4, 0, -1],
  [6, 2, 8, 6, 8, 7, 2, 1, 8, 4, 8, 5, 1, 5, 8, -1],
  [9, 5, 4, 10, 1, 6, 1, 7, 6, 1, 3, 7, -1],
  [1, 6, 10, 1, 7, 6, 1, 0, 7, 8, 7, 0, 9, 5, 4, -1],
  [4, 0, 10, 4, 10, 5, 0, 3, 10, 6, 10, 7, 3, 7, 10, -1],
  [7, 6, 10, 7, 10, 8, 5, 4, 10, 4, 8, 10, -1],
  [6, 9, 5, 6, 11, 9, 11, 8, 9, -1],
  [3, 6, 11, 0, 6, 3, 0, 5, 6, 0, 9, 5, -1],
  [0, 11, 8, 0, 5, 11, 0, 1, 5, 5, 6, 11, -1],
  [6, 11, 3, 6, 3, 5, 5, 3, 1, -1],
  [1, 2, 10, 9, 5, 11, 9, 11, 8, 11, 5, 6, -1],
  [0, 11, 3, 0, 6, 11, 0, 9, 6, 5, 6, 9, 1, 2, 10, -1],
  [11, 8, 5, 11, 5, 6, 8, 0, 5, 10, 5, 2, 0, 2, 5, -1],
  [6, 11, 3, 6, 3, 5, 2, 10, 3, 10, 5, 3, -1],
  [5, 8, 9, 5, 2, 8, 5, 6, 2, 3, 8, 2, -1],
  [9, 5, 6, 9, 6, 0, 0, 6, 2, -1],
  [1, 5, 8, 1, 8, 0, 5, 6, 8, 3, 8, 2, 6, 2, 8, -1],
  [1, 5, 6, 2, 1, 6, -1],
  [1, 3, 6, 1, 6, 10, 3, 8, 6, 5, 6, 9, 8, 9, 6, -1],
  [10, 1, 0, 10, 0, 6, 9, 5, 0, 5, 6, 0, -1],
  [0, 3, 8, 5, 6, 10, -1],
  [10, 5, 6, -1],
  [11, 5, 10, 7, 5, 11, -1],
  [11, 5, 10, 11, 7, 5, 8, 3, 0, -1],
  [5, 11, 7, 5, 10, 11, 1, 9, 0, -1],
  [10, 7, 5, 10, 11, 7, 9, 8, 1, 8, 3, 1, -1],
  [11, 1, 2, 11, 7, 1, 7, 5, 1, -1],
  [0, 8, 3, 1, 2, 7, 1, 7, 5, 7, 2, 11, -1],
  [9, 7, 5, 9, 2, 7, 9, 0, 2, 2, 11, 7, -1],
  [7, 5, 2, 7, 2, 11, 5, 9, 2, 3, 2, 8, 9, 8, 2, -1],
  [2, 5, 10, 2, 3, 5, 3, 7, 5, -1],
  [8, 2, 0, 8, 5, 2, 8, 7, 5, 10, 2, 5, -1],
  [9, 0, 1, 5, 10, 3, 5, 3, 7, 3, 10, 2, -1],
  [9, 8, 2, 9, 2, 1, 8, 7, 2, 10, 2, 5, 7, 5, 2, -1],
  [1, 3, 5, 3, 7, 5, -1],
  [0, 8, 7, 0, 7, 1, 1, 7, 5, -1],
  [9, 0, 3, 9, 3, 5, 5, 3, 7, -1],
  [9, 8, 7, 5, 9, 7, -1],
  [5, 8, 4, 5, 10, 8, 10, 11, 8, -1],
  [5, 0, 4, 5, 11, 0, 5, 10, 11, 11, 3, 0, -1],
  [0, 1, 9, 8, 4, 10, 8, 10, 11, 10, 4, 5, -1],
  [10, 11, 4, 10, 4, 5, 11, 3, 4, 9, 4, 1, 3, 1, 4, -1],
  [2, 5, 1, 2, 8, 5, 2, 11, 8, 4, 5, 8, -1],
  [0, 4, 11, 0, 11, 3, 4, 5, 11, 2, 11, 1, 5, 1, 11, -1],
  [0, 2, 5, 0, 5, 9, 2, 11, 5, 4, 5, 8, 11, 8, 5, -1],
  [9, 4, 5, 2, 11, 3, -1],
  [2, 5, 10, 3, 5, 2, 3, 4, 5, 3, 8, 4, -1],
  [5, 10, 2, 5, 2, 4, 4, 2, 0, -1],
  [3, 10, 2, 3, 5, 10, 3, 8, 5, 4, 5, 8, 0, 1, 9, -1],
  [5, 10, 2, 5, 2, 4, 1, 9, 2, 9, 4, 2, -1],
  [8, 4, 5, 8, 5, 3, 3, 5, 1, -1],
  [0, 4, 5, 1, 0, 5, -1],
  [8, 4, 5, 8, 5, 3, 9, 0, 5, 0, 3, 5, -1],
  [9, 4, 5, -1],
  [4, 11, 7, 4, 9, 11, 9, 10, 11, -1],
  [0, 8, 3, 4, 9, 7, 9, 11, 7, 9, 10, 11, -1],
  [1, 10, 11, 1, 11, 4, 1, 4, 0, 7, 4, 11, -1],
  [3, 1, 4, 3, 4, 8, 1, 10, 4, 7, 4, 11, 10, 11, 4, -1],
  [4, 11, 7, 9, 11, 4, 9, 2, 11, 9, 1, 2, -1],
  [9, 7, 4, 9, 11, 7, 9, 1, 11, 2, 11, 1, 0, 8, 3, -1],
  [11, 7, 4, 11, 4, 2, 2, 4, 0, -1],
  [11, 7, 4, 11, 4, 2, 8, 3, 4, 3, 2, 4, -1],
  [2, 9, 10, 2, 7, 9, 2, 3, 7, 7, 4, 9, -1],
  [9, 10, 7, 9, 7, 4, 10, 2, 7, 8, 7, 0, 2, 0, 7, -1],
  [3, 7, 10, 3, 10, 2, 7, 4, 10, 1, 10, 0, 4, 0, 10, -1],
  [1, 10, 2, 8, 7, 4, -1],
  [4, 9, 1, 4, 1, 7, 7, 1, 3, -1],
  [4, 9, 1, 4, 1, 7, 0, 8, 1, 8, 7, 1, -1],
  [4, 0, 3, 7, 4, 3, -1],
  [4, 8, 7, -1],
  [9, 10, 8, 10, 11, 8, -1],
  [3, 0, 9, 3, 9, 11, 11, 9, 10, -1],
  [0, 1, 10, 0, 10, 8, 8, 10, 11, -1],
  [3, 1, 10, 11, 3, 10, -1],
  [1, 2, 11, 1, 11, 9, 9, 11, 8, -1],
  [3, 0, 9, 3, 9, 11, 1, 2, 9, 2, 11, 9, -1],
  [0, 2, 11, 8, 0, 11, -1],
  [3, 2, 11, -1],
  [2, 3, 8, 2, 8, 10, 10, 8, 9, -1],
  [9, 10, 2, 0, 9, 2, -1],
  [2, 3, 8, 2, 8, 10, 0, 1, 8, 1, 10, 8, -1],
  [1, 10, 2, -1],
  [1, 3, 8, 9, 1, 8, -1],
  [0, 9, 1, -1],
  [0, 3, 8, -1],
  [-1],
];

// Edge endpoint corner pairs (0..7)
const EDGE_CORNERS = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

export interface VertexAdjacency {
  offsets: Int32Array;
  neighbors: Int32Array;
}

export function buildVertexAdjacency(geometry: THREE.BufferGeometry): VertexAdjacency {
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const vertCount = pos.count;

  const adjSets: Set<number>[] = new Array(vertCount);
  for (let i = 0; i < vertCount; i++) adjSets[i] = new Set<number>();

  if (index) {
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const a = arr[i];
      const b = arr[i + 1];
      const c = arr[i + 2];
      adjSets[a].add(b).add(c);
      adjSets[b].add(a).add(c);
      adjSets[c].add(a).add(b);
    }
  }

  const offsets = new Int32Array(vertCount + 1);
  let totalNeighbors = 0;
  for (let i = 0; i < vertCount; i++) {
    offsets[i] = totalNeighbors;
    totalNeighbors += adjSets[i].size;
  }
  offsets[vertCount] = totalNeighbors;

  const neighbors = new Int32Array(totalNeighbors);
  let ptr = 0;
  for (let i = 0; i < vertCount; i++) {
    for (const nb of adjSets[i]) {
      neighbors[ptr++] = nb;
    }
  }

  return { offsets, neighbors };
}

function sampleGridTrilinear(
  field: Float32Array,
  nx: number,
  ny: number,
  nz: number,
  gx: number,
  gy: number,
  gz: number
): number {
  const cx = Math.max(0, Math.min(nx - 1.0001, gx));
  const cy = Math.max(0, Math.min(ny - 1.0001, gy));
  const cz = Math.max(0, Math.min(nz - 1.0001, gz));

  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const z0 = Math.floor(cz);
  const x1 = Math.min(nx - 1, x0 + 1);
  const y1 = Math.min(ny - 1, y0 + 1);
  const z1 = Math.min(nz - 1, z0 + 1);

  const tx = cx - x0;
  const ty = cy - y0;
  const tz = cz - z0;

  const strideY = nx;
  const strideZ = nx * ny;
  const i000 = x0 + y0 * strideY + z0 * strideZ;
  const i100 = x1 + y0 * strideY + z0 * strideZ;
  const i010 = x0 + y1 * strideY + z0 * strideZ;
  const i110 = x1 + y1 * strideY + z0 * strideZ;
  const i001 = x0 + y0 * strideY + z1 * strideZ;
  const i101 = x1 + y0 * strideY + z1 * strideZ;
  const i011 = x0 + y1 * strideY + z1 * strideZ;
  const i111 = x1 + y1 * strideY + z1 * strideZ;

  const a00 = field[i000] + (field[i100] - field[i000]) * tx;
  const a10 = field[i010] + (field[i110] - field[i010]) * tx;
  const a01 = field[i001] + (field[i101] - field[i001]) * tx;
  const a11 = field[i011] + (field[i111] - field[i011]) * tx;

  const b0 = a00 + (a10 - a00) * ty;
  const b1 = a01 + (a11 - a01) * ty;
  return b0 + (b1 - b0) * tz;
}

function applyLightTaubinPass(
  positions: Float32Array,
  adjacency: VertexAdjacency,
  lambda = 0.34,
  mu = -0.355
) {
  const count = positions.length / 3;
  const { offsets, neighbors } = adjacency;
  const temp = new Float32Array(positions.length);

  const step = (factor: number) => {
    for (let i = 0; i < count; i++) {
      const start = offsets[i];
      const end = offsets[i + 1];
      const deg = end - start;
      const i3 = i * 3;
      if (deg === 0) {
        temp[i3] = positions[i3];
        temp[i3 + 1] = positions[i3 + 1];
        temp[i3 + 2] = positions[i3 + 2];
        continue;
      }
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (let e = start; e < end; e++) {
        const nb3 = neighbors[e] * 3;
        ax += positions[nb3];
        ay += positions[nb3 + 1];
        az += positions[nb3 + 2];
      }
      ax /= deg;
      ay /= deg;
      az /= deg;
      temp[i3] = positions[i3] + (ax - positions[i3]) * factor;
      temp[i3 + 1] = positions[i3 + 1] + (ay - positions[i3 + 1]) * factor;
      temp[i3 + 2] = positions[i3 + 2] + (az - positions[i3 + 2]) * factor;
    }
    positions.set(temp);
  };

  step(lambda);
  step(mu);
}

export function marchingCubesToGeometry(grid: SdfGridResult, isoLevel = 0): THREE.BufferGeometry {
  const { field, nx, ny, nz, min, max } = grid;
  const dx = (max[0] - min[0]) / (nx - 1);
  const dy = (max[1] - min[1]) / (ny - 1);
  const dz = (max[2] - min[2]) / (nz - 1);

  const strideY = nx;
  const strideZ = nx * ny;

  // Map each grid edge (3 per voxel corner) to a welded vertex index
  const edgeVertexMap = new Int32Array(nx * ny * nz * 3);
  edgeVertexMap.fill(-1);

  const positions: number[] = [];
  const indices: number[] = [];

  const val = new Float32Array(8);
  const cx = new Float32Array(8);
  const cy = new Float32Array(8);
  const cz = new Float32Array(8);
  const edgeVerts = new Int32Array(12);

  // Edge ownership lookup relative to (ix, iy, iz): [dx, dy, dz, axis]
  const edgeRef: [number, number, number, number][] = [
    [0, 0, 0, 0], // 0: 0-1 (+X at 0,0,0)
    [1, 0, 0, 2], // 1: 1-2 (+Z at 1,0,0)
    [0, 0, 1, 0], // 2: 3-2 (+X at 0,0,1)
    [0, 0, 0, 2], // 3: 0-3 (+Z at 0,0,0)
    [0, 1, 0, 0], // 4: 4-5 (+X at 0,1,0)
    [1, 1, 0, 2], // 5: 5-6 (+Z at 1,1,0)
    [0, 1, 1, 0], // 6: 7-6 (+X at 0,1,1)
    [0, 1, 0, 2], // 7: 4-7 (+Z at 0,1,0)
    [0, 0, 0, 1], // 8: 0-4 (+Y at 0,0,0)
    [1, 0, 0, 1], // 9: 1-5 (+Y at 1,0,0)
    [1, 0, 1, 1], // 10: 2-6 (+Y at 1,0,1)
    [0, 0, 1, 1], // 11: 3-7 (+Y at 0,0,1)
  ];

  for (let iz = 0; iz < nz - 1; iz++) {
    const z0 = min[2] + iz * dz;
    const z1 = z0 + dz;
    for (let iy = 0; iy < ny - 1; iy++) {
      const y0 = min[1] + iy * dy;
      const y1 = y0 + dy;
      for (let ix = 0; ix < nx - 1; ix++) {
        const i0 = ix + iy * strideY + iz * strideZ;
        const i1 = i0 + 1;
        const i2 = i0 + 1 + strideZ;
        const i3 = i0 + strideZ;
        const i4 = i0 + strideY;
        const i5 = i4 + 1;
        const i6 = i4 + 1 + strideZ;
        const i7 = i4 + strideZ;

        val[0] = field[i0];
        val[1] = field[i1];
        val[2] = field[i2];
        val[3] = field[i3];
        val[4] = field[i4];
        val[5] = field[i5];
        val[6] = field[i6];
        val[7] = field[i7];

        let cubeIndex = 0;
        if (val[0] < isoLevel) cubeIndex |= 1;
        if (val[1] < isoLevel) cubeIndex |= 2;
        if (val[2] < isoLevel) cubeIndex |= 4;
        if (val[3] < isoLevel) cubeIndex |= 8;
        if (val[4] < isoLevel) cubeIndex |= 16;
        if (val[5] < isoLevel) cubeIndex |= 32;
        if (val[6] < isoLevel) cubeIndex |= 64;
        if (val[7] < isoLevel) cubeIndex |= 128;

        const edges = EDGE_TABLE[cubeIndex];
        if (edges === 0) continue;

        const x0 = min[0] + ix * dx;
        const x1 = x0 + dx;

        cx[0] = x0; cy[0] = y0; cz[0] = z0;
        cx[1] = x1; cy[1] = y0; cz[1] = z0;
        cx[2] = x1; cy[2] = y0; cz[2] = z1;
        cx[3] = x0; cy[3] = y0; cz[3] = z1;
        cx[4] = x0; cy[4] = y1; cz[4] = z0;
        cx[5] = x1; cy[5] = y1; cz[5] = z0;
        cx[6] = x1; cy[6] = y1; cz[6] = z1;
        cx[7] = x0; cy[7] = y1; cz[7] = z1;

        for (let e = 0; e < 12; e++) {
          if ((edges & (1 << e)) === 0) continue;
          const [ox, oy, oz, axis] = edgeRef[e];
          const mapIdx = ((ix + ox) + (iy + oy) * strideY + (iz + oz) * strideZ) * 3 + axis;
          let vIdx = edgeVertexMap[mapIdx];
          if (vIdx === -1) {
            const cA = EDGE_CORNERS[e][0];
            const cB = EDGE_CORNERS[e][1];
            const vA = val[cA];
            const vB = val[cB];
            const denom = vB - vA;
            const mu = Math.abs(denom) > 1e-7 ? (isoLevel - vA) / denom : 0.5;
            const px = cx[cA] + mu * (cx[cB] - cx[cA]);
            const py = cy[cA] + mu * (cy[cB] - cy[cA]);
            const pz = cz[cA] + mu * (cz[cB] - cz[cA]);

            vIdx = positions.length / 3;
            positions.push(px, py, pz);
            edgeVertexMap[mapIdx] = vIdx;
          }
          edgeVerts[e] = vIdx;
        }

        const triRow = TRI_TABLE[cubeIndex];
        for (let t = 0; triRow[t] !== -1; t += 3) {
          const a = edgeVerts[triRow[t]];
          const b = edgeVerts[triRow[t + 1]];
          const c = edgeVerts[triRow[t + 2]];
          if (a !== b && b !== c && a !== c) {
            // Standard inward-negative SDF winding produces outward-facing (a, b, c) triangles
            indices.push(a, b, c);
          }
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  const vertCount = positions.length / 3;
  const posArray = new Float32Array(positions);
  geometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
  geometry.setIndex(indices);

  // Subtle volume-preserving Taubin polish to remove voxel stair-stepping while keeping thin fingers intact
  if (vertCount > 0) {
    const adjacency = buildVertexAdjacency(geometry);
    applyLightTaubinPass(posArray, adjacency, 0.34, -0.355);
  }

  // Compute smooth SDF gradient normals + multi-radius crevice AO in grid space before centering/scaling
  const colors = new Float32Array(vertCount * 3);
  const aoAttr = new Float32Array(vertCount);
  const sdfNormals = new Float32Array(vertCount * 3);

  const invDx = 1 / dx;
  const invDy = 1 / dy;
  const invDz = 1 / dz;
  const stepW = Math.max(dx, dy, dz);
  const eps = stepW * 0.48;
  const aoR1 = stepW * 2.2;
  const aoR2 = stepW * 5.2;

  const sampleWorld = (wx: number, wy: number, wz: number) =>
    sampleGridTrilinear(
      field,
      nx,
      ny,
      nz,
      (wx - min[0]) * invDx,
      (wy - min[1]) * invDy,
      (wz - min[2]) * invDz
    );

  for (let i = 0; i < vertCount; i++) {
    const i3 = i * 3;
    const wx = posArray[i3];
    const wy = posArray[i3 + 1];
    const wz = posArray[i3 + 2];

    const gx = sampleWorld(wx + eps, wy, wz) - sampleWorld(wx - eps, wy, wz);
    const gy = sampleWorld(wx, wy + eps, wz) - sampleWorld(wx, wy - eps, wz);
    const gz = sampleWorld(wx, wy, wz + eps) - sampleWorld(wx, wy, wz - eps);
    const gLen = Math.hypot(gx, gy, gz);

    let snx = 0;
    let sny = 1;
    let snz = 0;
    if (gLen > 1e-6) {
      snx = gx / gLen;
      sny = gy / gLen;
      snz = gz / gLen;
    }
    sdfNormals[i3] = snx;
    sdfNormals[i3 + 1] = sny;
    sdfNormals[i3 + 2] = snz;

    const s1 = sampleWorld(wx + snx * aoR1, wy + sny * aoR1, wz + snz * aoR1);
    const s2 = sampleWorld(wx + snx * aoR2, wy + sny * aoR2, wz + snz * aoR2);
    const r1 = Math.max(0, Math.min(1, s1 / aoR1));
    const r2 = Math.max(0, Math.min(1, s2 / aoR2));
    const ao = 0.70 + 0.30 * (0.45 * r1 + 0.55 * r2);
    aoAttr[i] = ao;
    colors[i3] = ao;
    colors[i3 + 1] = ao;
    colors[i3 + 2] = ao;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('sculptAO', new THREE.BufferAttribute(aoAttr, 1));

  // Per-vertex mask weights (0 = unmasked, 1 = fully masked)
  const maskAttr = new Float32Array(vertCount);
  geometry.setAttribute('sculptMask', new THREE.BufferAttribute(maskAttr, 1));

  // Normalize height to ~2.35 units while keeping X=0 symmetry intact when symmetric
  geometry.computeBoundingBox();
  if (geometry.boundingBox) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    geometry.boundingBox.getSize(size);
    geometry.boundingBox.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 2.35 / maxDim;
    const isNearlySymmetricX = Math.abs(center.x) < size.x * 0.08;
    const tx = isNearlySymmetricX ? 0 : -center.x;
    const ty = -center.y;
    const tz = -center.z;
    geometry.translate(tx, ty, tz);
    geometry.scale(scale, scale, scale);
    geometry.userData.sdfTransform = {
      translateX: tx,
      translateY: ty,
      translateZ: tz,
      scale,
    };
  }

  geometry.computeVertexNormals();
  // Blend analytical SDF normals with triangle normals when aligned to keep thin details crisp
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (normAttr && normAttr.count === vertCount) {
    const normArr = normAttr.array as Float32Array;
    for (let i = 0; i < vertCount; i++) {
      const i3 = i * 3;
      const sx = sdfNormals[i3];
      const sy = sdfNormals[i3 + 1];
      const sz = sdfNormals[i3 + 2];
      const tx = normArr[i3];
      const ty = normArr[i3 + 1];
      const tz = normArr[i3 + 2];
      const dot = sx * tx + sy * ty + sz * tz;
      if (dot > 0.45) {
        const bx = sx * 0.55 + tx * 0.45;
        const by = sy * 0.55 + ty * 0.45;
        const bz = sz * 0.55 + tz * 0.45;
        const len = Math.hypot(bx, by, bz) || 1;
        normArr[i3] = bx / len;
        normArr[i3 + 1] = by / len;
        normArr[i3 + 2] = bz / len;
      }
    }
    normAttr.needsUpdate = true;
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return geometry;
}
