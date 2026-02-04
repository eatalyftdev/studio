'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Boxes, ExternalLink, Settings2, ShieldCheck, Zap } from 'lucide-react';

export default function ThirdPartySettingsPage() {
  const services = [
    {
      name: "Google Maps API",
      status: "Configured",
      description: "Handles geocoding, route calculation, and real-time navigation tracking.",
      icon: ExternalLink,
    },
    {
      name: "Twilio WhatsApp",
      status: "Pending",
      description: "Sends automated booking confirmations and customer alerts via WhatsApp.",
      icon: Zap,
    },
    {
      name: "FCM (Push Notifications)",
      status: "Configured",
      description: "Manages real-time cross-device push notifications for all roles.",
      icon: ShieldCheck,
    }
  ];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Third Party Hub</h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage external API services and platform extensions</p>
        </div>
        <Button className="h-12 px-8 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
          <Settings2 className="mr-2 h-4 w-4" /> Global Audit
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {services.map((service) => (
          <Card key={service.name} className="border-none shadow-sm bg-card hover:shadow-md transition-all group overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
              <div className="flex items-center justify-between">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary transition-transform group-hover:scale-110">
                  <service.icon size={20} />
                </div>
                <span className={`text-[10px] font-black uppercase px-2 py-1 rounded-md border ${
                  service.status === 'Configured' 
                    ? 'bg-green-500/10 text-green-500 border-green-500/20' 
                    : 'bg-orange-500/10 text-orange-500 border-orange-500/20'
                }`}>
                  {service.status}
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <CardTitle className="text-lg font-black uppercase tracking-tight">{service.name}</CardTitle>
              <p className="text-xs text-muted-foreground mt-3 leading-relaxed font-medium">
                {service.description}
              </p>
              <div className="mt-6 pt-6 border-t border-border/50">
                <Button variant="ghost" className="w-full h-10 font-bold uppercase tracking-widest text-[10px] group-hover:bg-primary group-hover:text-white transition-colors" disabled={service.status === 'Pending'}>
                  Edit Configuration
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        <Card className="border-2 border-dashed border-border/50 bg-transparent hover:border-primary/30 transition-colors flex flex-col items-center justify-center p-8 text-center min-h-[300px] cursor-pointer group">
          <div className="size-16 rounded-full bg-secondary flex items-center justify-center mb-4 group-hover:bg-primary/10 group-hover:text-primary transition-all">
            <Boxes className="size-8 opacity-40 group-hover:opacity-100" />
          </div>
          <CardTitle className="text-xl font-black uppercase tracking-tight">Add Integration</CardTitle>
          <CardDescription className="text-xs font-bold uppercase tracking-widest mt-2">
            New external services coming soon
          </CardDescription>
        </Card>
      </div>
    </div>
  );
}
