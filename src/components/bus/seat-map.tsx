'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Armchair, CheckCircle2, AlertCircle } from 'lucide-react';

export type SeatStatus = 'available' | 'booked' | 'pending' | 'selected' | 'disabled';

interface SeatMapProps {
    busClass?: 'classic' | 'vip' | '50' | '30' | '18' | string;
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
    
    const renderSeatNode = (id: string, label?: string, type: 'seat' | 'driver' | 'door' | 'aisle' = 'seat') => {
        if (type === 'aisle') return <div key={id} className="w-4 h-10 flex items-center justify-center text-[8px] font-black text-muted-foreground/20 uppercase">I</div>;
        
        if (type === 'driver') {
            return (
                <div key={id} className="w-full aspect-square rounded-lg border-2 border-dashed border-border/50 bg-secondary/30 flex items-center justify-center opacity-40">
                    <span className="text-[8px] font-black uppercase tracking-tighter">DR</span>
                </div>
            );
        }

        if (type === 'door') {
            return (
                <div key={id} className="w-full aspect-square rounded-lg border border-transparent bg-transparent flex items-center justify-center opacity-40">
                    <span className="text-[8px] font-black text-muted-foreground/20 uppercase tracking-widest">DW</span>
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
        
        // Row 1: DR | DR | DR | Aisle | 2 | 3
        rows.push(
            <div key="r1" className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                {renderSeatNode('dr1', 'DR', 'driver')}
                {renderSeatNode('dr2', 'DR', 'driver')}
                {renderSeatNode('dr3', 'DR', 'driver')}
                {renderSeatNode('a1', '', 'aisle')}
                {renderSeatNode('2')}
                {renderSeatNode('3')}
            </div>
        );

        // Row 2 & 3: 3 seats | Aisle | 2 seats
        let seatNum = 4;
        for (let r = 2; r <= 3; r++) {
            rows.push(
                <div key={`r${r}`} className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(`a${r}`, '', 'aisle')}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                </div>
            );
        }

        // Row 4: 14 | 15 | 16 | Aisle | DW | DW
        rows.push(
            <div key="r4" className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode('a4', '', 'aisle')}
                {renderSeatNode('dw1', 'DW', 'door')}
                {renderSeatNode('dw2', 'DW', 'door')}
            </div>
        );

        // Rows 5-13: 3 seats | Aisle | 2 seats
        for (let r = 5; r <= 13; r++) {
            rows.push(
                <div key={`r${r}`} className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(`a${r}`, '', 'aisle')}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                </div>
            );
        }

