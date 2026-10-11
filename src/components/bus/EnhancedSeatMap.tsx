'use client';

import React, { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { CheckCircle2, ChevronUp, ChevronDown, Lock, BedDouble, User, Shield } from 'lucide-react';
import { SeatStatus, SeatType, BusSeat, BusClass } from '@/lib/types/bus';

interface EnhancedSeatMapProps {
  busClass?: string;
  seats: BusSeat[];
  selectedSeats: string[];
  pricePerSeat: number;
  onSeatClick: (seatId: string) => void;
  onDeckChange?: (deck: 'lower' | 'upper') => void;
  currentDeck?: 'lower' | 'upper';
  isAdmin?: boolean;
  showLegend?: boolean;
  onSeatHover?: (seat: BusSeat | null) => void;
  maxSelection?: number;
  showPrice?: boolean;
}

const SEAT_TYPE_CONFIG: Record<string, { 
  icon: React.ReactNode; 
  label: string; 
  color: string; 
  bgColor: string;
  borderColor: string;
  requiresSpecialAccess?: boolean;
}> = {
  standard: {
    icon: null,
    label: 'Standard',
    color: 'text-foreground',
    bgColor: 'bg-card',
    borderColor: 'border-border',
  },
  female_quota: {
    icon: <User className="size-3" />,
    label: 'Female Quota',
    color: 'text-pink-600',
    bgColor: 'bg-pink-50',
    borderColor: 'border-pink-200',
    requiresSpecialAccess: true,
  },
  sleeper: {
    icon: <BedDouble className="size-3" />,
    label: 'Sleeper',
    color: 'text-amber-600',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-200',
  },
  admin_lock: {
    icon: <Lock className="size-3" />,
    label: 'Admin Lock',
    color: 'text-gray-600',
    bgColor: 'bg-gray-50',
    borderColor: 'border-gray-200',
    requiresSpecialAccess: true,
  },
  driver: {
    icon: <User className="size-3" />,
    label: 'Driver',
    color: 'text-gray-500',
    bgColor: 'bg-gray-100',
    borderColor: 'border-gray-300',
    requiresSpecialAccess: true,
  },
};

const DECK_CONFIG: Record<string, { label: string; icon: React.ReactNode }> = {
  lower: { label: 'Lower Deck', icon: <ChevronDown className="size-4" /> },
  upper: { label: 'Upper Deck', icon: <ChevronUp className="size-4" /> },
};

function SeatNode({
  seat,
  isSelected,
  isAvailable,
  isAdmin,
  pricePerSeat,
  onClick,
  onHover,
}: {
  seat: BusSeat;
  isSelected: boolean;
  isAvailable: boolean;
  isAdmin: boolean;
  pricePerSeat: number;
  onClick: () => void;
  onHover: (seat: BusSeat | null) => void;
}) {
  const typeConfig = SEAT_TYPE_CONFIG[seat.seatType] || SEAT_TYPE_CONFIG.standard;
  const isBooked = seat.status === 'booked';
  const isPending = seat.status === 'reserved';
  const isBlocked = seat.status === 'blocked';

  let status: 'available' | 'booked' | 'reserved' | 'selected' | 'blocked' = 'available';
  if (isBooked) status = 'booked';
  else if (isPending) status = 'reserved';
  else if (seat.status === 'blocked') status = 'blocked';
  else if (isSelected) status = 'selected';

  const isSelectable = isAvailable && !isBooked && !isPending && !isBlocked && 
    (!seat.seatType || seat.seatType === 'standard' || isAdmin || seat.seatType !== 'admin_lock');

  const baseClasses = "aspect-square w-full rounded-lg border-2 text-[10px] font-black transition-all duration-200 relative flex items-center justify-center";
  
  let statusClasses = '';
  switch (status) {
    case 'available':
      statusClasses = isSelectable 
        ? 'bg-card border-border hover:border-primary hover:text-primary hover:bg-primary/5 active:scale-95 cursor-pointer'
        : 'bg-muted border-muted text-muted-foreground cursor-not-allowed opacity-50';
      break;
    case 'selected':
      statusClasses = 'bg-primary border-primary text-white shadow-lg shadow-primary/30 cursor-pointer';
      break;
    case 'booked':
      statusClasses = 'bg-primary/10 border-primary/20 text-primary opacity-60 cursor-not-allowed';
      break;
    case 'reserved':
      statusClasses = 'bg-amber-500 border-amber-500 text-white shadow-lg shadow-amber-500/20 cursor-not-allowed';
      break;
    case 'blocked':
      statusClasses = 'bg-muted border-muted text-muted-foreground cursor-not-allowed opacity-40';
      break;
  }

  const showCheckmark = isSelected || (isAdmin && seat.status === 'reserved');
  const checkColor = isSelected ? 'text-primary' : 'text-amber-500';

  return (
    <button
      type="button"
      disabled={!isSelectable && !isSelected && !isAdmin}
      onClick={onClick}
      onMouseEnter={() => onHover(seat)}
      onMouseLeave={() => onHover(null)}
      title={
        isBooked ? 'Seat taken' : 
        isPending ? 'Seat reserved' : 
        seat.seatType === 'female_quota' ? 'Female quota seat' :
        seat.seatType === 'sleeper' ? 'Sleeper berth' :
        seat.seatType === 'admin_lock' ? 'Admin locked seat' :
        seat.seatType === 'driver' ? 'Driver seat' :
        seat.seatNumber
      }
      className={cn(baseClasses, statusClasses)}
      aria-label={seat.seatNumber}
      aria-pressed={isSelected}
      aria-disabled={!isSelectable && !isSelected}
    >
      <div className="flex flex-col items-center justify-center h-full w-full">
        {typeConfig.icon && (
          <div className="absolute top-1 left-1 flex items-center justify-center">
            <span className={cn("size-3 rounded-full bg-white/90 backdrop-blur-sm", typeConfig.borderColor)}>
              {typeConfig.icon}
            </span>
          </div>
        )}
        <span className="relative z-10 flex-1 flex items-center justify-center">
          {seat.seatNumber}
        </span>
        {showCheckmark && (
          <div className="absolute -top-1 -right-1 size-4 bg-white rounded-full flex items-center justify-center border-2 border-white shadow-sm">
            <CheckCircle2 className={cn("size-2.5", checkColor)} />
          </div>
        )}
        {seat.seatType === 'sleeper' && !isSelected && !isBooked && (
          <div className="absolute bottom-1 right-1">
            <span className="text-[6px] font-bold bg-amber-500 text-white px-0.5 py-0.25 rounded">SLEEP</span>
          </div>
        )}
      </div>
    </button>
  );
}

function DeckTab({
  deck,
  isActive,
  seatCount,
  availableCount,
  onClick,
}: {
  deck: 'lower' | 'upper';
  isActive: boolean;
  seatCount: number;
  availableCount: number;
  onClick: () => void;
}) {
  const config = DECK_CONFIG[deck];
  
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all duration-200',
        isActive
          ? 'bg-primary text-white shadow-lg shadow-primary/30'
          : 'bg-card border border-border hover:bg-muted/50 text-muted-foreground'
      )}
      aria-selected={isActive}
      role="tab"
      aria-controls={`deck-${deck}`}
    >
      <span>{config.icon}</span>
      <span>{config.label}</span>
      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-background/80">
        <span className="text-green-600 font-bold">{availableCount}</span>
        <span className="text-muted-foreground">/{seatCount}</span>
      </span>
    </button>
  );
}

