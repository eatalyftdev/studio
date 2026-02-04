
"use client";

import Link from "next/link";
import { Facebook, Twitter, Instagram, Linkedin, Phone, MapPin, ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n.tsx";

export default function Footer() {
  const phoneNumber = "237676998732";
  const phoneLink = `tel:${phoneNumber}`;
  const companyLocation = "Bamenda, Cameroon";
  const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(companyLocation)}`;
  const { t } = useTranslation();

  return (
    <footer id="contact-footer" className="bg-accent text-accent-foreground py-12 md:py-16">
      <div className="container mx-auto grid grid-cols-1 gap-8 px-4 md:grid-cols-2 lg:grid-cols-4 md:px-6">
        <div className="flex flex-col gap-4">
          <Link href="#" className="flex items-center gap-2" prefetch={false}>
            <span className="text-2xl font-bold font-headline text-primary">
              Eatalyft
            </span>
          </Link>
          <p className="text-sm">
            {t('footer_tagline')}
          </p>
          <div className="flex gap-4">
            <Link href="https://twitter.com/eatalyft" target="_blank" rel="noopener noreferrer" className="hover:text-primary" prefetch={false}>
              <Twitter className="h-5 w-5" />
            </Link>
            <Link href="https://www.facebook.com/Eatalyft/" target="_blank" rel="noopener noreferrer" className="hover:text-primary" prefetch={false}>
              <Facebook className="h-5 w-5" />
            </Link>
            <Link href="https://www.linkedin.com/company/eatalyft" target="_blank" rel="noopener noreferrer" className="hover:text-primary" prefetch={false}>
              <Linkedin className="h-5 w-5" />
            </Link>
            <Link href="https://www.instagram.com/eatalyft/" target="_blank" rel="noopener noreferrer" className="hover:text-primary" prefetch={false}>
              <Instagram className="h-5 w-5" />
            </Link>
          </div>
        </div>
        <div className="grid gap-2">
          <h3 className="text-lg font-semibold font-headline">{t('footer_company')}</h3>
          <Link href="#services" className="text-sm hover:text-primary" prefetch={false}>
            {t('footer_services')}
          </Link>
          <Link href="/faq" className="text-sm hover:text-primary flex items-center gap-1" prefetch={false}>
            FAQ Hub <ExternalLink size={12} />
          </Link>
          <Link href="/blog" className="text-sm hover:text-primary" prefetch={false}>
            Platform Blog
          </Link>
          <Link href="/contact" className="text-sm hover:text-primary" prefetch={false}>
            {t('footer_contact_us')}
          </Link>
        </div>
        <div className="grid gap-2">
          <h3 className="text-lg font-semibold font-headline">{t('footer_legal')}</h3>
          <Link href="/terms" className="text-sm hover:text-primary" prefetch={false}>
            {t('footer_terms')}
          </Link>
          <Link href="/privacy" className="text-sm hover:text-primary" prefetch={false}>
            {t('footer_privacy')}
          </Link>
          <Link href="/cookie-policy" className="text-sm hover:text-primary" prefetch={false}>
            {t('footer_cookie')}
          </Link>
           <Link href="/track" className="text-sm hover:text-primary" prefetch={false}>
            Track Your Order
          </Link>
        </div>
        <div className="grid gap-2">
          <h3 className="text-lg font-semibold font-headline">{t('footer_contact')}</h3>
           <a href={phoneLink} className="text-sm hover:text-primary flex items-center gap-2">
             <Phone className="h-4 w-4" />
             <span>+{phoneNumber}</span>
           </a>
           <a href={googleMapsLink} target="_blank" rel="noopener noreferrer" className="text-sm hover:text-primary flex items-center gap-2">
              <MapPin className="h-4 w-4" />
             <span>{companyLocation}</span>
           </a>
        </div>
      </div>
      <div className="container mx-auto mt-8 border-t border-muted pt-6 text-center text-sm">
        {t('footer_copyright', { year: new Date().getFullYear() })}
      </div>
    </footer>
  );
}
