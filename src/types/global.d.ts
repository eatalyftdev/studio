// Minimal type definitions to satisfy IDE diagnostic errors when node_modules is missing.
declare namespace JSX {
  interface IntrinsicElements {
    [elemName: string]: any;
  }
}

declare module 'react' {
  export type ElementType<P = any> = any;
  export type ReactNode = any;
  export type JSXElementConstructor<P> = any;
  export type ComponentType<P = {}> = any;
  export type HTMLAttributes<T> = any;
  export function forwardRef<T, P>(render: (props: P, ref: any) => any): any;
  export function useState<T>(initial: T | (() => T)): [T, (val: T | ((curr: T) => T)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: any[]): void;

  export namespace React {
    export type ElementType<P = any> = any;
    export type ReactNode = any;
    export type JSXElementConstructor<P> = any;
    export type ComponentType<P = {}> = any;
    export type HTMLAttributes<T> = any;
  }

  const React: any;
  export default React;
}

declare module 'react/jsx-runtime' {
  export const jsx: any;
  export const jsxs: any;
  export const Fragment: any;
}

declare module 'next/server' {
  export interface NextRequest extends Request {
    json(): Promise<any>;
  }
  export const NextResponse: {
    json(body: any, init?: any): any;
  };
}

declare module 'next/navigation' {
  export function useRouter(): any;
  export function usePathname(): string;
  export function useSearchParams(): any;
}

declare module 'next/link' {
  const Link: any;
  export default Link;
}

declare module 'next/dynamic' {
  const dynamic: any;
  export default dynamic;
}

declare module 'recharts';
declare module 'lucide-react';
declare module 'date-fns';
declare module 'firebase/firestore';
declare module 'firebase-admin/firestore';
declare module 'json2csv';
