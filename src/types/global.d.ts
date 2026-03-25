declare namespace JSX {
  interface IntrinsicElements {
    [elemName: string]: any;
  }
}

declare namespace React {
  export type ElementType<P = any> = any;
  export type ReactNode = any;
  export type JSXElementConstructor<P> = any;
  export type ComponentType<P = {}> = any;
  export type HTMLAttributes<T> = any;
  export type ButtonHTMLAttributes<T> = any;
  export type InputHTMLAttributes<T> = any;
  export type AnchorHTMLAttributes<T> = any;
  export type SVGProps<T> = any;
  export type RefObject<T> = any;
}

declare module 'react' {
  export function useState<T>(initial: T | (() => T)): [T, (val: T | ((curr: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: any[]): void;
  export function useMemo<T>(factory: () => T, deps: any[] | undefined): T;
  export function useCallback<T extends Function>(callback: T, deps: any[]): T;
  export function useTransition(): [boolean, (callback: () => void) => void];
  export function forwardRef<T, P>(render: (props: P, ref: any) => any): any;
  export type ElementType<P = any> = any;
  export type ReactNode = any;
  export type JSXElementConstructor<P> = any;
  export type ComponentType<P = {}> = any;
  export type HTMLAttributes<T> = any;
  export type ButtonHTMLAttributes<T> = any;
  export type InputHTMLAttributes<T> = any;
  export type AnchorHTMLAttributes<T> = any;
  export type SVGProps<T> = any;
  export type RefObject<T> = any;
  export type FormEvent<T = any> = any;
  export type ChangeEvent<T = any> = any;
  const React: any;
  export default React;
}

declare module 'react-dom';
declare module 'react/jsx-runtime';

declare module 'next/server' {
  export class NextRequest extends Request {
    json(): Promise<any>;
  }
  export class NextResponse extends Response {
    static json(body: any, init?: any): NextResponse;
  }
}

declare module 'next/navigation' {
  export const useRouter: any;
  export const usePathname: any;
  export const useSearchParams: any;
  export const redirect: any;
}

declare module 'genkit' {
  export const z: any;
  export namespace z {
    export type infer<T> = any;
  }
}

declare module 'zod' {
  export const z: any;
  export namespace z {
    export type infer<T> = any;
    export type ZodSchema<T = any> = any;
    export type ZodObject<T = any> = any;
    export type ZodType<T = any> = any;
  }
}

declare module 'next/link';
declare module 'next/dynamic';
declare module '@radix-ui/react-slot';
declare module 'class-variance-authority';
declare module 'clsx';
declare module 'tailwind-merge';
declare module 'recharts';
declare module 'lucide-react';
declare module 'date-fns';

declare module 'firebase/firestore' {
  export class QueryDocumentSnapshot<T = any> {
    id: string;
    data(): T;
    exists(): boolean;
  }
  export class DocumentSnapshot<T = any> {
    id: string;
    data(): T | undefined;
    exists(): boolean;
  }
  export class QuerySnapshot<T = any> {
    docs: QueryDocumentSnapshot<T>[];
    empty: boolean;
    size: number;
    forEach(callback: (result: QueryDocumentSnapshot<T>) => void): void;
  }
  export class Timestamp {
    static now(): Timestamp;
    toDate(): Date;
    seconds: number;
    nanoseconds: number;
  }
  export const collection: any;
  export const query: any;
  export const where: any;
  export const orderBy: any;
  export const limit: any;
  export const doc: any;
  export const getDocs: any;
  export const getDoc: any;
  export const setDoc: any;
  export const updateDoc: any;
  export const deleteDoc: any;
  export const onSnapshot: any;
  export const addDoc: any;
  export const serverTimestamp: any;
  export const arrayUnion: any;
  export const arrayRemove: any;
  export const increment: any;
  export const getFirestore: any;
  export type Firestore = any;
}

declare module 'firebase-admin/firestore' {
  export class QueryDocumentSnapshot<T = any> {
    id: string;
    data(): T;
    exists: boolean;
  }
  export class DocumentSnapshot<T = any> {
    id: string;
    data(): T | undefined;
    exists: boolean;
  }
  export class QuerySnapshot<T = any> {
    docs: QueryDocumentSnapshot<T>[];
    empty: boolean;
    size: number;
    forEach(callback: (result: QueryDocumentSnapshot<T>) => void): void;
  }
  export class Timestamp {
    static now(): Timestamp;
    toDate(): Date;
    seconds: number;
    nanoseconds: number;
  }
  export const FieldValue: any;
  export type Transaction = any;
  export type Firestore = any;
  export type CollectionReference<T = any> = any;
  export type DocumentReference<T = any> = any;
}

declare module 'json2csv';
declare module '@hachther/mesomb';
declare module '@aws-sdk/client-s3';
declare module '@aws-sdk/s3-request-presigner';
declare module 'framer-motion';
declare module 'react-hook-form';
declare module '@hookform/resolvers/zod';
declare module 'socket.io-client';
declare module 'uuid';
