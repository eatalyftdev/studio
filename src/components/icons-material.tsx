'use client';

import React from 'react';

/**
 * A wrapper component for Material Symbols Outlined icons to ensure 
 * consistent rendering across the app.
 */
export const MaterialIcon = ({ name, className }: { name: string, className?: string }) => (
    <span className={cn("material-symbols-outlined", className)}>
        {name}
    </span>
);

import { cn } from '@/lib/utils';

export const TripOrigin = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>trip_origin</span>;
export const LocationOn = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>location_on</span>;
export const Calendar = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>calendar_today</span>;
export const Schedule = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>schedule</span>;
export const DirectionsBus = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>directions_bus</span>;
export const CheckCircle = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>check_circle</span>;
export const Bolt = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>bolt</span>;
export const EventSeat = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>event_seat</span>;
export const Info = ({ className }: { className?: string }) => <span className={cn("material-symbols-outlined", className)}>info</span>;