        // Row 14: 62 | 63 | 64 | Aisle | DW | DW
        rows.push(
            <div key="r14" className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode('a14', '', 'aisle')}
                {renderSeatNode('dw3', 'DW', 'door')}
                {renderSeatNode('dw4', 'DW', 'door')}
            </div>
        );

        // Row 15 & 16: 3 seats | Aisle | 2 seats
        for (let r = 15; r <= 16; r++) {
            rows.push(
                <div key={`r${r}`} className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(`a${r}`, '', 'aisle')}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                </div>
            );
        }

        // Row 17: Rear Bench (75-80)
        rows.push(
            <div key="r17" className="grid grid-cols-6 gap-2 items-center">
                {renderSeatNode('75')}
                {renderSeatNode('76')}
                {renderSeatNode('77')}
                {renderSeatNode('78')}
                {renderSeatNode('79')}
                {renderSeatNode('80')}
            </div>
        );

        return rows;
    };

    const renderVIPLayout = () => {
        const rows = [];
        // Row 1: Entrance
        rows.push(
            <div key="v1" className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                {renderSeatNode('d1', 'DR', 'driver')}
                {renderSeatNode('d2', 'DR', 'driver')}
                {renderSeatNode('d3', 'DR', 'driver')}
                {renderSeatNode('a1', '', 'aisle')}
                {renderSeatNode('dw1', 'DW', 'door')}
                {renderSeatNode('dw2', 'DW', 'door')}
            </div>
        );

        // Row 2
        rows.push(
            <div key="v2" className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                {renderSeatNode('2')}
                {renderSeatNode('3')}
                {renderSeatNode('d4', 'DR', 'driver')}
                {renderSeatNode('a2', '', 'aisle')}
                {renderSeatNode('4')}
                {renderSeatNode('5')}
            </div>
        );

        let seatNum = 6;
        // Rows 3-8
        for (let r = 3; r <= 8; r++) {
            rows.push(
                <div key={`v${r}`} className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(`a${r}`, '', 'aisle')}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                </div>
            );
        }

        // Row 9: Mid-Door
        rows.push(
            <div key="v9" className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode(String(seatNum++))}
                {renderSeatNode('a9', '', 'aisle')}
                {renderSeatNode('dw_mid1', 'DW', 'door')}
                {renderSeatNode('dw_mid2', 'DW', 'door')}
            </div>
        );

        // Rows 10-14
        for (let r = 10; r <= 14; r++) {
            rows.push(
                <div key={`v${r}`} className="grid grid-cols-[1fr_1fr_1fr_20px_1fr_1fr] gap-2 items-center">
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(`a${r}`, '', 'aisle')}
                    {renderSeatNode(String(seatNum++))}
                    {renderSeatNode(String(seatNum++))}
                </div>
            );
        }

        // Row 15: Rear Bench
        rows.push(
            <div key="v15" className="grid grid-cols-6 gap-2 items-center">
                {renderSeatNode('60')}
                {renderSeatNode('61')}
                {renderSeatNode('62')}
                {renderSeatNode('63')}
                {renderSeatNode('64')}
                {renderSeatNode('65')}
            </div>
        );

        return rows;
    };

    const renderPlaceholder = (count: string) => (
        <div className="flex flex-col items-center justify-center py-20 bg-secondary/30 rounded-[2rem] border-2 border-dashed border-border/50 text-center space-y-4">
            <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <AlertCircle size={24} />
            </div>
            <div className="space-y-1 px-6">
                <h4 className="text-sm font-black uppercase tracking-tighter text-foreground">Manifest Pending</h4>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                    The deck plan for {count}-seater assets is being finalized. Standard manifest collection is still active.
                </p>
            </div>
        </div>
    );

    return (
        <div className="flex flex-col gap-8 w-full max-w-sm mx-auto">
            <div className="flex items-center justify-around p-4 bg-secondary/30 rounded-2xl border border-border/50 backdrop-blur-sm">
                <div className="flex items-center gap-2">
                    <div className="size-4 rounded-md border-2 border-border bg-card"></div>
                    <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Open</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="size-4 rounded-md border-2 border-primary/20 bg-primary/10"></div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">Booked</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="size-4 rounded-md bg-amber-500"></div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-amber-600">Pending</span>
                </div>
            </div>

            <div className="bg-card/50 rounded-[2.5rem] p-8 border border-border/50 shadow-inner space-y-3">
                <div className="flex justify-center mb-10 opacity-20">
                    <div className="size-12 rounded-xl border-2 border-dashed border-foreground flex items-center justify-center">
                        <Armchair size={24} />
                    </div>
                </div>
                
                <div className="space-y-3">
                    {busClass === 'vip' ? renderVIPLayout() : (busClass === 'classic' ? renderClassicLayout() : renderPlaceholder(busClass || 'Custom'))}
                </div>
            </div>

            {!isAdmin && selectedSeats.length > 0 && (
                <div className="fixed bottom-32 left-6 right-6 z-50 animate-in slide-in-from-bottom-10 duration-700">
                    <div className="bg-primary p-6 rounded-[2rem] shadow-2xl shadow-primary/40 flex items-center justify-between text-white border border-white/10 overflow-hidden relative">
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full animate-[infinite-scroll_3s_linear_infinite]"></div>
                        <div className="flex flex-col gap-1 relative z-10">
                            <span className="text-[9px] font-black uppercase tracking-[0.2em] opacity-60">Manifest Selection</span>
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
