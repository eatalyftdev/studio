/**
 * Global standardized response contract for all Server Actions and API endpoints
 * across the EataLyft ecosystem.
 */
export type ApiResponse<T = any> =
  | { success: true; data: T }
  | { success: false; error: string };

export type EmptyData = Record<string, never>; // For endpoints returning just { success: true }
