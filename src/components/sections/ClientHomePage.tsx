'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MessageSquare } from 'lucide-react';
import { useUser } from '@/firebase';

export default function ClientHomePage() {
  const { isUserLoading } = useUser();
  const [showBubble, setShowBubble] = useState(false);

  useEffect(() => {
    if (!isUserLoading) {
      setShowBubble(true);
    }
  }, [isUserLoading]);

  const phoneNumber = "237676998732";
  const whatsappMessage = encodeURIComponent("Hello Eatalyft! I have a question.");
  const whatsappLink = `https://wa.me/${phoneNumber}?text=${whatsappMessage}`;

  if (!showBubble) {
    return null; // Optimized for Verification: Do not return a full-page loader on the home page
  }

  return (
    <Button asChild className="fixed bottom-6 right-6 h-16 w-16 rounded-full shadow-2xl z-40 animate-bounce">
        <Link href={whatsappLink} target="_blank">
            <MessageSquare className="h-8 w-8" />
            <span className="sr-only">Chat on WhatsApp</span>
        </Link>
    </Button>
  );
}
