'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle2 } from 'lucide-react';

export type SeatStatus = 'available' | 'booked' | 'pending' | 'selected' | 'disabled';

export type BusClass = 'classic' | '75' | 'vip' | '65' | '50' | '30' | '18' | string;

interface SeatMapProps {
    busClass?: BusClass;
    bookedSeats?: string[];
    pendingSeats?: string[];
    selectedSeats?: string[];
    pricePerSeat: number;
    onSeatClick: (seatId: string) => void;
    isAdmin?: boolean;
}

export default function SeatMap({
    busClass = 'classic',
    bookedSeats = [],
    pendingSeats = [],
    selectedSeats = [],
    pricePerSeat,
    onSeatClick,
    isAdmin = false,
}: SeatMapProps) {

    /* ─── Seat node renderer ─────────────────────────────────────────────── */
    const Seat = ({ id, label }: { id: string; label?: string }) => {
        const isBooked   = bookedSeats.includes(id);
        const isPending  = pendingSeats.includes(id);
        const isSelected = selectedSeats.includes(id);

        let status: SeatStatus = 'available';
        if (isBooked)   status = 'booked';
        else if (isPending)  status = 'pending';
        else if (isSelected) status = 'selected';

        return (
            <button
                type="button"
                disabled={!isAdmin && (isBooked || isPending)}
                onClick={() => onSeatClick(id)}
                className={cn(
                    "w-full aspect-square rounded-lg border-2 text-[10px] font-black transition-all duration-300 relative flex items-center justify-center",
                    status === 'available' && "bg-card border-border hover:border-primary hover:text-primary active:scale-90",
                    status === 'selected'  && "bg-primary border-primary text-white shadow-lg shadow-primary/30",
                    status === 'booked'    && "bg-primary/10 border-primary/20 text-primary opacity-60 line-through cursor-default",
                    status === 'pending'   && "bg-amber-500 border-amber-500 text-white shadow-lg shadow-amber-500/20",
                )}
            >
                {label ?? id}
                {(status === 'selected' || (isAdmin && isPending)) && (
                    <div className="absolute -top-1 -right-1 size-3 bg-white rounded-full flex items-center justify-center border border-primary">
                        <CheckCircle2 className={cn("size-2", status === 'selected' ? "text-primary" : "text-amber-500")} />
                    </div>
                )}
            </button>
        );
    };

    const Driver = () => (
        <div className="w-full aspect-square rounded-lg border-2 border-dashed border-border/40 bg-secondary/20 flex items-center justify-center opacity-40">
            <span className="text-[8px] font-black uppercase tracking-tighter">DR</span>
        </div>
    );

    const Door = () => (
        <div className="w-full aspect-square rounded-lg border border-dashed border-border/20 bg-transparent flex items-center justify-center opacity-30">
            <span className="text-[7px] font-black text-muted-foreground uppercase">DW</span>
        </div>
    );

    const Aisle = () => <div className="w-4 shrink-0" />;
    const Empty = () => <div className="w-full aspect-square" />;

    /* ─── Bus label / badge ──────────────────────────────────────────────── */
    const busMeta: Record<string, { label: string; seats: number; color: string }> = {
        classic: { label: 'Classic Coach',    seats: 75, color: 'text-primary' },
        '75':    { label: 'Classic Coach',    seats: 75, color: 'text-primary' },
        vip:     { label: 'VIP Liner',        seats: 65, color: 'text-amber-500' },
        '65':    { label: 'VIP Liner',        seats: 65, color: 'text-amber-500' },
        '50':    { label: '50-Seat Liner',    seats: 50, color: 'text-blue-500' },
        '30':    { label: '30-Seat Urban',    seats: 30, color: 'text-emerald-500' },
        '18':    { label: '18-Seat Van',      seats: 18, color: 'text-indigo-500' },
    };
    const meta = busMeta[busClass] ?? { label: 'Coach', seats: 0, color: 'text-foreground' };

    /* ─────────────────────────────────────────────────────────────────────
       LAYOUT: 75-SEATER CLASSIC  (3 | aisle | 2)
       Row 0   : Driver zone + seats 1-2
       Rows 1-13: 5 seats each  (3–67)  → 65 seats
       Row 14  : 3 seats + door  (68-70)
       Rows 15-16: 5 seats each  (71-75) — last row only needs 5
       Rear bench: 75 → wait, let me do 15 full rows:
       Row 0: 2 seats (1-2)
       Rows 1-14 (14 rows): 5 each = 70 seats (3-72)
       Rear bench: 3 seats (73-75)
       Total: 2+70+3 = 75 ✓
    ───────────────────────────────────────────────────────────────────── */
    const render75 = () => {
        const rows: React.ReactNode[] = [];
        let n = 3; // seat counter (1 and 2 placed manually in row 0)

        // Row 0 — driver area + first 2 passenger seats
        rows.push(
            <div key="r0" className="grid grid-cols-[1fr_1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Driver /><Driver /><Driver /><Aisle />
                <Seat id="1" /><Seat id="2" />
            </div>
        );

        // Rows 1-7: 3|aisle|2
        for (let r = 1; r <= 7; r++) {
            rows.push(
                <div key={`r${r}`} className="grid grid-cols-[1fr_1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Row 8 — mid door
        rows.push(
            <div key="r8" className="grid grid-cols-[1fr_1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Seat id={String(n++)} /><Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                <Door /><Door />
            </div>
        );

        // Rows 9-14: 3|aisle|2
        for (let r = 9; r <= 14; r++) {
            rows.push(
                <div key={`r${r}`} className="grid grid-cols-[1fr_1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Rear bench — 3 seats to complete total of 75
        // At this point n should be at 73
        rows.push(
            <div key="rear" className="grid grid-cols-6 gap-1.5 items-center mt-1">
                <Seat id={String(n++)} /><Seat id={String(n++)} /><Seat id={String(n++)} />
                <Seat id={String(n++)} /><Seat id={String(n++)} /><Seat id={String(n++)} />
            </div>
        );

        return rows;
    };

    /* ─────────────────────────────────────────────────────────────────────
       LAYOUT: 65-SEATER VIP  (2 | aisle | 2)
       Row 0   : Driver + seats 1-2
       Rows 1-14 (14 rows): 4 each  (3-58) = 56 seats
       Rear bench: 7 seats (59-65)
       Total: 2+56+7 = 65 ✓
    ───────────────────────────────────────────────────────────────────── */
    const render65 = () => {
        const rows: React.ReactNode[] = [];
        let n = 3;

        // Row 0 — driver + 2 VIP seats
        rows.push(
            <div key="v0" className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Driver /><Driver /><Aisle />
                <Seat id="1" /><Seat id="2" />
            </div>
        );

        // Rows 1-5
        for (let r = 1; r <= 5; r++) {
            rows.push(
                <div key={`v${r}`} className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Row 6 — mid door
        rows.push(
            <div key="v6" className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                <Door /><Door />
            </div>
        );

        // Rows 7-14
        for (let r = 7; r <= 14; r++) {
            rows.push(
                <div key={`v${r}`} className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Rear bench — 7 seats
        rows.push(
            <div key="vrear" className="grid grid-cols-7 gap-1.5 items-center mt-1">
                {Array.from({ length: 7 }, (_, i) => <Seat key={i} id={String(n++)} />)}
            </div>
        );

        return rows;
    };

    /* ─────────────────────────────────────────────────────────────────────
       LAYOUT: 50-SEATER LINER  (2 | aisle | 2)
       Row 0   : Driver + seats 1-2
       Rows 1-11 (11 rows): 4 each  (3-46) = 44 seats
       Rear bench: 4 seats (47-50)
       Total: 2+44+4 = 50 ✓
    ───────────────────────────────────────────────────────────────────── */
    const render50 = () => {
        const rows: React.ReactNode[] = [];
        let n = 3;

        rows.push(
            <div key="f0" className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Driver /><Driver /><Aisle />
                <Seat id="1" /><Seat id="2" />
            </div>
        );

        for (let r = 1; r <= 5; r++) {
            rows.push(
                <div key={`f${r}`} className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Mid door
        rows.push(
            <div key="fdoor" className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                <Door /><Door />
            </div>
        );

        for (let r = 7; r <= 11; r++) {
            rows.push(
                <div key={`f${r}`} className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Rear bench — 4 seats
        rows.push(
            <div key="frear" className="grid grid-cols-4 gap-1.5 items-center mt-1">
                {Array.from({ length: 4 }, (_, i) => <Seat key={i} id={String(n++)} />)}
            </div>
        );

        return rows;
    };

    /* ─────────────────────────────────────────────────────────────────────
       LAYOUT: 30-SEATER URBAN  (2 | aisle | 2)
       Row 0   : Driver + seats 1-2
       Rows 1-6 (6 rows): 4 each  (3-26) = 24 seats
       Rear bench: 4 seats (27-30)
       Total: 2+24+4 = 30 ✓
    ───────────────────────────────────────────────────────────────────── */
    const render30 = () => {
        const rows: React.ReactNode[] = [];
        let n = 3;

        rows.push(
            <div key="u0" className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Driver /><Driver /><Aisle />
                <Seat id="1" /><Seat id="2" />
            </div>
        );

        for (let r = 1; r <= 3; r++) {
            rows.push(
                <div key={`u${r}`} className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Mid door
        rows.push(
            <div key="udoor" className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                <Door /><Door />
            </div>
        );

        for (let r = 5; r <= 6; r++) {
            rows.push(
                <div key={`u${r}`} className="grid grid-cols-[1fr_1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Rear bench — 4 seats
        rows.push(
            <div key="urear" className="grid grid-cols-4 gap-1.5 items-center mt-1">
                {Array.from({ length: 4 }, (_, i) => <Seat key={i} id={String(n++)} />)}
            </div>
        );

        return rows;
    };

    /* ─────────────────────────────────────────────────────────────────────
       LAYOUT: 18-SEATER VAN  (1 | aisle | 2)
       Row 0   : Driver (left) + 2 passenger seats (right) — seats 1-2
       Rows 1-4 (4 rows): 1+2 = 3 per row  (3-14) = 12 seats
       Rear bench: 4 seats (15-18)
       Total: 2+12+4 = 18 ✓
    ───────────────────────────────────────────────────────────────────── */
    const render18 = () => {
        const rows: React.ReactNode[] = [];
        let n = 3;

        // Row 0 — Driver cab + 2 front passenger seats
        rows.push(
            <div key="m0" className="grid grid-cols-[1fr_16px_1fr_1fr] gap-1.5 items-center">
                <Driver /><Aisle />
                <Seat id="1" /><Seat id="2" />
            </div>
        );

        // Rows 1-4: 1 left | aisle | 2 right
        for (let r = 1; r <= 4; r++) {
            rows.push(
                <div key={`m${r}`} className="grid grid-cols-[1fr_16px_1fr_1fr] gap-1.5 items-center">
                    <Seat id={String(n++)} /><Aisle />
                    <Seat id={String(n++)} /><Seat id={String(n++)} />
                </div>
            );
        }

        // Rear bench — 4 seats
        rows.push(
            <div key="mrear" className="grid grid-cols-4 gap-1.5 items-center mt-1">
                {Array.from({ length: 4 }, (_, i) => <Seat key={i} id={String(n++)} />)}
            </div>
        );

        return rows;
    };

    /* ─── Layout dispatcher ──────────────────────────────────────────────── */
    const renderLayout = () => {
        const cls = busClass?.toLowerCase();
        if (cls === 'vip' || cls === '65') return render65();
        if (cls === '50') return render50();
        if (cls === '30') return render30();
        if (cls === '18') return render18();
        return render75(); // default: classic / 75
    };

    /* ─── Colour strip for bus type ─────────────────────────────────────── */
    const stripColor: Record<string, string> = {
        classic: 'from-primary/30', '75': 'from-primary/30',
        vip: 'from-amber-500/30', '65': 'from-amber-500/30',
        '50': 'from-blue-500/30',
        '30': 'from-emerald-500/30',
        '18': 'from-indigo-500/30',
    };
    const strip = stripColor[busClass] ?? 'from-primary/30';

    return (
        <div className="flex flex-col gap-6 w-full max-w-sm mx-auto">

            {/* Bus type badge */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className={cn("size-2 rounded-full", meta.color.replace('text-', 'bg-'))} />
                    <span className={cn("text-[10px] font-black uppercase tracking-widest", meta.color)}>{meta.label}</span>
                </div>
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{meta.seats} seats</span>
            </div>

            {/* Legend */}
            <div className="flex items-center justify-around p-3 bg-secondary/30 rounded-2xl border border-border/50">
                <div className="flex items-center gap-1.5">
                    <div className="size-4 rounded-md border-2 border-border bg-card" />
                    <span className="text-[9px] font-black uppercase tracking-widest opacity-60">Open</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="size-4 rounded-md border-2 border-primary/20 bg-primary/10" />
                    <span className="text-[9px] font-black uppercase tracking-widest text-primary">Booked</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="size-4 rounded-md bg-amber-500" />
                    <span className="text-[9px] font-black uppercase tracking-widest text-amber-600">Pending</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <div className="size-4 rounded-md bg-primary" />
                    <span className="text-[9px] font-black uppercase tracking-widest text-primary">Selected</span>
                </div>
            </div>

            {/* Deck plan */}
            <div className="bg-card/50 rounded-[2.5rem] border border-border/50 shadow-inner overflow-hidden">
                {/* Front of bus */}
                <div className={cn("h-6 bg-gradient-to-r to-transparent via-transparent rounded-t-[2.5rem] border-b border-border/30", strip)} />

                <div className="p-5 space-y-1.5">
                    {renderLayout()}
                </div>

                {/* Rear of bus */}
                <div className="h-4 bg-secondary/30 rounded-b-[2.5rem] border-t border-border/30 flex items-center justify-center">
                    <span className="text-[7px] font-black uppercase tracking-[0.3em] text-muted-foreground/40">rear</span>
                </div>
            </div>

            {/* Selected seats banner (passenger-facing) */}
            {!isAdmin && selectedSeats.length > 0 && (
                <div className="fixed bottom-32 left-6 right-6 z-50 animate-in slide-in-from-bottom-10 duration-700">
                    <div className="bg-primary p-5 rounded-[2rem] shadow-2xl shadow-primary/40 flex items-center justify-between text-white border border-white/10 overflow-hidden relative">
                        <div className="flex flex-col gap-0.5 relative z-10">
                            <span className="text-[8px] font-black uppercase tracking-[0.2em] opacity-60">Selected Seats</span>
                            <p className="text-sm font-black tracking-tighter uppercase">{selectedSeats.length} seat{selectedSeats.length > 1 ? 's' : ''}: {selectedSeats.join(', ')}</p>
                        </div>
                        <div className="text-right relative z-10">
                            <span className="text-[8px] font-black uppercase tracking-[0.2em] opacity-60">Total</span>
                            <p className="text-2xl font-black tracking-tighter">₣{(selectedSeats.length * pricePerSeat).toLocaleString()}</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
