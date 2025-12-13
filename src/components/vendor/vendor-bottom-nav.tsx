'use client';

import React from 'react';
import { BarChart, Receipt, Utensils, Star, Users, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';
import Link from 'next/link';

const navItems = [
    { label: 'Analytics', icon: BarChart, href: '/vendor/dashboard', match: 'Analytics' },
    { label: 'Orders', icon: Receipt, href: '/vendor/dashboard', match: 'Orders' },
    { label: 'Menu', icon: Utensils, href: '/vendor/dashboard', match: 'Menu' },
    { label: 'Reviews', icon: Star, href: '/vendor/dashboard', match: 'Reviews' },
    { label: 'Profile', icon: User, href: '/vendor/profile' },
];

interface VendorBottomNavProps {
    activeTab: string;
    setActiveTab: (tab: string) => void;
}

export function VendorBottomNav({ activeTab, setActiveTab }: VendorBottomNavProps) {
    const pathname = usePathname();

    return (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-background-dark/95 backdrop-blur-lg border-t border-white/5">
            <div className="flex justify-around items-center h-[70px] px-2 max-w-lg mx-auto">
                {navItems.map((item) => {
                    const isDashboardTab = item.href === '/vendor/dashboard';
                    const isActive = isDashboardTab ? item.match === activeTab : pathname === item.href;
                    
                    const handleClick = () => {
                        if (isDashboardTab && item.match) {
                            setActiveTab(item.match);
                        }
                    };

                    const buttonContent = (
                        <>
                           <item.icon className={cn("h-6 w-6", isActive && 'fill-primary/20')} />
                           <span className="text-[10px] font-bold">{item.label}</span>
                        </>
                    );
                    
                    return isDashboardTab ? (
                         <button 
                            key={item.label} 
                            onClick={handleClick}
                            className={cn(
                                "flex flex-col items-center justify-center gap-1 w-full h-full transition-colors", 
                                isActive ? "text-primary" : "text-white/40 hover:text-white"
                            )}
                        >
                           {buttonContent}
                        </button>
                    ) : (
                        <Link
                            key={item.label}
                            href={item.href}
                            className={cn(
                                "flex flex-col items-center justify-center gap-1 w-full h-full transition-colors",
                                isActive ? "text-primary" : "text-white/40 hover:text-white"
                            )}
                        >
                            {buttonContent}
                        </Link>
                    )
                })}
            </div>
        </div>
    );
}
