import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function AppleLogo({ size, width, height, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width={width ?? size} height={height ?? size} {...props}>
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.78.81.04 2.39-1.05 3.97-.68 1.13.27 2.39.91 3.2 2.1-2.91 1.76-2.43 5.38.35 6.44-.68 1.63-1.63 3.19-2.6 4.33zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.54 4.5-3.74 4.25z" />
    </svg>
  );
}

export function GooglePlayLogo({ size, width, height, ...props }: IconProps) {
  return (
    <svg viewBox="30 336.7 120.9 129.2" fill="currentColor" width={width ?? size} height={height ?? size} {...props}>
      <path d="M150.9 401.4l-20.3-11.7-20.3 11.7-2.1-124.6 44.8-25.8 2.1 124.6z" />
      <path fill="#FFD400" d="M150.9 401.4l-42.7-24.6-2.1 124.6 44.8 25.8z" />
      <path fill="#FF3D00" d="M30 336.7l44.8 25.8 42.7 24.6 2.1-124.6z" />
      <path fill="#4CAF50" d="M150.9 401.4l2.1 124.6 44.8-25.8-46.9-124.6z" />
    </svg>
  );
}

export function GoogleLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
        <path d="M47.52 24.55C47.52 22.98 47.37 21.46 47.04 19.99H24V28.91H37.44C36.86 31.87 35.18 34.39 32.74 35.95V42.02H41.22C45.36 38.07 47.52 31.89 47.52 24.55Z" fill="#4285F4"/>
        <path d="M24 48C30.48 48 35.92 45.87 39.81 42.02L32.74 35.95C30.6 37.4 27.64 38.5 24 38.5C17.52 38.5 12.08 34.28 10.13 28.59L2.18 34.78C6.07 42.62 14.33 48 24 48Z" fill="#34A853"/>
        <path d="M10.13 28.59C9.65 27.14 9.38 25.62 9.38 24.05C9.38 22.48 9.65 20.96 10.13 19.51V13.44L2.18 7.25C-0.342461 12.5532 -0.342461 18.5796 2.18 23.8829C-0.342461 29.1861 -0.342461 35.2125 2.18 40.5158L10.13 34.32V28.59Z" fill="#FBBC05"/>
        <path d="M24 9.5C27.64 9.5 30.72 10.73 33.22 13.04L39.95 6.31C35.91 2.42 30.48 0 24 0C14.33 0 6.07 5.38 2.18 13.22L10.13 19.41C12.08 13.72 17.52 9.5 24 9.5Z" fill="#EA4335"/>
    </svg>
  );
}

export function FacebookLogo(props: SVGProps<SVGSVGElement>) {
    return (
        <svg fill="#1877F2" viewBox="0 0 24 24" {...props}>
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.791-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
    )
}
