'use client';

import React, { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { MapPin, Clock, Navigation, CheckCircle2, ChevronRight, X } from 'lucide-react';
import { BusStation, BusSeat } from '@/lib/types/bus';

interface TerminalSelectionProps {
  stations: BusStation[];
  selectedBoarding: string | null;
  selectedDropping: string | null;
  onBoardingChange: (stationId: string) => void;
  onDroppingChange: (stationId: string) => void;
  departureTime?: string;
  arrivalTime?: string;
  isLoading?: boolean;
  onNext: () => void;
  disabled?: boolean;
}

function StationCard({
  station,
  isSelected,
  isBoarding,
  onClick,
  departureTime,
  arrivalTime,
  disabled,
}: {
  station: BusStation;
  isSelected: boolean;
  isBoarding: boolean;
  onClick: () => void;
  departureTime?: string;
  arrivalTime?: string;
  disabled?: boolean;
}) {
  const time = isBoarding ? departureTime : arrivalTime;
  
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative p-4 rounded-2xl border-2 transition-all duration-200 flex items-start gap-4',
        isSelected
          ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10'
          : 'border-border/50 bg-card hover:border-primary/30 hover:bg-primary/5',
        disabled && 'opacity-40 cursor-not-allowed'
      )}
      aria-pressed={isSelected}
    >
      <div className="flex items-center gap-3">
        <div className={cn(
          'size-12 rounded-2xl flex items-center justify-center shrink-0',
          isSelected 
            ? 'bg-primary text-white shadow-lg shadow-primary/30' 
            : 'bg-secondary/50 border border-border/50 text-muted-foreground'
        )}>
          <MapPin className="size-6" />
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold uppercase tracking-widest text-primary">
              {isBoarding ? 'BOARDING' : 'DROPPING'}
            </span>
            {arrivalTime && isBoarding && (
              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest bg-muted px-2 py-0.5 rounded-full">
                Arr: {arrivalTime}
              </span>
            )}
            {departureTime && !isBoarding && (
              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest bg-muted px-2 py-0.5 rounded-full">
                Dep: {departureTime}
              </span>
            )}
          </div>
          
          <p className="font-semibold text-sm text-foreground truncate block">
            {station.name}
          </p>
          
          <p className="text-xs text-muted-foreground truncate block">
            {station.address}
          </p>
          
          {departureTime && isBoarding && (
            <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
              <Clock className="size-3" />
              <span>Departs: {departureTime}</span>
            </div>
          )}
          
          {arrivalTime && !isBoarding && (
            <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
              <Clock className="size-3" />
              <span>Arrives: {arrivalTime}</span>
            </div>
          )}
        </div>
        
        {isSelected && (
          <div className="absolute top-3 right-3 size-6 rounded-full bg-primary flex items-center justify-center">
            <CheckCircle2 className="size-4 text-white" />
          </div>
        )}
      </div>
    </button>
  );
}

