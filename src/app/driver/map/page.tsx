
'use client';

import React, { useMemo } from 'react';
import { GoogleMap, useLoadScript, MarkerF } from '@react-google-maps/api';
import { Button } from '@/components/ui/button';
import LoadingSpinner from '@/components/loading-spinner';
import {
    Settings,
    Search,
    DollarSign,
    Satellite,
    Layers,
    Plus,
    Minus,
    LocateFixed,
    TrafficCone,
    Flame,
    Car,
    Clock,
    X,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser } from '@/firebase';
import { PlaceHolderImages } from '@/lib/placeholder-images';

const mapContainerStyle = {
  width: '100%',
  height: '100%',
};

const mapOptions = {
  disableDefaultUI: true,
  zoomControl: false,
  mapId: "eatalyft_admin_map"
};

const libraries: ('places')[] = ['places'];
const defaultCenter = { lat: 4.04827, lng: 9.70428 };

function DriverMapPageContent() {
    const { user } = useUser();
    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');
    const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

    return (
        <div className="relative h-screen w-full flex flex-col justify-between overflow-hidden">
            {/* Map Layer */}
            <div className="absolute inset-0 z-0 bg-[#121212]">
                <GoogleMap
                    mapContainerStyle={mapContainerStyle}
                    center={defaultCenter}
                    zoom={13}
                    options={mapOptions}
                >
                    {/* Simulated driver puck */}
                     <MarkerF 
                        position={{ lat: 4.04827, lng: 9.70428 }}
                        icon={{
                            url: '/car-icon.svg',
                            scaledSize: new window.google.maps.Size(40, 40),
                        }}
                     />
                </GoogleMap>
                 <svg className="absolute inset-0 w-full h-full pointer-events-none z-10 drop-shadow-[0_0_8px_rgba(242,13,13,0.8)]">
                    <path d="M 180 800 Q 220 600 200 500 T 350 300" fill="none" stroke="#f20d0d" strokeDasharray="10 5" strokeLinecap="round" strokeWidth="6"></path>
                    <circle className="animate-pulse" cx="350" cy="300" fill="#f20d0d" r="8"></circle>
                </svg>
            </div>
            
            {/* Header UI */}
            <div className="relative z-30 flex flex-col w-full pt-12 px-4 pointer-events-none">
                <div className="flex items-center justify-between pointer-events-auto mb-4">
                    <div className="flex items-center gap-3 bg-background-dark/80 backdrop-blur-md p-1.5 pr-4 rounded-full border border-white/5 shadow-lg">
                        <Avatar className="h-10 w-10 border border-gray-600">
                             <AvatarImage src={driverPortrait?.imageUrl || user?.photoURL || ''} alt="Driver" />
                            <AvatarFallback>{user?.displayName?.[0]}</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                            <span className="text-xs text-gray-400 font-medium">Driver</span>
                            <span className="text-sm font-bold leading-none">{user?.displayName?.split(' ')[0] || 'Driver'}</span>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="ghost" size="icon" className="bg-background-dark/80 backdrop-blur-md border border-white/5 shadow-lg text-white rounded-full">
                            <Search className="h-5 w-5"/>
                        </Button>
                         <Button variant="ghost" size="icon" className="bg-background-dark/80 backdrop-blur-md border border-white/5 shadow-lg text-white rounded-full">
                            <Settings className="h-5 w-5"/>
                        </Button>
                    </div>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pointer-events-auto pb-2">
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 backdrop-blur-sm">
                        <div className="size-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse"></div>
                        <span className="text-emerald-500 text-xs font-bold uppercase tracking-wider">Online</span>
                    </div>
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-background-dark/90 border border-white/10 px-3 backdrop-blur-sm">
                        <DollarSign className="h-4 w-4 text-primary"/>
                        <span className="text-white text-sm font-bold">124.50</span>
                    </div>
                    <div className="flex h-9 shrink-0 items-center gap-x-2 rounded-full bg-background-dark/90 border border-white/10 px-3 backdrop-blur-sm">
                        <Satellite className="h-4 w-4 text-gray-400" />
                        <span className="text-gray-300 text-xs font-medium">GPS Strong</span>
                    </div>
                </div>
            </div>

            {/* Side Controls */}
            <div className="absolute right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-3 pointer-events-auto">
                <Button size="icon" variant="secondary" className="w-11 h-11 rounded-xl bg-background-card border border-white/10 shadow-lg text-white hover:bg-white/5 active:scale-95 transition">
                    <Layers/>
                </Button>
                <div className="flex flex-col rounded-xl bg-background-card border border-white/10 shadow-lg overflow-hidden">
                    <Button size="icon" variant="ghost" className="w-11 h-11 rounded-none text-white hover:bg-white/5 active:bg-primary/20 transition border-b border-white/5">
                        <Plus />
                    </Button>
                    <Button size="icon" variant="ghost" className="w-11 h-11 rounded-none text-white hover:bg-white/5 active:bg-primary/20 transition">
                        <Minus />
                    </Button>
                </div>
                <Button size="icon" className="w-11 h-11 rounded-xl bg-primary text-white shadow-neon active:scale-95 transition">
                    <LocateFixed/>
                </Button>
            </div>
             <div className="absolute left-4 top-40 z-30 flex flex-col gap-3 pointer-events-auto items-start">
                <Button variant="ghost" className="pl-2 pr-4 py-2 h-auto rounded-lg bg-background-card/90 border border-white/5 shadow-lg backdrop-blur-sm group active:bg-primary/10 transition">
                    <TrafficCone className="h-5 w-5 mr-2 text-gray-400 group-hover:text-primary transition-colors"/>
                    <span className="text-xs font-medium text-gray-300">Traffic</span>
                </Button>
                <Button variant="ghost" className="pl-2 pr-4 py-2 h-auto rounded-lg bg-background-card/90 border border-white/5 shadow-lg backdrop-blur-sm group active:bg-primary/10 transition">
                   <Flame className="h-5 w-5 mr-2 text-gray-400 group-hover:text-primary transition-colors"/>
                    <span className="text-xs font-medium text-gray-300">Heatmap</span>
                </Button>
            </div>

            {/* Bottom Sheet */}
            <div className="relative z-40 bg-background-card rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,0.6)] border-t border-white/10 w-full">
                <div className="w-full flex justify-center pt-3 pb-1">
                    <div className="h-1.5 w-12 rounded-full bg-gray-600"></div>
                </div>
                <div className="p-5 pt-2">
                    <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-3">
                            <div className="size-12 rounded-full bg-primary/20 flex items-center justify-center text-primary border border-primary/30">
                                <Car className="h-6 w-6"/>
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-white leading-tight">New Ride Request</h3>
                                <div className="flex items-center gap-1 text-[#cb9090]">
                                    <Clock className="h-4 w-4"/>
                                    <span className="text-xs font-medium uppercase tracking-wide">2 min away</span>
                                </div>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-2xl font-bold text-white">₣15.50</p>
                            <p className="text-xs text-gray-400">Est. earning</p>
                        </div>
                    </div>
                    <div className="relative pl-2 mb-6 space-y-6">
                        <div className="absolute left-[15px] top-3 bottom-4 w-0.5 bg-gradient-to-b from-primary via-gray-700 to-white/50"></div>
                        <div className="relative flex items-center gap-4">
                            <div className="relative z-10 size-3 rounded-full bg-primary ring-4 ring-background-card"></div>
                            <div className="flex-1">
                                <p className="text-xs text-gray-400 font-medium uppercase">Pick Up</p>
                                <p className="text-sm text-white font-medium">Central Station, Gate 4</p>
                            </div>
                            <span className="text-xs font-display text-gray-500">1.2 km</span>
                        </div>
                        <div className="relative flex items-center gap-4">
                            <div className="relative z-10 size-3 rounded-none rotate-45 bg-white ring-4 ring-background-card"></div>
                            <div className="flex-1">
                                <p className="text-xs text-gray-400 font-medium uppercase">Drop Off</p>
                                <p className="text-sm text-white font-medium">Tech Park, Building B</p>
                            </div>
                            <span className="text-xs font-display text-gray-500">4.5 km</span>
                        </div>
                    </div>
                    <div className="flex gap-3">
                        <Button variant="destructive" className="flex-1 h-14 rounded-xl bg-[#3a2020] text-[#ff8080] font-bold text-lg hover:bg-[#4a2828] transition flex items-center justify-center gap-2">
                            <X className="h-6 w-6"/> Decline
                        </Button>
                        <Button className="flex-[2] h-14 rounded-xl bg-primary text-white font-bold text-lg shadow-neon hover:bg-red-600 transition flex items-center justify-center gap-2 relative overflow-hidden group">
                            <span>Accept Ride</span>
                            <span className="flex items-center justify-center bg-white/20 rounded px-1.5 py-0.5 text-xs font-medium">15s</span>
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function DriverMapPage() {
    const googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey,
        libraries,
        mapIds: ['eatalyft_admin_map']
    });

    if (loadError) return <div className="text-center p-4">Error loading map</div>;
    if (!isLoaded) return <LoadingSpinner />;

    return <DriverMapPageContent />;
}

    