'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Armchair, CheckCircle2 } from 'lucide-react';

export type SeatStatus = 'available' | 'booked' | 'pending' | 'selected' | 'disabled';

interface SeatMapProps {
    busClass?: 'classic' | 'vip';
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
    isAdmin = false
}: SeatMapProps) {
    
    const renderSeat = (id: string, label?: string, type: 'seat' | 'driver' | 'door' | 'aisle' = 'seat') => {
        if (type === 'aisle') return <div key={id} className="w-4 h-10 flex items-center justify-center text-[8px] font-black text-muted-foreground/20 uppercase">|</div>;
        
        if (type === 'driver') {
            return (
                <div key={id} className="w-full aspect-square rounded-lg border-2 border-dashed border-border/50 bg-secondary/30 flex items-center justify-center opacity-40">
                    <span className="text-[10px] font-black uppercase tracking-tighter">DR</span>
                </div>
            );
        }

        if (type === 'door') {
            return (
                <div key={id} className="w-full aspect-square rounded-lg border border-transparent bg-transparent flex items-center justify-center">
                    <span className="text-[10px] font-black text-muted-foreground/20 uppercase tracking-widest">DW</span>
                </div>
            );
        }

        const isBooked = bookedSeats.includes(id);
        const isPending = pendingSeats.includes(id);
        const isSelected = selectedSeats.includes(id);

        let status: SeatStatus = 'available';
        if (isBooked) status = 'booked';
        else if (isPending) status = 'pending';
        else if (isSelected) status = 'selected';

        return (
            <button
                key={id}
                type="button"
                disabled={!isAdmin && (isBooked || isPending)}
                onClick={() => onSeatClick(id)}
                className={cn(
                    "w-full aspect-square rounded-lg border-2 text-[10px] font-black transition-all duration-300 relative group flex items-center justify-center",
                    status === 'available' && "bg-card border-border hover:border-primary hover:text-primary active:scale-90",
                    status === 'selected' && "bg-primary border-primary text-white shadow-lg shadow-primary/30",
                    status === 'booked' && "bg-primary/10 border-primary/20 text-primary opacity-60 line-through",
                    status === 'pending' && "bg-amber-500 border-amber-500 text-white shadow-lg shadow-amber-500/20"
                )}
            >
                {label || id}
                {(status === 'selected' || (isAdmin && isPending)) && (
                    <div className="absolute -top-1 -right-1 size-3 bg-white rounded-full flex items-center justify-center border border-primary">
                        <CheckCircle2 className={cn("size-2", status === 'selected' ? "text-primary" : "text-amber-500")} />
                    </div>
                )}
            </button>
        );
    };

    const renderClassicLayout = () => {
        const rows = [];
        // Row 1: DR DR DR | | 2 3
        rows.push(
            <div key="r1" className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                {renderSeat('d1', 'DR', 'driver')}
                {renderSeat('d2', 'DR', 'driver')}
                {renderSeat('d3', 'DR', 'driver')}
                {renderSeat('a1', '', 'aisle')}
                {renderSeat('2')}
                {renderSeat('3')}
            </div>
        );

        // Rows 2 - 15: (Standard 3 | | 2 layout)
        let seatNum = 4;
        for (let r = 2; r <= 15; r++) {
            const isDoorRow = r === 4 || r === 13; 
            rows.push(
                <div key={`r${r}`} className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                    {renderSeat(String(seatNum++))}
                    {renderSeat(String(seatNum++))}
                    {renderSeat(String(seatNum++))}
                    {renderSeat(`a${r}`, '', 'aisle')}
                    {isDoorRow ? renderSeat(`dw${r}`, 'DW', 'door') : renderSeat(String(seatNum++))}
                    {isDoorRow ? renderSeat(`dw${r}b`, 'DW', 'door') : renderSeat(String(seatNum++))}
                </div>
            );
        }

        // Row 16: Last Row (Full 6 seats)
        rows.push(
            <div key="r16" className="grid grid-cols-6 gap-2 items-center">
                {renderSeat('75')}
                {renderSeat('76')}
                {renderSeat('77')}
                {renderSeat('78')}
                {renderSeat('79')}
                {renderSeat('80')}
            </div>
        );
        return rows;
    };

    const renderVIPLayout = () => {
        const rows = [];
        // Row 1: DR DR | | 1
        rows.push(
            <div key="v1" className="grid grid-cols-[1fr_1fr_20px_1fr] gap-4 items-center">
                {renderSeat('d1', 'DR', 'driver')}
                {renderSeat('d2', 'DR', 'driver')}
                {renderSeat('a1', '', 'aisle')}
                {renderSeat('1')}
            </div>
        );

        // Rows 2 - 10: (2 | | 1 layout)
        let seatNum = 2;
        for (let r = 2; r <= 10; r++) {
            rows.push(
                <div key={`v${r}`} className="grid grid-cols-[1fr_1fr_20px_1fr] gap-4 items-center">
                    {renderSeat(String(seatNum++))}
                    {renderSeat(String(seatNum++))}
                    {renderSeat(`a${r}`, '', 'aisle')}
                    {renderSeat(String(seatNum++))}
                </div>
            );
        }

        // Last Row: (Full 4 seats)
        rows.push(
            <div key="v11" className="grid grid-cols-4 gap-4 items-center">
                {renderSeat('29')}
                {renderSeat('30')}
                {renderSeat('31')}
                {renderSeat('32')}
            </div>
        );
        return rows;
    };

    return (
        <div className="flex flex-col gap-8 w-full max-w-sm mx-auto">
            {/* Legend Node */}
            <div className="flex items-center justify-around p-4 bg-secondary/30 rounded-2xl border border-border/50 backdrop-blur-sm">
                <div className="flex items-center gap-2">
                    <div className="size-4 rounded-md border-2 border-border bg-card"></div>
                    <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Available</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="size-4 rounded-md border-2 border-primary/20 bg-primary/10"></div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">Booked</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="size-4 rounded-md bg-amber-500 shadow-sm shadow-amber-500/20"></div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-amber-600">Pending</span>
                </div>
            </div>

            {/* Manifest Map */}
            <div className="bg-card/50 rounded-[2.5rem] p-8 border border-border/50 shadow-inner space-y-3">
                <div className="flex justify-center mb-10 opacity-20">
                    <div className="size-12 rounded-xl border-2 border-dashed border-foreground flex items-center justify-center">
                        <Armchair size={24} />
                    </div>
                </div>
                
                <div className="space-y-3">
                    {busClass === 'classic' ? renderClassicLayout() : renderVIPLayout()}
                </div>
            </div>

            {!isAdmin && selectedSeats.length > 0 && (
                <div className="fixed bottom-32 left-6 right-6 z-50 animate-in slide-in-from-bottom-10 duration-700">
                    <div className="bg-primary p-6 rounded-[2rem] shadow-2xl shadow-primary/40 flex items-center justify-between text-white border border-white/10 overflow-hidden relative">
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full animate-[infinite-scroll_3s_linear_infinite]"></div>
                        <div className="flex flex-col gap-1 relative z-10">
                            <span className="text-[9px] font-black uppercase tracking-[0.2em] opacity-60">Selected Manifest</span>
                            <p className="text-sm font-black tracking-tighter uppercase">{selectedSeats.length} Seats: {selectedSeats.join(', ')}</p>
                        </div>
                        <div className="text-right relative z-10">
                            <span className="text-[9px] font-black uppercase tracking-[0.2em] opacity-60">Settlement</span>
                            <p className="text-2xl font-black tracking-tighter">₣{(selectedSeats.length * pricePerSeat).toLocaleString()}</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}