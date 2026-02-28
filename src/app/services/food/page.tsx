'use client';

import React from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Utensils, Clock, ShoppingBag, Star, ShieldCheck, ArrowRight, Flame, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';

export default function FoodServiceOverview() {
  const burgerImage = PlaceHolderImages.find(img => img.id === 'restaurant-1');

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 pt-24">
        <section className="relative h-[60vh] flex items-center overflow-hidden bg-emerald-950">
          <div className="absolute inset-0 z-0">
            {burgerImage && (
              <Image 
                src={burgerImage.imageUrl} 
                alt="Eatz Culinary" 
                fill 
                className="object-cover opacity-40 grayscale" 
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-950 via-emerald-900/80 to-transparent"></div>
          </div>
          <div className="container mx-auto px-4 md:px-6 relative z-10">
            <div className="max-w-2xl space-y-6">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase tracking-widest">
                Culinary Hub
              </span>
              <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tighter leading-[0.9]">Eatz <br/> <span className="text-emerald-400">Gourmet</span></h1>
              <p className="text-lg text-emerald-100/60 font-medium leading-relaxed max-w-lg">
                Discover the finest kitchen nodes in your city. Our culinary network ensures gourmet meals are prepared with precision and delivered with thermal integrity.
              </p>
              <Button asChild className="h-16 px-10 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase tracking-widest text-xs border-none shadow-2xl shadow-emerald-500/30">
                <Link href="/food">Explore Kitchens <ArrowRight className="ml-2" /></Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="py-24 container mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div className="relative order-2 lg:order-1">
                <div className="absolute inset-0 bg-emerald-500/5 rounded-[3rem] blur-[100px]"></div>
                <div className="relative grid grid-cols-2 gap-4">
                    <Card className="border-none shadow-xl rounded-[2.5rem] bg-card overflow-hidden translate-y-10">
                        <CardContent className="p-8 text-center space-y-4">
                            <Flame className="text-orange-500 mx-auto" size={32} />
                            <h4 className="font-black text-sm uppercase">Trending Now</h4>
                            <p className="text-xs text-muted-foreground font-medium">Real-time popularity sync across the city hub.</p>
                        </CardContent>
                    </Card>
                    <Card className="border-none shadow-xl rounded-[2.5rem] bg-card overflow-hidden">
                        <CardContent className="p-8 text-center space-y-4">
                            <Clock className="text-blue-500 mx-auto" size={32} />
                            <h4 className="font-black text-sm uppercase">25m Avg. Prep</h4>
                            <p className="text-xs text-muted-foreground font-medium">Optimized kitchen nodes for rapid fulfillment.</p>
                        </CardContent>
                    </Card>
                </div>
            </div>
            <div className="space-y-8 order-1 lg:order-2">
              <h2 className="text-4xl font-black uppercase tracking-tighter">The Eatz <br/> <span className="text-emerald-500">Experience</span></h2>
              <p className="text-lg text-muted-foreground font-medium leading-relaxed">
                We've partnered with the most distinguished local restaurants to bring their craft to your doorstep. Every order is a manifest of quality and speed.
              </p>
              <div className="space-y-4">
                {[
                    "Verified health and safety audit for every partner hub.",
                    "Live mission tracking from kitchen to your node.",
                    "Thermal-guaranteed logistics via E-send agents.",
                    "Star Rewards accrual on every culinary settlement."
                ].map((text, i) => (
                    <div key={i} className="flex items-center gap-3">
                        <div className="size-6 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-600"><CheckCircle2 size={14}/></div>
                        <span className="text-sm font-bold uppercase tracking-tight text-muted-foreground">{text}</span>
                    </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
