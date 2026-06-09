'use client';

/**
 * @fileOverview EataLyft — AdvancedMarker
 *
 * Drop-in replacement for the deprecated `MarkerF` from @react-google-maps/api.
 * Uses the standard `google.maps.Marker` class — no Map ID required, no
 * AdvancedMarkerElement dependency, compatible with the raster map renderer.
 *
 * ── Migration from MarkerF ────────────────────────────────────────────────
 * Replace every <MarkerF ...> with <AdvancedMarker ...>.
 * The `icon` prop accepts exactly the same shapes as `google.maps.Icon` and
 * `google.maps.Symbol` so no other prop changes are needed in calling code.
 *
 *   // Before
 *   <MarkerF position={pos} icon={{ url: '/car.svg', scaledSize: new Size(44,44) }} onClick={fn} />
 *
 *   // After
 *   <AdvancedMarker position={pos} icon={{ url: '/car.svg', scaledSize: new Size(44,44) }} onClick={fn} />
 *
 * ── Supported icon formats ────────────────────────────────────────────────
 * 1. URL icon:   { url, scaledSize?, anchor? }  — same as google.maps.Icon
 * 2. Symbol:     { path, fillColor, strokeColor, scale, anchor? }
 * 3. Plain URL string:  icon="/foo.svg"
 * 4. Omitted:    renders the default red Google pin
 *
 * ── Requirements ─────────────────────────────────────────────────────────
 * • Must be a child of <GoogleMap> (reads map via useGoogleMap() context).
 * • No Map ID required — works with the standard raster renderer.
 */

import { useEffect, useRef } from 'react';
import { useGoogleMap } from '@react-google-maps/api';

// ── Types ─────────────────────────────────────────────────────────────────

export interface AdvancedMarkerProps {
  /** Geographic position. */
  position: google.maps.LatLngLiteral;
  title?: string;
  zIndex?: number;
  /** 0–1 opacity. */
  opacity?: number;
  /** Makes the marker draggable. */
  draggable?: boolean;
  onClick?: () => void;
  onDragStart?: (e: google.maps.MapMouseEvent) => void;
  onDragEnd?: (e: google.maps.MapMouseEvent) => void;
  /**
   * Icon — accepts the same value as the `icon` prop on the old `MarkerF`:
   *   • string URL
   *   • google.maps.Icon  ({ url, scaledSize?, anchor? })
   *   • google.maps.Symbol ({ path, fillColor, strokeColor, scale, ... })
   */
  icon?: string | google.maps.Icon | google.maps.Symbol;
}

// ── Component ─────────────────────────────────────────────────────────────

export function AdvancedMarker({
  position,
  title,
  zIndex,
  opacity,
  draggable = false,
  onClick,
  onDragStart,
  onDragEnd,
  icon,
}: AdvancedMarkerProps) {
  const map           = useGoogleMap();
  const markerRef     = useRef<google.maps.Marker | null>(null);
  const clickRef      = useRef<google.maps.MapsEventListener | null>(null);
  const dragStartRef  = useRef<google.maps.MapsEventListener | null>(null);
  const dragEndRef    = useRef<google.maps.MapsEventListener | null>(null);

  // ── Create / destroy ──────────────────────────────────────────────────
  useEffect(() => {
    if (!map || typeof window === 'undefined' || !window.google?.maps) return;

    const marker = new window.google.maps.Marker({
      map,
      position,
      title,
      zIndex,
      opacity,
      draggable,
      icon,
    });

    if (onClick)    clickRef.current     = marker.addListener('click',     onClick);
    if (onDragStart) dragStartRef.current = marker.addListener('dragstart', onDragStart);
    if (onDragEnd)   dragEndRef.current   = marker.addListener('dragend',   onDragEnd);

    markerRef.current = marker;

    return () => {
      clickRef.current?.remove();     clickRef.current     = null;
      dragStartRef.current?.remove(); dragStartRef.current = null;
      dragEndRef.current?.remove();   dragEndRef.current   = null;
      markerRef.current?.setMap(null);
      markerRef.current = null;
    };
    // Fine-grained effects below handle individual prop updates without
    // recreating the marker on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  // ── Live position ─────────────────────────────────────────────────────
  useEffect(() => {
    markerRef.current?.setPosition(position);
  }, [position]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── zIndex ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (zIndex !== undefined) markerRef.current?.setZIndex(zIndex);
  }, [zIndex]);

  // ── opacity ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (opacity !== undefined) markerRef.current?.setOpacity(opacity);
  }, [opacity]);

  // ── draggable ─────────────────────────────────────────────────────────
  useEffect(() => {
    markerRef.current?.setDraggable(draggable);
  }, [draggable]);

  // ── icon ──────────────────────────────────────────────────────────────
  useEffect(() => {
    markerRef.current?.setIcon(icon ?? null);
  }, [icon]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── onClick ───────────────────────────────────────────────────────────
  useEffect(() => {
    clickRef.current?.remove();
    clickRef.current = onClick && markerRef.current
      ? markerRef.current.addListener('click', onClick)
      : null;
  }, [onClick]);

  // ── onDragStart ───────────────────────────────────────────────────────
  useEffect(() => {
    dragStartRef.current?.remove();
    dragStartRef.current = onDragStart && markerRef.current
      ? markerRef.current.addListener('dragstart', onDragStart)
      : null;
  }, [onDragStart]);

  // ── onDragEnd ─────────────────────────────────────────────────────────
  useEffect(() => {
    dragEndRef.current?.remove();
    dragEndRef.current = onDragEnd && markerRef.current
      ? markerRef.current.addListener('dragend', onDragEnd)
      : null;
  }, [onDragEnd]);

  return null;
}
