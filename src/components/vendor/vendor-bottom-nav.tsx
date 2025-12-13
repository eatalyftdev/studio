'use client';

import React from 'react';
import { BarChart, Receipt, Utensils, Star, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
    { label: 'Analytics', icon: BarChart },
    { label: 'Orders', icon: Receipt },
    { label: 'Menu', icon: Utensils },
    { label: 'Reviews', icon: Star },
    { label: 'Customers', icon: Users },
];

interface VendorBottomNavProps {
    activeTab: string;
    setActiveTab: (tab: string) => void;
}

export function VendorBottomNav({ activeTab, setActiveTab }: VendorBottomNavProps) {
    return (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-background-dark/95 backdrop-blur-lg border-t border-white/5">
            <div className="flex justify-around items-center h-[70px] px-2 max-w-lg mx-auto">
                {navItems.map((item) => {
                    const isActive = item.label === activeTab;
                    return (
                        <button 
                            key={item.label} 
                            onClick={() => setActiveTab(item.label)}
                            className={cn(
                                "flex flex-col items-center justify-center gap-1 w-full h-full transition-colors", 
                                isActive ? "text-primary" : "text-white/40 hover:text-white"
                            )}
                        >
                            <item.icon className={cn("h-6 w-6", isActive && 'fill-primary/20')} />
                            <span className="text-[10px] font-bold">{item.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}