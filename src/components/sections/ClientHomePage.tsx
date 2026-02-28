
'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MessageSquare, ShieldCheck, Activity } from 'lucide-react';
import { useUser } from '@/firebase';
import Script from 'next/script';

/**
 * @fileOverview Integrated Support Gateway.
 * Orchestrates dual-channel live support: Chatway (Web) and WhatsApp (Mobile/Direct).
 * Optimized for high-fidelity conversion and trust.
 */
export default function ClientHomePage() {
  const { isUserLoading } = useUser();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const phoneNumber = "237676998732";
  const whatsappMessage = encodeURIComponent("Hello Eatalyft Support! 🚀 I'm looking for assistance with...");
  const whatsappLink = `https://wa.me/${phoneNumber}?text=${whatsappMessage}`;

  if (!mounted) return null;

  return (
    <>
      {/* Chatway Live Chat Protocol - Strategic Web Support */}
      <Script id="chatway-widget" strategy="afterInteractive">
        {`
          (function(d,t) {
            var BASE_URL="https://app.chatway.app";
            var g=d.createElement(t),s=d.getElementsByTagName(t)[0];
            g.src=BASE_URL+"/widget.js";
            g.defer=true;
            g.async=true;
            s.parentNode.insertBefore(g,s);
          })(document,"script");
        `}
      </Script>

      {/* Floating Support Hub - WhatsApp Bridge */}
      {/* Positioned at bottom-24 (approx 100px) to avoid collision with Chatway at bottom-6 */}
      <div className="fixed bottom-24 right-6 z-[60] flex flex-col items-end gap-4 animate-in slide-in-from-right-10 duration-1000">
        <div className="relative group">
            <div className="absolute -inset-2 bg-[#25D366]/20 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
            
            <Button 
                asChild 
                className="h-16 w-16 rounded-full shadow-2xl bg-[#25D366] hover:bg-[#128C7E] border-none transition-all active:scale-95 flex items-center justify-center group relative overflow-hidden"
            >
                <Link href={whatsappLink} target="_blank" rel="noopener noreferrer">
                    <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <MessageSquare className="h-8 w-8 text-white group-hover:scale-110 transition-transform relative z-10" />
                    <span className="sr-only">Chat on WhatsApp</span>
                </Link>
            </Button>
            
            {/* Identity Badge Tooltip */}
            <div className="absolute right-20 top-1/2 -translate-y-1/2 px-4 py-2 rounded-2xl bg-background/95 backdrop-blur-md border border-border shadow-2xl opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0 transition-all pointer-events-none whitespace-nowrap">
                <div className="flex items-center gap-2">
                    <ShieldCheck size={12} className="text-[#25D366]" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-foreground">
                        Direct <span className="text-[#25D366]">WhatsApp</span> Support
                    </p>
                </div>
            </div>

            {/* Notification Pulse */}
            <div className="absolute -top-1 -right-1 size-4 bg-primary rounded-full border-2 border-background animate-pulse shadow-lg flex items-center justify-center">
                <Activity size={8} className="text-white" />
            </div>
        </div>
      </div>
    </>
  );
}
