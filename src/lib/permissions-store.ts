'use client';

const PERMISSIONS_REQUESTED_KEY = 'eatalyft_permissions_requested';

/**
 * Checks if the main permission flow has been shown to the user before.
 * @returns {boolean} - True if the user has been prompted for permissions, false otherwise.
 */
export const hasRequestedPermissions = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }
  return localStorage.getItem(PERMISSIONS_REQUESTED_KEY) === 'true';
};

/**
 * Marks that the main permission flow has been completed.
 */
export const setPermissionsRequested = (): void => {
  if (typeof window === 'undefined') {
    return;
  }
  localStorage.setItem(PERMISSIONS_REQUESTED_KEY, 'true');
};
