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
declare module 'firebase/firestore';
declare module 'firebase-admin/firestore';
declare module 'json2csv';
declare module '@hachther/mesomb';
declare module '@aws-sdk/client-s3';
declare module '@aws-sdk/s3-request-presigner';
declare module 'framer-motion';
declare module 'react-hook-form';
declare module '@hookform/resolvers/zod';
declare module 'socket.io-client';
declare module 'uuid';
