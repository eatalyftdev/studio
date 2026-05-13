
'use client';

import React from 'react';
import { 
    Sidebar, 
    SidebarHeader, 
    SidebarContent, 
    SidebarMenu, 
    SidebarMenuItem, 
    SidebarMenuButton, 
    SidebarGroup, 
    SidebarGroupLabel, 
    SidebarFooter 
} from '@/components/ui/sidebar';
import { useUser, useAuth } from '@/firebase';
import { performLogout } from '@/lib/logout';
import Link from 'next/link';

import { 
    LayoutDashboard, 
    Receipt, 
    DollarSign, 
    Power, 
    User as UserIcon, 
    ShieldCheck,
    Zap,
    Scale,
    FileText,
    Activity,
    CreditCard,
    Building2,
    Users
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { cn } from '@/lib/utils';

/**
 * @fileOverview Universal Accounting Sidebar.
 * High-fidelity terminal for Accountants to manage global settlements.
 */
export default function LedgerSidebar() {
    const pathname = usePathname();
    const auth = useAuth();
    const { user } = useUser();
    const router = useRouter();

    const handleLogout = async () => {
      if (auth) {
        await performLogout(auth, '/ledger/login');
      }
    };
  
    const menuGroups = [
      {
        label: 'Oversight',
        items: [
          { href: '/ledger/dashboard', label: 'Dashboard Hub', icon: LayoutDashboard },
          { href: '/ledger/transactions', label: 'Global Ledger', icon: Receipt },
        ],
      },
      {
        label: 'Finality',
        items: [
          { href: '/ledger/settlements', label: 'Payout Authority', icon: CreditCard },
          { href: '/ledger/reports', label: 'Audit Reports', icon: FileText },
        ],
      },
      {
        label: 'Ecosystem Registry',
        items: [
          { href: '/ledger/partners', label: 'Partner Wallets', icon: Building2 },
          { href: '/ledger/users', label: 'Client Nodes', icon: Users },
        ],
      }
    ];
  
    return (
      <Sidebar collapsible="icon" className="border-r border-border/50 bg-sidebar text-sidebar-foreground">
        <SidebarHeader className="py-8 px-6">
          <Link href="/ledger/dashboard" className="flex items-center gap-4 group">
            <div className="size-12 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:rotate-6 transition-all duration-500">
                <Scale className="text-white size-7" />
            </div>
            <div className="flex flex-col group-data-[collapsible=icon]:hidden animate-in fade-in slide-in-from-left-2 duration-700">
                <span className="text-xl font-black tracking-tighter text-sidebar-foreground uppercase leading-none">Ledger Hub</span>
                <span className="text-[8px] font-black text-primary tracking-[0.4em] uppercase mt-1.5 opacity-60">Sync AM-04</span>
            </div>
          </Link>
        </SidebarHeader>

        <SidebarContent className="px-4 pt-6">
          <SidebarMenu>
            {menuGroups.map((group, gIdx) => (
                <SidebarGroup key={gIdx} className="mb-6">
                    <SidebarGroupLabel className="px-4 text-[9px] font-black uppercase tracking-[0.3em] text-sidebar-foreground/50 mb-4">{group.label}</SidebarGroupLabel>
                    {group.items.map((item) => (
                        <SidebarMenuItem key={item.href} className="mb-1">
                            <Link href={item.href} passHref>
                            <SidebarMenuButton 
                                isActive={pathname === item.href} 
                                tooltip={item.label}
                                className={cn(
                                    "h-12 rounded-xl px-4 font-bold transition-all duration-500 text-[11px] uppercase tracking-widest",
                                    pathname === item.href ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                )}
                            >
                                <item.icon className={cn("size-5", pathname === item.href && "animate-pulse")} />
                                <span>{item.label}</span>
                            </SidebarMenuButton>
                            </Link>
                        </SidebarMenuItem>
                    ))}
                </SidebarGroup>
            ))}
          </SidebarMenu>
        </SidebarContent>

        <SidebarFooter className="p-6 bg-sidebar-accent/20 mt-auto">
            <SidebarMenu className="gap-4">
                 <SidebarMenuItem>
                    <button 
                        onClick={handleLogout} 
                        className="w-full flex items-center gap-4 h-12 rounded-xl px-4 text-destructive font-black uppercase tracking-[0.2em] text-[10px] hover:bg-destructive/10 transition-all"
                    >
                        <Power className="size-5" />
                        <span className="group-data-[collapsible=icon]:hidden">Terminate Session</span>
                    </button>
                 </SidebarMenuItem>
            </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

    );
}
