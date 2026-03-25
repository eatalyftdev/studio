'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Package, Truck, ShieldCheck, MapPin, Search, ArrowRight, Boxes, Weight } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';

export default function ParcelServiceOverview() {
  const truckImage = PlaceHolderImages.find(img => img.id === 'logistics-truck');

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-orange-950">
          <div className="absolute inset-0 z-0">
            {truckImage && (
              <Image 
                src={truckImage.imageUrl} 
                alt="E-Send Logistics" 
                fill 
                className="object-cover opacity-30 grayscale" 
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-orange-950 via-orange-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <Badge className="bg-orange-500/10 text-orange-400 border border-orange-500/20 text-[10px] font-black uppercase tracking-widest px-4 h-7 rounded-full">
                Logistics Hub
              </Badge>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">E-Send <br/> <span className="text-orange-400">Logistics</span></h1>
              <p className="text-lg text-orange-100/60 font-medium leading-relaxed max-w-lg">
                Precision delivery for every asset. From documents to bulk hardware, our logistics grid ensures safe, tracked, and rapid transit.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-black uppercase tracking-widest text-xs shadow-2xl shadow-orange-500/30 border-none">
                <Link href="/parcel">Initialize Delivery <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {[
                { title: "Micro Node", desc: "Optimized for documents and small envelopes up to 1kg.", icon: MapPin },
                { title: "Standard Node", desc: "Perfect for packages and boxes between 1kg and 5kg.", icon: Package },
                { title: "Heavy Node", desc: "Industrial-scale supply solutions for assets up to 20kg.", icon: Weight }
            ].map((tier, i) => (
                <Card key={i} className="bg-card border-border/50 hover:border-orange-500/30 transition-all duration-700 rounded-[2.5rem] shadow-sm hover:shadow-xl overflow-hidden group active:scale-[0.98]">
                    <CardContent className="p-10 space-y-6">
                        <div className="size-14 rounded-2xl bg-secondary flex items-center justify-center text-orange-500 group-hover:bg-orange-500 group-hover:text-white transition-all shadow-sm">
                            <tier.icon size={28} />
                        </div>
                        <div className="space-y-2">
                            <h3 className="text-xl font-black uppercase tracking-tighter">{tier.title}</h3>
                            <p className="text-sm text-muted-foreground font-medium leading-relaxed uppercase tracking-widest opacity-60">{tier.desc}</p>
                        </div>
                    </CardContent>
                </Card>
            ))}
          </div>

          <div className="mt-20 p-10 md:p-16 rounded-[3rem] bg-secondary/30 border border-border/50 flex flex-col md:flex-row items-center justify-between gap-10 shadow-inner">
            <div className="max-w-xl space-y-4">
                <h3 className="text-3xl font-black uppercase tracking-tighter leading-none">Security manifest</h3>
                <p className="text-muted-foreground font-medium leading-relaxed">
                    All E-Send missions feature end-to-end geospatial tracking. Our pilots are required to perform a digital handshake (QR Scan) at both pickup and destination hub nodes to ensure absolute chain of custody.
                </p>
            </div>
            <div className="size-24 rounded-3xl bg-background flex items-center justify-center border border-border shadow-sm text-orange-500 shrink-0">
                <ShieldCheck size={48} />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function Badge({ children, className }: any) {
    return <span className={cn("inline-flex items-center justify-center px-3 py-1 rounded text-[10px] font-bold border", className)}>{children}</span>;
}