function SeatLegend({ seats }: { seats: BusSeat[] }) {
  const types = useMemo(() => {
    const types = new Map<string, { count: number; available: number }>();
    seats.forEach(seat => {
      const type = seat.seatType || 'standard';
      const existing = types.get(type) || { count: 0, available: 0 };
      existing.count++;
      if (seat.status === 'available') existing.available++;
      types.set(type, existing);
    });
    return types;
  }, [seats]);

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 p-3 bg-secondary/30 rounded-2xl border border-border/50">
      {Array.from(types.entries()).map(([type, counts]) => {
        const config = SEAT_TYPE_CONFIG[type] || SEAT_TYPE_CONFIG.standard;
        return (
          <div key={type} className="flex items-center gap-1.5">
            <div className={cn(
              "size-4 rounded-md border-2 flex items-center justify-center",
              type === 'booked' ? 'bg-primary/10 border-primary/20' : 
              type === 'available' ? 'bg-card border-border' : config.bgColor,
              config.borderColor
            )}>
              {config.icon}
            </div>
            <span className="text-[9px] font-black uppercase tracking-widest">{config.label}</span>
            <span className="text-[9px] font-black text-muted-foreground">
              {counts.available}/{counts.count}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function EnhancedSeatMap({
  busClass = 'classic',
  seats = [],
  selectedSeats = [],
  pricePerSeat,
  onSeatClick,
  onDeckChange,
  currentDeck = 'lower',
  isAdmin = false,
  showLegend = true,
  onSeatHover,
  maxSelection = 5,
  showPrice = true,
}: EnhancedSeatMapProps) {
  const [currentDeckState, setCurrentDeckState] = useState(currentDeck);
  const [hoveredSeat, setHoveredSeat] = useState<BusSeat | null>(null);

  // Filter seats by current deck
  const deckSeats = useMemo(() => 
    seats.filter(s => s.deck === currentDeckState), 
    [seats, currentDeckState]
  );

  // Group seats by row for rendering
  const seatRows = useMemo(() => {
    const rows: Map<number, BusSeat[]> = new Map();
    deckSeats.forEach(seat => {
      const row = seat.row ?? Math.floor((parseInt(seat.seatNumber) - 1) / 4);
      if (!rows.has(seat.row ?? 0)) rows.set(seat.row ?? 0, []);
      rows.get(seat.row ?? 0)!.push(seat);
    });
    return Array.from(rows.entries())
      .sort(([a], [b]) => a - b)
      .map(([rowNum, seats]) => seats.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)));
  }, [deckSeats]);

  // Count seats per deck
  const deckCounts = useMemo(() => {
    const counts = { lower: { total: 0, available: 0 }, upper: { total: 0, available: 0 } };
    seats.forEach(seat => {
      const deck = seat.deck || 'lower';
      counts[deck].total++;
      if (seat.status === 'available') counts[deck].available++;
    });
    return counts;
  }, [seats]);

  const handleDeckChange = (deck: 'lower' | 'upper') => {
    setCurrentDeckState(deck);
    onDeckChange?.(deck);
  };

  const handleSeatClick = (seatId: string) => {
    const seat = seats.find(s => s.seatNumber === seatId);
    if (!seat) return;
    
    // Check if seat is selectable
    const isAvailable = seat.status === 'available';
    const isSelectable = seat.status === 'available' && 
      (seat.seatType === 'standard' || seat.seatType === 'female_quota' || isAdmin);
    
    if (!isSelectable && !selectedSeats.includes(seatId)) return;
    
    onSeatClick(seatId);
  };

  const handleHover = (seat: BusSeat | null) => {
    setHoveredSeat(seat);
    onSeatHover?.(seat);
  };

  const availableCount = seats.filter(s => s.status === 'available').length;
  const selectedCount = selectedSeats.length;

  return (
    <div className="flex flex-col gap-4 w-full max-w-md mx-auto">
      {/* Deck selector */}
      {(seats.some(s => s.deck === 'upper') || seats.some(s => s.deck === 'lower')) && (
        <div className="flex items-center justify-center gap-2 p-2 bg-secondary/30 rounded-2xl border border-border/50">
          <DeckTab
            deck="lower"
            isActive={currentDeckState === 'lower'}
            seatCount={deckCounts.lower.total}
            availableCount={deckCounts.lower.available}
            onClick={() => handleDeckChange('lower')}
          />
          {seats.some(s => s.deck === 'upper') && (
            <DeckTab
              deck="upper"
              isActive={currentDeckState === 'upper'}
              seatCount={deckCounts.upper.total}
              availableCount={deckCounts.upper.available}
              onClick={() => handleDeckChange('upper')}
            />
          )}
        </div>
      )}

      {/* Deck label */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={cn("size-2 rounded-full", 
            currentDeckState === 'upper' ? 'bg-amber-500' : 'bg-primary'
          )} />
          <span className={cn(
            "text-[10px] font-black uppercase tracking-widest",
            currentDeckState === 'upper' ? 'text-amber-500' : 'text-primary'
          )}>
            {DECK_CONFIG[currentDeckState].label}
          </span>
        </div>
        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
          {deckSeats.filter(s => s.status === 'available').length}/{deckSeats.length} available
        </span>
      </div>

      {/* Legend */}
      {showLegend && <SeatLegend seats={seats} />}

      {/* Deck plan */}
      <div className="bg-card/50 rounded-[2.5rem] border border-border/50 shadow-inner overflow-hidden">
        {/* Front of bus */}
        <div className="h-6 bg-gradient-to-r to-transparent via-transparent rounded-t-[2.5rem] border-b border-border/30 bg-gradient-to-r from-primary/10 via-transparent to-transparent" />

        <div className="p-4 space-y-1.5">
          {seatRows.map((row, rowIdx) => (
            <div key={rowIdx} className="grid gap-1.5 items-center" style={{ gridTemplateColumns: `repeat(${Math.max(row.length, 4)}, 1fr)` }}>
              {row.map((seat) => (
                <SeatNode
                  key={seat.seatNumber}
                  seat={seat}
                  isSelected={selectedSeats.includes(seat.seatNumber)}
                  isAvailable={seat.status === 'available'}
                  isAdmin={isAdmin}
                  pricePerSeat={pricePerSeat}
                  onClick={() => handleSeatClick(seat.seatNumber)}
                  onHover={handleHover}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Rear of bus */}
        <div className="h-4 bg-secondary/30 rounded-b-[2.5rem] border-t border-border/30 flex items-center justify-center">
          <span className="text-[7px] font-black uppercase tracking-[0.3em] text-muted-foreground/40">rear</span>
        </div>
      </div>

      {/* Hover tooltip */}
      {hoveredSeat && (
        <div className="fixed z-50 pointer-events-none">
          <div className="bg-background border border-border rounded-xl p-3 shadow-lg shadow-black/10 text-xs">
            <div className="font-bold text-foreground">{hoveredSeat.seatNumber}</div>
            <div className="text-muted-foreground text-[10px]">
              {SEAT_TYPE_CONFIG[hoveredSeat.seatType]?.label || 'Standard'} · 
              {hoveredSeat.status === 'available' ? 'Available' : 
               hoveredSeat.status === 'booked' ? 'Booked' : 
               hoveredSeat.status === 'reserved' ? 'Reserved' : 'Blocked'}
            </div>
            {showPrice && (
              <div className="text-primary font-bold mt-1">₣{pricePerSeat.toLocaleString()}</div>
            )}
          </div>
        </div>
      )}

      {/* Selected seats banner (passenger-facing) */}
      {!isAdmin && selectedSeats.length > 0 && (
        <div className="fixed bottom-24 left-4 right-4 z-50 animate-in slide-in-from-bottom-10 duration-700">
          <div className="bg-primary p-4 rounded-[2rem] shadow-2xl shadow-primary/40 flex items-center justify-between text-white border border-white/10 overflow-hidden relative">
            <div className="flex flex-col gap-0.5 relative z-10">
              <span className="text-[8px] font-black uppercase tracking-[0.2em] opacity-60">Selected Seats</span>
              <p className="text-sm font-black tracking-tighter uppercase">
                {selectedSeats.length} seat{selectedSeats.length > 1 ? 's' : ''}: {selectedSeats.join(', ')}
              </p>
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