export default function TerminalSelection({
  stations,
  selectedBoarding,
  selectedDropping,
  onBoardingChange,
  onDroppingChange,
  departureTime,
  arrivalTime,
  isLoading,
  onNext,
  disabled,
}: TerminalSelectionProps) {
  const [activeTab, setActiveTab] = useState<'boarding' | 'dropping'>('boarding');
  
  const boardingStations = useMemo(() => 
    stations.filter(s => s.type === 'boarding' || s.type === 'both'),
    [stations]
  );
  
  const droppingStations = useMemo(() => 
    stations.filter(s => s.type === 'dropping' || s.type === 'both'),
    [stations]
  );

  const boardingTime = useMemo(() => {
    // In real implementation, this would come from the selected station's departureTime
    return departureTime;
  }, [departureTime, selectedBoarding]);

  const droppingTime = useMemo(() => {
    return arrivalTime;
  }, [arrivalTime, selectedDropping]);

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 bg-muted rounded-xl" />
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-20 bg-muted rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const canProceed = selectedBoarding && selectedDropping;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Tab selector */}
      <div className="bg-secondary/30 rounded-2xl p-1 flex gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('boarding')}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm transition-all',
            activeTab === 'boarding'
              ? 'bg-primary text-white shadow-lg shadow-primary/30'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
          )}
        >
          <MapPin className="size-4" />
          <span>Boarding</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-background/80">
            {selectedBoarding ? '✓' : 'Select'}
          </span>
        </button>
        <button
          type="button"
          className={cn(
            'flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm transition-all',
            activeTab === 'dropping'
              ? 'bg-primary text-white shadow-lg shadow-primary/30'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
          )}
          onClick={() => setActiveTab('dropping')}
        >
          <Navigation className="size-4" />
          <span>Dropping</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-background/80">
            {selectedDropping ? '✓' : 'Select'}
          </span>
        </button>
      </div>

      {/* Boarding stations */}
      <div className={cn('space-y-3', activeTab !== 'boarding' && 'hidden')}>
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Select Boarding Point
          </p>
          {departureTime && (
            <span className="flex items-center gap-1 text-xs font-bold text-primary bg-primary/10 px-2 py-1 rounded-full">
              <Clock className="size-3" />
              <span>Dep: {departureTime}</span>
            </span>
          )}
        </div>
        
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {boardingStations.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No boarding stations available for this trip
            </div>
          ) : (
            boardingStations.map((station) => (
              <StationCard
                key={station.id}
                station={station}
                isSelected={selectedBoarding === station.id}
                isBoarding={true}
                onClick={() => onBoardingChange(station.id)}
                departureTime={departureTime}
                arrivalTime={arrivalTime}
                disabled={disabled}
              />
            ))
          )}
        </div>
      </div>

      {/* Dropping stations */}
      <div className={cn('space-y-3', activeTab !== 'dropping' && 'hidden')}>
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Select Dropping Point
          </p>
          {arrivalTime && (
            <span className="flex items-center gap-1 text-xs font-bold text-primary bg-primary/10 px-2 py-1 rounded-full">
              <Clock className="size-3" />
              <span>Arr: {arrivalTime}</span>
            </span>
          )}
        </div>
        
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {droppingStations.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No dropping stations available for this trip
            </div>
          ) : (
            droppingStations.map((station) => (
              <StationCard
                key={station.id}
                station={station}
                isSelected={selectedDropping === station.id}
                isBoarding={false}
                onClick={() => onDroppingChange(station.id)}
                departureTime={departureTime}
                arrivalTime={arrivalTime}
                disabled={disabled}
              />
            ))
          )}
        </div>
      </div>

      {/* Next button */}
      <button
        type="button"
        onClick={onNext}
        disabled={!canProceed || disabled}
        className={cn(
          'w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl transition-all active:scale-[0.98]',
          canProceed && !disabled
            ? 'bg-primary hover:bg-red-600 text-white shadow-2xl shadow-primary/40'
            : 'bg-muted/50 text-muted-foreground cursor-not-allowed'
        )}
      >
        <div className="flex items-center justify-center gap-3">
          <span className="text-base tracking-[0.2em]">Proceed to Payment</span>
          <ChevronRight className="size-5" />
        </div>
      </button>

      {/* Summary when both selected */}
      {canProceed && (
        <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 animate-in slide-in-from-bottom-4 duration-500">
          <div className="flex items-center gap-2 text-sm text-primary mb-2">
            <CheckCircle2 className="size-4" />
            <span className="font-bold">Route confirmed</span>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="bg-background/50 p-3 rounded-xl">
              <p className="font-bold text-primary uppercase tracking-wider text-[9px]">Boarding</p>
              <p className="font-bold text-foreground truncate">
                {stations.find(s => s.id === selectedBoarding)?.name}
              </p>
              {departureTime && (
                <p className="text-muted-foreground mt-1 flex items-center gap-1">
                  <Clock className="size-3" /> {departureTime}
                </p>
              )}
            </div>
            <div className="bg-background/50 p-3 rounded-xl">
              <p className="font-bold text-primary uppercase tracking-wider text-[9px]">Dropping</p>
              <p className="font-bold text-foreground truncate">
                {stations.find(s => s.id === selectedDropping)?.name}
              </p>
              {arrivalTime && (
                <p className="text-muted-foreground mt-1 flex items-center gap-1">
                  <Clock className="size-3" /> {arrivalTime}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}