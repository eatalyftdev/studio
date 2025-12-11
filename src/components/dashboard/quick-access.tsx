'use client';
import Link from 'next/link';
import { Car, Package, Utensils, ShoppingBasket } from 'lucide-react';

const services = [
    { href: '/ride', label: 'Ride', icon: Car },
    { href: '/food', label: 'Eat', icon: Utensils },
    { href: '/parcel', label: 'Send', icon: Package },
    { href: '/mart', label: 'Mart', icon: ShoppingBasket, promo: 'PROMO' }
];

export function QuickAccess() {
    return (
        <section>
            <h3 className="text-foreground text-xl font-bold mb-4 px-1">Quick Access</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {services.map(service => (
                    <Link href={service.href} key={service.label} className="group relative flex flex-col items-center justify-center gap-3 p-4 aspect-square rounded-2xl bg-card border border-border hover:border-primary/50 hover:bg-secondary transition-all duration-300">
                        <div className="size-12 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary group-hover:scale-110 transition-all duration-300">
                            <service.icon className="text-primary group-hover:text-white h-7 w-7" />
                        </div>
                        <span className="text-muted-foreground group-hover:text-white font-bold text-base">{service.label}</span>
                        {service.promo && (
                             <span className="absolute top-2 right-2 bg-green-500 text-[10px] text-black font-bold px-1.5 py-0.5 rounded-full">{service.promo}</span>
                        )}
                    </Link>
                ))}
            </div>
        </section>
    );
}
