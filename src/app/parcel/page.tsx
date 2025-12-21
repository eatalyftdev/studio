
'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { ArrowLeft, History, Mail, Package, ShieldCheck, Search, MapPin, LocateFixed, Package2, Rocket, Bike,Zap, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer } from '@react-google-maps/api';

const packageSizes = [
    { id: 'small', label: 'Small', description: 'Docs', icon: Mail },
    { id: 'medium', label: 'Medium', description: 'Box', icon: Package },
    { id: 'large', label: 'Large', description: 'Cargo', icon: Package2 },
];

const deliverySpeeds = [
    { id: 'eco', label: 'Bike Courier', time: '45-60 mins', price: 4500, icon: Bike, tag: 'Eco' },
    { id: 'express', label: 'Turbo Express', time: '20-30 mins', price: 7500, icon: Zap, tag: 'Popular' },
    { id: 'drone', label: 'Hyper Drone', time: '10-15 mins', price: 15000, icon: Rocket, tag: 'Fast' },
]

const libraries: ('places')[] = ['places'];
const mapContainerStyle = {
  width: '100%',
  height: '100%',
};
const mapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    styles: [ // Dark mode styles
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
        { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
    ],
};
type MarkerPosition = { lat: number; lng: number } | null;


function ParcelPageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const { location } = useGeolocation();
  
  const [pickupLocation, setPickupLocation] = useState('Locating...');
  const [dropoffLocation, setDropoffLocation] = useState('');

  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);

  const [pickupPosition, setPickupPosition] = useState<MarkerPosition>(null);
  const [dropoffPosition, setDropoffPosition] = useState<MarkerPosition>(null);
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState('');
  
  const [weight, setWeight] = useState(2.5);
  const [selectedSize, setSelectedSize] = useState('medium');
  const [selectedSpeed, setSelectedSpeed] = useState('express');

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (location && window.google && pickupLocation === 'Locating...') {
      const latlng = { lat: location.latitude, lng: location.longitude };
      setPickupPosition(latlng);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: latlng }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setPickupLocation(results[0].formatted_address);
        } else {
          setPickupLocation('Current Location');
        }
      });
    }
  }, [location, pickupLocation]);
  
  const calculateRoute = React.useCallback(() => {
    if (!window.google || !pickupPosition || !dropoffPosition) {
      setDirectionsResponse(null);
      return;
    }
  
    const directionsService = new google.maps.DirectionsService();
  
    directionsService.route(
      {
        origin: pickupPosition,
        destination: dropoffPosition,
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirectionsResponse(result);
          setDistance(result.routes[0].legs[0].distance?.text ?? '');
        }
      }
    );
  }, [pickupPosition, dropoffPosition]);

  useEffect(() => {
      calculateRoute();
  }, [pickupPosition, dropoffPosition, calculateRoute]);

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete) {
        const place = pickupAutocomplete.getPlace();
        if (place.formatted_address) {
            setPickupLocation(place.formatted_address);
        }
        if (place.geometry?.location) {
            setPickupPosition({
                lat: place.geometry.location.lat(),
                lng: place.geometry.location.lng(),
            });
        }
    }
  }
  
  const handleDropoffPlaceChanged = () => {
      if (dropoffAutocomplete) {
          const place = dropoffAutocomplete.getPlace();
          if (place.formatted_address) {
              setDropoffLocation(place.formatted_address);
          }
          if (place.geometry?.location) {
              setDropoffPosition({
                  lat: place.geometry.location.lat(),
                  lng: place.geometry.location.lng(),
              });
          }
      }
  }

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }
  
  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  const deliveryFee = deliverySpeeds.find(s => s.id === selectedSpeed)?.price || 0;
  const estimatedPrice = deliveryFee + (distanceInKm > 5 ? (distanceInKm - 5) * 300 : 0); // Example pricing logic

  return (
     <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
        <div className="container mx-auto flex h-16 items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <h1 className="text-lg font-bold uppercase tracking-wider">EATALYFT Logistics</h1>
          <Button variant="ghost" size="icon">
            <History />
          </Button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 space-y-6 pb-40">
        {/* Tracking Card */}
        <div className="bg-card rounded-xl p-4 border">
          <div className="flex items-center gap-3 mb-3">
            <ShieldCheck className="text-primary h-5 w-5" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Quick Track</h3>
          </div>
          <div className="flex w-full items-center rounded-lg bg-secondary border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
            <Input className="w-full bg-transparent border-none text-sm p-3 focus:ring-0 placeholder:text-muted-foreground/60 font-mono" placeholder="Enter Tracking ID" type="text"/>
            <Button variant="ghost" size="icon" className="p-2 text-primary hover:text-primary/80 transition-colors mr-1">
              <Search />
            </Button>
          </div>
        </div>

        {/* Route Details */}
        <section>
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3 px-1">Route Details</h3>
          <div className="bg-card rounded-xl p-5 border relative overflow-hidden">
             <div className="h-40 w-full rounded-md overflow-hidden mb-4 border">
                <GoogleMap mapContainerStyle={mapContainerStyle} center={pickupPosition || {lat: 4.04, lng: 9.7}} zoom={12} options={mapOptions}>
                    {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 4 } }} />}
                </GoogleMap>
             </div>
            <div className="absolute left-[27px] top-[200px] bottom-[88px] w-0.5 border-l-2 border-dashed border-border z-0"></div>
            <div className="flex items-center gap-4 mb-6 relative z-10">
              <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-primary border border-primary/20 shadow-md shadow-primary/10">
                <LocateFixed className="h-5 w-5"/>
              </div>
              <div className="flex-1">
                <Label className="block text-xs text-muted-foreground mb-1 font-medium">Pick-up Location</Label>
                <Autocomplete onLoad={(autocomplete) => setPickupAutocomplete(autocomplete)} onPlaceChanged={handlePickupPlaceChanged}>
                    <Input className="w-full bg-transparent border-0 border-b rounded-none text-sm p-0 focus:ring-0 focus:border-primary font-medium placeholder:text-muted-foreground/80 h-auto pb-1" type="text" value={pickupLocation} onChange={(e) => setPickupLocation(e.target.value)}/>
                </Autocomplete>
              </div>
            </div>
            <div className="flex items-center gap-4 relative z-10">
              <div className="size-10 rounded-full bg-secondary flex items-center justify-center shrink-0 text-muted-foreground border">
                <MapPin className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <Label className="block text-xs text-muted-foreground mb-1 font-medium">Drop-off Location</Label>
                 <Autocomplete onLoad={(autocomplete) => setDropoffAutocomplete(autocomplete)} onPlaceChanged={handleDropoffPlaceChanged}>
                    <Input className="w-full bg-transparent border-0 border-b rounded-none text-sm p-0 focus:ring-0 focus:border-primary font-medium placeholder:text-muted-foreground/80 h-auto pb-1" placeholder="Enter destination" type="text" value={dropoffLocation} onChange={(e) => setDropoffLocation(e.target.value)}/>
                </Autocomplete>
              </div>
            </div>
          </div>
        </section>

        {/* Package Specs */}
        <section>
          <div className="flex justify-between items-end mb-3 px-1">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Package Specs</h3>
            <span className="text-xs text-primary font-medium cursor-pointer hover:underline">Guide</span>
          </div>
          <div className="bg-card rounded-xl p-5 border">
            <div className="grid grid-cols-3 gap-3 mb-6">
                {packageSizes.map(size => (
                    <label key={size.id} className="cursor-pointer group" onClick={() => setSelectedSize(size.id)}>
                        <div className={cn("flex flex-col items-center justify-center p-3 rounded-lg border bg-secondary/50 peer-checked:border-primary peer-checked:bg-primary/5 peer-checked:text-primary transition-all h-full", selectedSize === size.id ? 'border-primary bg-primary/5 text-primary' : 'border-border text-muted-foreground')}>
                            <size.icon className="text-2xl mb-2 group-hover:text-primary" />
                            <span className="text-xs font-bold">{size.label}</span>
                            <span className="text-[10px] text-muted-foreground">{size.description}</span>
                        </div>
                    </label>
                ))}
            </div>
            <div>
              <div className="flex justify-between mb-2">
                <Label className="text-xs font-medium text-muted-foreground">Weight Estimate</Label>
                <span className="text-sm font-bold text-primary font-mono">{weight.toFixed(1)} kg</span>
              </div>
              <Slider
                defaultValue={[weight]}
                max={20}
                min={0.5}
                step={0.5}
                onValueChange={(value) => setWeight(value[0])}
              />
              <div className="flex justify-between mt-1 text-[10px] text-muted-foreground">
                <span>0.5kg</span>
                <span>20kg</span>
              </div>
            </div>
          </div>
        </section>
        
        {/* Delivery Speed */}
        <section>
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3 px-1">Delivery Speed</h3>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x">
                {deliverySpeeds.map(speed => (
                     <label key={speed.id} className="relative min-w-[160px] cursor-pointer snap-start" onClick={() => setSelectedSpeed(speed.id)}>
                        <div className={cn("h-full p-4 rounded-xl border bg-card peer-checked:border-primary peer-checked:shadow-primary/20 peer-checked:shadow-lg transition-all", selectedSpeed === speed.id && "border-primary shadow-lg shadow-primary/20 ring-1 ring-primary/20")}>
                           {speed.tag === 'Popular' && <div className="absolute -top-2 right-2 bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-full shadow-lg">POPULAR</div>}
                            <div className="flex justify-between items-start mb-3">
                                <div className={cn("p-2 rounded-lg", selectedSpeed === speed.id ? 'bg-primary/10 text-primary': 'bg-secondary' )}>
                                    <speed.icon className="text-xl h-5 w-5" />
                                </div>
                                {speed.tag !== 'Popular' && <span className="text-xs font-bold bg-green-500/10 text-green-400 px-2 py-0.5 rounded-full">{speed.tag}</span>}
                            </div>
                            <h4 className="font-bold text-sm mb-1">{speed.label}</h4>
                            <p className="text-xs text-muted-foreground mb-3">Est. {speed.time}</p>
                            <p className={cn("text-lg font-bold font-mono", selectedSpeed === speed.id && "text-primary")}>₣{speed.price.toFixed(2)}</p>
                        </div>
                    </label>
                ))}
            </div>
        </section>
      </main>

      <div className="fixed bottom-0 left-0 right-0 w-full bg-card/90 backdrop-blur-lg border-t p-4 z-50 pb-[100px] md:pb-4">
        <div className="flex justify-between items-center mb-4 max-w-md mx-auto">
          <div>
            <span className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Total Estimate</span>
            <span className="text-2xl font-bold font-mono block">₣{estimatedPrice.toFixed(2)}</span>
          </div>
          <div className="text-right">
            <span className="text-xs text-muted-foreground block">Distance</span>
            <span className="text-sm font-bold font-mono">{distance || '...'}</span>
          </div>
        </div>
        <Button className="w-full h-14 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl shadow-lg shadow-primary/30 flex items-center justify-between group transition-all transform active:scale-[0.98] max-w-md mx-auto">
          <span className="text-base tracking-wide">CONFIRM REQUEST</span>
          <div className="bg-white/20 p-1.5 rounded-full group-hover:bg-white/30 transition-colors">
            <ArrowRight className="h-5 w-5" />
          </div>
        </Button>
      </div>

      <BottomNav />
    </div>
  );
}

export default function ParcelPage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: apiKey ?? '',
        libraries
    });
  
    if (loadError) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <p>Error loading maps. Please check your API key.</p>
            </div>
        );
    }
    
    if (!apiKey) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-4 text-center">
          <p>Google Maps API key is missing. Please add it to your environment variables to enable location services.</p>
        </div>
      );
    }
  
    if (!isLoaded) {
      return <LoadingSpinner />;
    }
  
    return <ParcelPageContent />;
}
