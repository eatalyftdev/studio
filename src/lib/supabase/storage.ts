/**
 * Firebase Storage helper — drop-in replacement for legacy storage paths.
 *
 * Convention: stores relative paths (`bucket/uid/filename`) in Firestore.
 * Uses Firebase Storage (`eatalyft-d0038.firebasestorage.app`) with zero
 * external Supabase dependencies.
 */

import { getStorage, ref, uploadBytes, deleteObject, getDownloadURL } from 'firebase/storage';
import { getApps, initializeApp } from 'firebase/app';

export type StorageBucket =
  | 'avatars'
  | 'driver-docs'
  | 'kyc-docs'
  | 'agency-docs'
  | 'food-images'
  | 'product-images'
  | 'branding'
  | 'listing-photos'
  | 'agency-logos';

export function getFirebaseStorage() {
  const app = getApps().length
    ? getApps()[0]
    : initializeApp({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'eatalyft-d0038',
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'eatalyft-d0038.firebasestorage.app',
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
      });
  return getStorage(app);
}

export async function uploadFile(
  bucket: StorageBucket,
  path: string,
  file: File | Blob | ArrayBuffer,
  contentType?: string,
): Promise<string> {
  const storage = getFirebaseStorage();
  const storageRef = ref(storage, `${bucket}/${path}`);
  const metadata = contentType || (file instanceof File ? file.type : undefined)
    ? { contentType: contentType ?? (file instanceof File ? file.type : undefined) }
    : undefined;
  await uploadBytes(storageRef, file as Blob | Uint8Array | ArrayBuffer, metadata);
  return path;
}

export async function deleteFile(bucket: StorageBucket, path: string): Promise<void> {
  const storage = getFirebaseStorage();
  const storageRef = ref(storage, `${bucket}/${path}`);
  await deleteObject(storageRef);
}

export async function getFileUrl(
  bucket: StorageBucket,
  path: string,
  _expiresIn = 3600,
): Promise<string> {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const storage = getFirebaseStorage();
  const storageRef = ref(storage, `${bucket}/${path}`);
  return getDownloadURL(storageRef);
}

export function getPublicUrl(bucket: StorageBucket, path: string): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'eatalyft-d0038.firebasestorage.app';
  const encodedPath = encodeURIComponent(`${bucket}/${path}`);
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodedPath}?alt=media`;
}