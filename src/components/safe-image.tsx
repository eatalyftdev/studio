'use client';

import Image, { type ImageProps } from 'next/image';

/**
 * SafeImage — Drop-in replacement for Next.js <Image> that gracefully handles:
 * - blob: URLs (local file previews) using a plain <img> tag to avoid SSR/optimization errors
 * - data: URLs
 * - External URLs (standard Next.js Image behavior)
 */
type SafeImageProps = Omit<ImageProps, 'src'> & { src: string };

export function SafeImage({ src, alt, fill, width, height, className, style, ...rest }: SafeImageProps) {
  const isLocalPreview = src.startsWith('blob:') || src.startsWith('data:');

  if (isLocalPreview) {
    if (fill) {
      return (
        <img
          src={src}
          alt={alt as string}
          className={className}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: (rest as any).objectFit || 'cover', ...style }}
        />
      );
    }
    return (
      <img
        src={src}
        alt={alt as string}
        width={width as number}
        height={height as number}
        className={className}
        style={style}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt as string}
      fill={fill}
      width={width}
      height={height}
      className={className}
      style={style}
      {...rest}
    />
  );
}
