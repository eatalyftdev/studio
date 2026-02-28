'use client';

import {
  Car,
  Utensils,
  Package,
  Bus,
  Wrench,
  KeyRound,
  BedDouble,
  Ticket,
  Truck,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "../ui/button";
import Link from "next/link";
import { cn } from "@/lib/utils";

const services = [
  { icon: Car, title: "Ride", description: "Quick and reliable mobility pilots.", href: "/ride", color: "text-primary", bg: "bg-primary/10" },
  { icon: Utensils, title: "Food", description: "Your favorite Hub meals delivered.", href: "/food", color: "text-emerald-500", bg: "bg-emerald-500/10" },
  { icon: Package, title: "Parcel", description: "Send packages via smart logistics.", href: "/parcel", color: "text-orange-500", bg: "bg-orange-500/10" },
  { icon: Bus, title: "Bus", description: "Book inter-city travel manifests.", href: "/bus", color: "text-blue-500", bg: "bg-blue-500/10" },
  { icon: BedDouble, title: "Hotels", description: "Find and book your perfect stay.", href: "/hotels", color: "text-indigo-500", bg: "bg-indigo-500/10" },
  { icon: Wrench, title: "FixHub", description: "Verified on-demand technical pros.", href: "/handyman", color: "text-purple-500", bg: "bg-purple-500/10" },
  { icon: Sparkles, title: "LyftCare", description: "Reliable home and cleaning nodes.", href: "/nanny", color: "text-pink-500", bg: "bg-pink-500/10" },
  { icon: Ticket, title: "FlyHub", description: "Global flight corridor manifests.", href: "/travel", color: "text-cyan-500", bg: "bg-cyan-500/10" },
  { icon: Truck, title: "Logistics", description: "Industrial scale supply solutions.", href: "/parcel", color: "text-slate-500", bg: "bg-slate-500/10" },
];

export default function ServicesSection() {
  return (
    <section id="services" className="py-24 bg-secondary/30 overflow-hidden">
      <div className="container mx-auto px-4 md:px-6">
        <div className="text-center mb-16 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest">
            The Cluster
          </div>
          <h2 className="text-4xl md:text-6xl font-black font-headline text-foreground uppercase tracking-tighter">
            One Hub. <span className="text-primary">Infinite Nodes.</span>
          </h2>
          <p className="text-lg text-muted-foreground font-medium max-w-2xl mx-auto leading-relaxed">
            Eatalyft Horizon integrates a massive suite of services to provide precision and convenience for the modern era.
          </p>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {services.map((service) => (
            <Link key={service.title} href={service.href} className="group">
                <Card className="h-full bg-card border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] shadow-sm hover:shadow-2xl active:scale-[0.98] overflow-hidden relative">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <CardHeader className="items-center pt-10">
                        <div className={cn("p-6 rounded-[2rem] transition-all duration-700 group-hover:scale-110 shadow-sm", service.bg, service.color)}>
                            <service.icon className="h-10 w-10" />
                        </div>
                    </CardHeader>
                    <CardContent className="text-center p-8 pt-0">
                        <CardTitle className="text-2xl font-black uppercase tracking-tighter mb-3 group-hover:text-primary transition-colors">{service.title}</CardTitle>
                        <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest leading-relaxed opacity-80">{service.description}</p>
                        <div className="mt-8 pt-6 border-t border-border/10 flex items-center justify-center gap-2 text-primary font-black uppercase text-[10px] tracking-[0.2em] opacity-0 group-hover:opacity-100 transition-all duration-500">
                            Initialize Node <ArrowRight size={14} />
                        </div>
                    </CardContent>
                    <div className="absolute -right-6 -bottom-6 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                </Card>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
