'use client';

/**
 * @fileOverview EataLyft — AdvancedMarker
 *
 * Drop-in replacement for the deprecated `MarkerF` from @react-google-maps/api.
 * Internally uses `google.maps.marker.AdvancedMarkerElement`, which is the
 * current standard (requires `mapId` on the parent GoogleMap).
 *
 * ── Migration from MarkerF ────────────────────────────────────────────────
 * Replace every <MarkerF ...> with <AdvancedMarker ...>.
 * The `icon` prop accepts the same shape as the old `google.maps.Icon` /
 * `google.maps.Symbol` objects used with MarkerF so no other prop changes
 * are needed in the calling code.
 *
 *   // Before
 *   <MarkerF position={pos} icon={{ url: '/car.svg', scaledSize: new Size(44,44) }} />
 *
 *   // After
 *   <AdvancedMarker position={pos} icon={{ url: '/car.svg', scaledSize: new Size(44,44) }} />
 *
 * ── Icon formats supported ────────────────────────────────────────────────
 * 1. URL icon:   { url: '/foo.svg', scaledSize?: Size, anchor?: Point }
 * 2. Symbol:     { path: 'M...', fillColor, strokeColor, scale, anchor? }
 * 3. Plain URL string:  icon="/foo.svg"
 * 4. Omitted:    renders a default brand-red PinElement
 *
 * ── Requirements ─────────────────────────────────────────────────────────
 * • Must be a child of <GoogleMap> (reads map via useGoogleMap() context).
 * • The parent GoogleMap must have `mapId` in its options. Set
 *   NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID in your environment, or the fallback
 *   'DEMO_MAP_ID' is used (development only).
 * • The Maps JS API must have been loaded with the `marker` library
 *   (loadGoogleMapsApi() in src/lib/google-maps-loader.ts does this).
 */

import { useEffect, useRef } from 'react';
import { useGoogleMap } from '@react-google-maps/api';

// ── Icon types (mirrors the old google.maps.Icon / google.maps.Symbol) ────

interface LegacyUrlIcon {
  url: string;
  /** Optional. If omitted, the image is rendered at its natural size. */
  scaledSize?: { width: number; height: number } | google.maps.Size;
  /** Pixel offset: the icon pixel at (x, y) aligns with the map position. */
  anchor?: { x: number; y: number } | google.maps.Point;
}

interface LegacySymbolIcon {
  /** SVG path d-attribute string, or google.maps.SymbolPath enum value. */
  path: string | number;
  fillColor?: string;
  fillOpacity?: number;
  strokeColor?: string;
  strokeWeight?: number;
  scale?: number;
  /** Pixel offset within the icon that aligns to the map position. */
  anchor?: { x: number; y: number } | google.maps.Point;
}

type LegacyIcon = LegacyUrlIcon | LegacySymbolIcon | string;

export interface AdvancedMarkerProps {
  /** Geographic position. */
  position: google.maps.LatLngLiteral;
  title?: string;
  zIndex?: number;
  /** 0–1 opacity applied to the content element. */
  opacity?: number;
  /** Makes the marker draggable. */
  draggable?: boolean;
  onClick?: () => void;
  onDragStart?: (e: google.maps.MapMouseEvent) => void;
  onDragEnd?: (e: google.maps.MapMouseEvent) => void;
  /**
   * Icon in the same format as the old `MarkerF` `icon` prop.
   * Accepts: URL string, { url, scaledSize?, anchor? }, or
   *          { path, fillColor, strokeColor, scale, anchor? }
   */
  icon?: LegacyIcon;
}

// ── Helpers ───────────────────────────────────────────────────────────────

function getPoint(p?: { x: number; y: number } | google.maps.Point): { x: number; y: number } | null {
  if (!p) return null;
  if (typeof (p as any).x === 'number') return p as { x: number; y: number };
  return null;
}

function getSize(s?: { width: number; height: number } | google.maps.Size): { width: number; height: number } | null {
  if (!s) return null;
  if (typeof (s as any).width === 'number') return s as { width: number; height: number };
  return null;
}

/**
 * Convert any legacy icon format to an HTMLElement suitable for
 * AdvancedMarkerElement.content.
 */
