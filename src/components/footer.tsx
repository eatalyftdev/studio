'use client';

import Link from 'next/link';
import { Facebook, Instagram, Linkedin, MapPin, Phone, Route, ShieldCheck } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

const coreLinks = [
  { href: '/services/bus-service', key: 'services_bus' },
  { href: '/services/hotel-service', key: 'services_hotel' },
  { href: '/services/handyman-service', key: 'services_handyman' },
  { href: '/services/nanny-service', key: 'services_nanny' },
  { href: '/services/parcel-service', key: 'footer_agent_delivery' },
];

export default function Footer() {
  const { t } = useTranslation();
  const phoneNumber = '237676998732';
  const companyLocation = 'Bamenda, Cameroon';
  const googleMapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(companyLocation)}`;

  return (
    <footer id="contact-footer" className="border-t border-[#27272a] bg-[#0b0b0d] text-[#f4f4f5]">
      <div className="mx-auto max-w-[1400px] px-6 py-16 md:px-12 md:py-20">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <Link href="/#home" className="group flex items-center gap-2.5" prefetch={false}>
              <span className="grid size-10 place-items-center rounded-xl bg-[#c05a41]/15 text-[#d06a4f] transition-transform duration-300 group-hover:-rotate-6"><Route size={19} strokeWidth={1.75} /></span>
              <span className="text-xl font-semibold tracking-tight">EataLyft</span>
            </Link>
            <p className="mt-5 max-w-[34ch] text-sm leading-relaxed text-[#9d9da6]">{t('footer_tagline')}</p>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-[#6b6b74]">Bamenda · Cameroon · XAF</p>
            <div className="mt-6 flex gap-3">
              <Link href="https://www.facebook.com/Eatalyft/" target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="grid size-9 place-items-center rounded-full border border-[#27272a] text-[#9d9da6] transition-colors hover:border-[#c05a41] hover:text-[#d06a4f]" prefetch={false}><Facebook size={16} /></Link>
              <Link href="https://www.instagram.com/eatalyft/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="grid size-9 place-items-center rounded-full border border-[#27272a] text-[#9d9da6] transition-colors hover:border-[#c05a41] hover:text-[#d06a4f]" prefetch={false}><Instagram size={16} /></Link>
              <Link href="https://www.linkedin.com/company/eatalyft" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className="grid size-9 place-items-center rounded-full border border-[#27272a] text-[#9d9da6] transition-colors hover:border-[#c05a41] hover:text-[#d06a4f]" prefetch={false}><Linkedin size={16} /></Link>
            </div>
          </div>

          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#6b6b74]">{t('footer_services')}</p>
            <ul className="mt-5 space-y-3">
              {coreLinks.map(link => <li key={link.href}><Link href={link.href} className="text-sm text-[#9d9da6] transition-colors hover:text-[#f4f4f5]" prefetch={false}>{t(link.key)}</Link></li>)}
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#6b6b74]">{t('footer_company')}</p>
            <ul className="mt-5 space-y-3">
              <li><Link href="/#about" className="text-sm text-[#9d9da6] hover:text-[#f4f4f5]">{t('footer_mission')}</Link></li>
              <li><Link prefetch={false} href="/payments#how-it-works" className="text-sm text-[#9d9da6] hover:text-[#f4f4f5]">{t('footer_how_it_works')}</Link></li>
              <li><Link prefetch={false} href="/agency" className="text-sm text-[#9d9da6] hover:text-[#f4f4f5]">{t('footer_partners')}</Link></li>
              <li><Link prefetch={false} href="/services/games-service" className="text-sm text-[#9d9da6] hover:text-[#f4f4f5]">{t('footer_games')}</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#6b6b74]">{t('footer_support')}</p>
            <ul className="mt-5 space-y-3">
              <li><Link href="/faq" className="text-sm text-[#9d9da6] hover:text-[#f4f4f5]">{t('footer_help')}</Link></li>
              <li><Link href="/track" className="text-sm text-[#9d9da6] hover:text-[#f4f4f5]">{t('footer_track')}</Link></li>
              <li><Link href="/privacy" className="inline-flex items-center gap-2 text-sm text-[#9d9da6] hover:text-[#f4f4f5]"><ShieldCheck size={14} />{t('footer_privacy')}</Link></li>
              <li><Link href="/terms" className="text-sm text-[#9d9da6] hover:text-[#f4f4f5]">{t('footer_terms')}</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#6b6b74]">{t('footer_contact')}</p>
            <div className="mt-5 space-y-3">
              <a href={`tel:${phoneNumber}`} className="flex items-center gap-2 text-sm text-[#9d9da6] hover:text-[#f4f4f5]"><Phone size={15} />+{phoneNumber}</a>
              <a href={googleMapsLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-[#9d9da6] hover:text-[#f4f4f5]"><MapPin size={15} />{companyLocation}</a>
              <Link href="/contact" className="inline-flex rounded-full bg-[#c05a41] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#d06a4f]">{t('footer_contact_us')}</Link>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-3 border-t border-[#27272a] pt-6 font-mono text-[10px] uppercase tracking-[0.15em] text-[#6b6b74] md:flex-row md:items-center md:justify-between">
          <span>{t('footer_copyright', { year: new Date().getFullYear() })}</span>
          <span>{t('footer_payments_note')}</span>
        </div>
      </div>
    </footer>
  );
}