function buildContent(icon?: LegacyIcon): HTMLElement | undefined {
  if (!icon) return undefined;

  // ── Plain URL string ─────────────────────────────────────────────────
  if (typeof icon === 'string') {
    const img = document.createElement('img');
    img.src = icon;
    img.style.display = 'block';
    img.style.transform = 'translate(-50%, -100%)'; // bottom-center anchor
    return img;
  }

  // ── URL icon object ──────────────────────────────────────────────────
  if ('url' in icon && icon.url) {
    const size   = getSize(icon.scaledSize);
    const anchor = getPoint(icon.anchor);

    const img  = document.createElement('img');
    img.src    = icon.url;
    img.style.display = 'block';

    const w = size?.width  ?? null;
    const h = size?.height ?? null;
    if (w) img.width  = w;
    if (h) img.height = h;

    // Compute CSS transform from anchor
    // anchor (ax, ay): the pixel at (ax, ay) in the image sticks to the lat/lng.
    // AdvancedMarkerElement positions the content's top-left at the lat/lng,
    // so we shift it by -(ax)px horizontally and -(ay)px vertically.
    if (anchor && w && h) {
      img.style.transform = `translate(-${(anchor.x / w) * 100}%, -${(anchor.y / h) * 100}%)`;
    } else {
      // Default: bottom-center (common pin convention)
      img.style.transform = 'translate(-50%, -100%)';
    }

    return img;
  }

  // ── SVG Symbol icon ──────────────────────────────────────────────────
  if ('path' in icon && icon.path) {
    // Skip non-string paths (SymbolPath enum values) — fall through to default
    if (typeof icon.path !== 'string') return undefined;

    const scale   = icon.scale   ?? 1;
    const w       = 24 * scale;
    const h       = 24 * scale;
    const anchor  = getPoint(icon.anchor);

    const ns  = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg') as SVGSVGElement;
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width',   `${w}`);
    svg.setAttribute('height',  `${h}`);
    svg.style.display  = 'block';
    svg.style.overflow = 'visible';

    const pathEl = document.createElementNS(ns, 'path');
    pathEl.setAttribute('d',            icon.path);
    pathEl.setAttribute('fill',         icon.fillColor   ?? '#f20d0d');
    pathEl.setAttribute('fill-opacity', String(icon.fillOpacity ?? 1));
    pathEl.setAttribute('stroke',       icon.strokeColor ?? '#ffffff');
    pathEl.setAttribute('stroke-width', String((icon.strokeWeight ?? 1) / scale));
    svg.appendChild(pathEl);

    // Convert anchor to CSS transform
    if (anchor) {
      const tx = (anchor.x / 24) * 100;
      const ty = (anchor.y / 24) * 100;
      svg.style.transform = `translate(-${tx}%, -${ty}%)`;
    } else {
      // Default: center
      svg.style.transform = 'translate(-50%, -50%)';
    }

    return svg as unknown as HTMLElement;
  }

  return undefined;
}

// ── Component ─────────────────────────────────────────────────────────────

export function AdvancedMarker({
  position,
  title,
  zIndex,
  opacity,
  draggable,
  onClick,
  onDragStart,
  onDragEnd,
  icon,
}: AdvancedMarkerProps) {
  const map              = useGoogleMap();
  const markerRef        = useRef<any>(null);
  const listenerRef      = useRef<any>(null);
  const dragStartRef     = useRef<any>(null);
  const dragEndRef       = useRef<any>(null);

  // ── Create/destroy the AdvancedMarkerElement ──────────────────────────
  useEffect(() => {
    if (!map) return;

    const AMe = (window as any).google?.maps?.marker?.AdvancedMarkerElement;
    if (!AMe) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn(
          '[AdvancedMarker] google.maps.marker.AdvancedMarkerElement is not available. ' +
          'Make sure the Maps API was loaded with the `marker` library via loadGoogleMapsApi().'
        );
      }
      return;
    }

    const content = buildContent(icon);

    // If no icon provided, use a default PinElement
    let finalContent = content;
    if (!finalContent) {
      const PinElement = (window as any).google?.maps?.marker?.PinElement;
      if (PinElement) {
        const pin = new PinElement({
          background:  '#f20d0d',
          glyphColor:  '#ffffff',
          borderColor: '#c00a0a',
        });
        finalContent = pin.element;
      }
    }

    // Apply initial opacity to the content element
    if (finalContent && opacity !== undefined) {
      (finalContent as HTMLElement).style.opacity = String(opacity);
    }

    const marker = new AMe({
      map,
      position,
      title,
      zIndex,
      content:   finalContent,
      gmpDraggable: draggable ?? false,
    });

    if (onClick) {
      listenerRef.current = marker.addListener('click', onClick);
    }
    if (onDragStart) {
      dragStartRef.current = marker.addListener('dragstart', onDragStart);
    }
    if (onDragEnd) {
      dragEndRef.current = marker.addListener('dragend', onDragEnd);
    }

    markerRef.current = marker;

    return () => {
      listenerRef.current?.remove();  listenerRef.current  = null;
      dragStartRef.current?.remove(); dragStartRef.current = null;
      dragEndRef.current?.remove();   dragEndRef.current   = null;
      if (markerRef.current) {
        markerRef.current.map = null;
        markerRef.current = null;
      }
    };
    // position/icon/opacity/draggable are updated by fine-grained effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  // ── Live position update ───────────────────────────────────────────────
  useEffect(() => {
    if (markerRef.current) markerRef.current.position = position;
  }, [position]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── zIndex update ─────────────────────────────────────────────────────
  useEffect(() => {
    if (markerRef.current && zIndex !== undefined) markerRef.current.zIndex = zIndex;
  }, [zIndex]);

  // ── opacity update ────────────────────────────────────────────────────
  useEffect(() => {
    const el = markerRef.current?.content as HTMLElement | null;
    if (el && opacity !== undefined) el.style.opacity = String(opacity);
  }, [opacity]);

  // ── draggable update ──────────────────────────────────────────────────
  useEffect(() => {
    if (markerRef.current) markerRef.current.gmpDraggable = draggable ?? false;
  }, [draggable]);

  // ── onClick update ────────────────────────────────────────────────────
  useEffect(() => {
    if (!markerRef.current) return;
    listenerRef.current?.remove();
    listenerRef.current = onClick ? markerRef.current.addListener('click', onClick) : null;
  }, [onClick]);

  // ── onDragStart update ────────────────────────────────────────────────
  useEffect(() => {
    if (!markerRef.current) return;
    dragStartRef.current?.remove();
    dragStartRef.current = onDragStart ? markerRef.current.addListener('dragstart', onDragStart) : null;
  }, [onDragStart]);

  // ── onDragEnd update ──────────────────────────────────────────────────
  useEffect(() => {
    if (!markerRef.current) return;
    dragEndRef.current?.remove();
    dragEndRef.current = onDragEnd ? markerRef.current.addListener('dragend', onDragEnd) : null;
  }, [onDragEnd]);

  return null;
}
