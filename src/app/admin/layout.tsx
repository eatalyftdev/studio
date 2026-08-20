'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { SidebarProvider, Sidebar, SidebarTrigger, SidebarInset, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarFooter } from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAdmin } from '@/hooks/use-admin';
import Link from 'next/link';
import Image from 'next/image';
import { 
    LayoutDashboard, 
    Users, 
    Car, 
    ShoppingBag,
    Utensils, 
    Package, 
    Truck, 
    DollarSign, 
    Settings, 
    Shield, 
    Power, 
    User as UserIcon, 
    Send, 
    Search, 
    Bell, 
    Moon, 
    Sun, 
    ChevronDown, 
    Ticket, 
    ShoppingCart, 
    Building, 
    Wallet, 
    ReceiptText, 
    Boxes, 
    MessageSquare, 
    LifeBuoy, 
    FileQuestion, 
    FileText, 
    Sparkles, 
    Megaphone, 
    Tag, 
    Coins, 
    Percent,
    Plane, 
    Handshake, 
    Quote,
    UserPlus,
    Receipt,
    ChefHat,
    History as HistoryIcon,
    Activity as ActivityIcon,
    Navigation,
    Bus,
    QrCode,
    Wrench,
    Baby,
    LayoutGrid,
    Weight,
    Zap,
    Globe,
    CreditCard,
    Star,
    Image as ImageIcon,
    ShieldCheck,
    BedDouble,
    Calendar,
    MapPin,
    Mail,
    UserCog,
    Calculator,
    ServerCrash,
    Radio,
    Lock,
    Loader2,
    KeyRound,
    Plug2,
    Timer,
    HeartPulse,
    Siren,
    Bot,
    Hash,
    UserCheck,
    Database,
    CloudUpload,
    Smartphone,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { useAdminActivities } from '@/hooks/use-admin-activities';
import { formatDistanceToNow } from 'date-fns';
import { playNotificationSound } from '@/lib/sound';
import { doc } from 'firebase/firestore';
import { PendingSetupBanner } from '@/components/auth/PendingSetupBanner';
import { BorderAvatar } from '@/components/shadcn-space/avatar/avatar-04';
import type { UserRole } from '@/services/auth.service';

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  permission?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const AdminSidebar = () => {
    const pathname = usePathname();
    const { user, hasPermission, isSuperAdmin } = useAdmin();
    const firestore = useFirestore();

    const seoConfigRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/seo', 'config');
    }, [firestore]);
    const { data: seoConfig } = useDoc<any>(seoConfigRef);

    const menuGroups = useMemo<NavGroup[]>(() => [
      {
        label: 'Fleet & Commerce',
        items: [
          { href: '/admin/management/users', label: 'Users', icon: Users, permission: 'users' },
          { href: '/admin/management/dispatch', label: 'Dispatch Hub', icon: UserCog, permission: 'dispatch' },
          { href: '/admin/management/accountants', label: 'Ledger Personnel', icon: Calculator, permission: 'accountants' },
          { href: '/admin/management/drivers', label: 'Pilots', icon: Car, permission: 'drivers' },
          { href: '/admin/management/delivery-agents', label: 'Agents', icon: Truck, permission: 'agents' },
          { href: '/admin/management/vendors', label: 'Vendors', icon: Utensils, permission: 'vendors' },
          { href: '/admin/management/shops', label: 'Esse Shops', icon: ShoppingBag, permission: 'shops' },
          { href: '/admin/management/influencers', label: 'Influencers', icon: Star, permission: 'influencers' },
          { href: '/admin/management/hotels', label: 'Hotels', icon: BedDouble, permission: 'hotels' },
          { href: '/admin/management/rooms', label: 'Room Registry', icon: LayoutGrid, permission: 'rooms' },
          { href: '/admin/management/hotel-bookings', label: 'Stay Manifests', icon: Calendar, permission: 'hotel_bookings' },
          { href: '/admin/management/handymen', label: 'Technicians', icon: Wrench, permission: 'handymen' },
          { href: '/admin/management/nanny', label: 'Caregivers', icon: Baby, permission: 'nannies' },
          { href: '/admin/management/agencies', label: 'Agencies', icon: Building, permission: 'agencies' },
          { href: '/admin/management/stations', label: 'Station Management', icon: MapPin, permission: 'agencies' },
          { href: '/admin/management/sub-agents', label: 'Sub-Agent Registry', icon: Users, permission: 'agencies' },
          { href: '/admin/management/trips', label: 'Inter-City Missions', icon: Bus, permission: 'trips' },
          { href: '/admin/management/menu', label: 'Global Menu', icon: LayoutGrid, permission: 'menu' },
          { href: '/admin/management/bus-tickets', label: 'Bus Tickets', icon: Ticket, permission: 'bus_tickets' },
          { href: '/admin/management/subscriptions', label: 'Ride Subscriptions', icon: CreditCard, permission: 'rides' },
        ],
      },
      {
        label: 'Mission History',
        items: [
          { href: '/admin/management/rides', label: 'Mobility Log', icon: HistoryIcon, permission: 'rides' },
          { href: '/admin/management/food-orders', label: 'Food Orders', icon: ShoppingCart, permission: 'food_orders' },
          { href: '/admin/management/parcels', label: 'Parcels', icon: Send, permission: 'parcels' },
          { href: '/admin/management/handyman-jobs', label: 'FixHub Log', icon: Wrench, permission: 'handyman_jobs' },
          { href: '/admin/management/nanny-jobs', label: 'LyftCare Log', icon: Baby, permission: 'nanny_jobs' },
        ],
      },
      {
        label: 'Content & Engagement',
        items: [
          { href: '/admin/management/destinations', label: 'Top Cities', icon: MapPin, permission: 'content' },
          { href: '/admin/management/faqs', label: 'FAQ Hub', icon: FileQuestion, permission: 'content' },
          { href: '/admin/management/blog', label: 'Editorial Hub', icon: FileText, permission: 'content' },
          { href: '/admin/management/travel-deals', label: 'Corridor Ads', icon: Plane, permission: 'content' },
          { href: '/admin/management/dashboard-content', label: 'Dashboard Ads & Promos', icon: Megaphone, permission: 'content' },
          { href: '/admin/management/partners', label: 'Brand Partners', icon: Handshake, permission: 'content' },
          { href: '/admin/management/testimonials', label: 'Feedback registry', icon: Quote, permission: 'content' },
        ]
      },
      {
        label: 'Communication & Finance',
        items: [
          { href: '/admin/management/payouts', label: 'Payout Hub', icon: CreditCard, permission: 'payouts' },
          { href: '/admin/management/commissions', label: 'Commission Engine', icon: Percent, permission: 'commissions' },
          { href: '/admin/management/promotions', label: 'Promo Codes', icon: Tag, permission: 'promotions' },
          { href: '/admin/management/broadcasts', label: 'Push Hub', icon: Megaphone, permission: 'broadcasts' },
          { href: '/admin/management/tickets', label: 'Support Nexus', icon: LifeBuoy, permission: 'tickets' },
          { href: '/admin/management/email-compose', label: 'Email Composer', icon: Mail, permission: 'email_compose' },
          { href: '/admin/management/email-logs', label: 'Email Registry', icon: ReceiptText, permission: 'email_logs' },
          { href: '/admin/management/email-templates', label: 'Template Builder', icon: FileText, permission: 'email_templates' },
          { href: '/admin/management/campaigns', label: 'Campaign Engine', icon: Send, permission: 'campaigns' },
          { href: '/admin/management/messages', label: 'Inter-App Comms', icon: MessageSquare, permission: 'messages' },
          { href: '/admin/management/chat-monitor', label: 'Chat Monitor', icon: MessageSquare, permission: 'chat_monitor' },
          { href: '/admin/elyft-ai', label: 'Elyft AI Command Center', icon: Bot, permission: 'settings' },
          { href: '/admin/whatsapp', label: 'WhatsApp Gateway', icon: QrCode, permission: 'settings' },
          { href: '/admin/whatsapp/broadcast', label: 'WA Broadcast Campaigns', icon: Megaphone, permission: 'settings' },
          { href: '/admin/management/transactions', label: 'Ledger Audit', icon: ReceiptText, permission: 'transactions' },
        ],
      },
      {
        label: 'Access Control',
        items: [
          { href: '/admin/management/admins', label: 'Admins Management', icon: Shield },
          { href: '/admin/management/roles', label: 'Role Management', icon: Lock },
        ],
      },
      {
        label: 'EL-Schema v2',
        items: [
          { href: '/admin/management/customers',    label: 'Customers Registry',    icon: UserCheck,   permission: 'users' },
          { href: '/admin/management/dispatchers',  label: 'Dispatchers',           icon: Radio,       permission: 'dispatch' },
          { href: '/admin/management/el-registry',  label: 'EL-Registry & Counters',icon: Hash,        permission: 'settings' },
          { href: '/admin/management/orders',       label: 'EL Orders',             icon: ShoppingCart, permission: 'food_orders' },
        ],
      },
      {
        label: 'Core Infrastructure',
        items: [
          { href: '/admin/management/assets', label: 'Asset Audit', icon: ShieldCheck, permission: 'assets' },
          { href: '/admin/management/fleet', label: 'Fleet Audit', icon: Bus, permission: 'fleet' },
          { href: '/admin/app-config', label: 'Remote App Config', icon: Smartphone, permission: 'settings' },
          { href: '/admin/app-screens', label: 'App Screen Manager', icon: LayoutGrid, permission: 'settings' },
          { href: '/admin/settings/modules', label: 'Modules Control', icon: Power, permission: 'settings' },
          { href: '/admin/settings/system', label: 'System Config', icon: Settings, permission: 'settings' },
          { href: '/admin/settings/email', label: 'Email Control', icon: Mail, permission: 'settings' },
          { href: '/admin/settings/rides', label: 'Mobility Fare', icon: Navigation, permission: 'settings' },
          { href: '/admin/settings/parcels', label: 'Logistics Fare', icon: Weight, permission: 'settings' },
          { href: '/admin/settings/bus', label: 'Bus Pricing', icon: Bus, permission: 'settings' },
          { href: '/admin/analytics/bus', label: 'Bus Analytics', icon: Bus, permission: 'settings' },
          { href: '/admin/settings/payments', label: 'Payment Gateway', icon: Zap, permission: 'settings' },
          { href: '/admin/settings/proximity', label: 'Proximity Engine', icon: Radio, permission: 'settings' },
          { href: '/admin/dispatch/dashboard', label: 'Dispatch Center', icon: MapPin, permission: 'dispatch' },
          { href: '/admin/settings/loyalty', label: 'Star Rewards', icon: Coins, permission: 'settings' },
          { href: '/admin/settings/seo', label: 'SEO & Metadata', icon: Globe, permission: 'settings' },
          { href: '/admin/settings/third-party', label: 'Third-Party Hub', icon: Boxes, permission: 'settings' },
          { href: '/admin/settings/env-manager', label: 'Env Manager', icon: KeyRound, permission: 'settings' },
          { href: '/admin/settings/integrations', label: 'Integrations', icon: Plug2, permission: 'settings' },
          { href: '/admin/settings/jobs', label: 'System Jobs', icon: Timer, permission: 'settings' },
          { href: '/admin/settings/health', label: 'System Health', icon: HeartPulse, permission: 'settings' },
          { href: '/admin/settings/incidents', label: 'Incidents', icon: Siren, permission: 'settings' },
          { href: '/admin/management/system-updates', label: 'Update Ledger', icon: Sparkles, permission: 'settings' },
          { href: '/admin/management/server-logs', label: 'Server Logs', icon: ServerCrash, permission: 'settings' },
          { href: '/admin/migration', label: 'DB Migration Monitor', icon: Database, permission: 'settings' },
          { href: '/status', label: 'System Status', icon: ActivityIcon },
        ]
      }
    ], []);

    const filteredGroups = useMemo(() => {
      return menuGroups.map(group => ({
        ...group,
        items: group.items.filter(item => {
          if (!item.permission) return true;
          return hasPermission(item.permission);
        }),
      })).filter(group => group.items.length > 0);
    }, [menuGroups, hasPermission]);
  
    return (
      <Sidebar collapsible="icon" className="border-r border-border/50 bg-sidebar text-sidebar-foreground">
        <SidebarHeader className="py-6 px-6">
          <Link href="/admin/dashboard" className="flex items-center gap-3 group">
            {seoConfig?.logoUrl ? (
                <div className="relative size-10 transition-transform group-hover:scale-105">
                    <Image src={seoConfig.logoUrl} alt="Admin Logo" fill className="object-contain" unoptimized />
                </div>
            ) : (
                <div className="size-10 bg-primary rounded-lg flex items-center justify-center shadow-lg shadow-primary/20">
                    <span className="text-2xl font-black italic text-white">E</span>
                </div>
            )}
            <span className="text-xl font-black tracking-tighter group-data-[collapsible=icon]:hidden text-sidebar-foreground uppercase truncate max-w-[120px]">
                {seoConfig?.title?.split('|')[0] || 'EATALYFT'}
            </span>
          </Link>
        </SidebarHeader>
        <SidebarContent className="px-4">
          <SidebarMenu>
            <SidebarMenuItem>
                <Link href="/admin/dashboard" passHref>
                    <SidebarMenuButton 
                    isActive={pathname === '/admin/dashboard'} 
                    tooltip="Dashboard"
                    className={cn(
                        "h-11 rounded-full px-4 font-medium transition-all mb-4",
                        pathname === '/admin/dashboard' ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    )}
                    >
                    <LayoutDashboard className="size-5" />
                    <span>Dashboard Overview</span>
                    </SidebarMenuButton>
                </Link>
            </SidebarMenuItem>

            {filteredGroups.map((group, gIdx) => (
                <SidebarGroup key={gIdx} className="mb-4">
                    <SidebarGroupLabel className="px-4 text-[10px] font-bold uppercase tracking-[0.2em] text-sidebar-foreground/50 mb-2">{group.label}</SidebarGroupLabel>
                    {group.items.map(item => (
                       <SidebarMenuItem key={item.href}>
                         <Link href={item.href} passHref>
                           <SidebarMenuButton 
                             isActive={pathname.startsWith(item.href)} 
                             tooltip={item.label}
                             className={cn(
                                "h-11 rounded-full px-4 font-medium transition-all mb-1",
                                pathname.startsWith(item.href) ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            )}
                           >
                             <item.icon className="size-5" />
                             <span>{item.label}</span>
                           </SidebarMenuButton>
                         </Link>
                       </SidebarMenuItem>
                    ))}
                </SidebarGroup>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="p-4">
             <div className="rounded-xl bg-sidebar-accent p-4 group-data-[collapsible=icon]:hidden">
                <p className="text-xs font-bold text-sidebar-accent-foreground mb-1">Eatalyft Horizon</p>
                <p className="text-[10px] text-sidebar-foreground/60 mb-3">Core Administration Terminal</p>
                <Button size="sm" variant="secondary" className="w-full text-[10px] font-bold h-8 bg-primary hover:bg-primary/90 text-white border-none">SUPPORT</Button>
             </div>
        </SidebarFooter>
      </Sidebar>
    );
};

const AdminTopHeader = () => {
    const { user, adminProfile } = useAdmin();
    const auth = useAuth();
    const router = useRouter();
    const [theme, setTheme] = useState('light');
    const { activities, isLoading } = useAdminActivities(10);
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

    useEffect(() => {
        const storedTheme = localStorage.getItem('theme') || 'light';
        setTheme(storedTheme);
        const storedLastRead = localStorage.getItem('admin_last_read_activity') || '0';
        setLastReadTimestamp(parseInt(storedLastRead));
    }, []);

    useEffect(() => {
        if (!isLoading && activities.length > 0) {
            const latestTimestamp = activities[0].timestamp.getTime();
            if (latestTimestamp > lastReadTimestamp) {
                playNotificationSound();
            }
        }
    }, [activities, isLoading, lastReadTimestamp]);

    const unreadCount = useMemo(() => {
        return activities.filter(a => a.timestamp.getTime() > lastReadTimestamp).length;
    }, [activities, lastReadTimestamp]);

    const toggleTheme = () => {
        const newTheme = theme === 'light' ? 'dark' : 'light';
        setTheme(newTheme);
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    };

    const handleLogout = () => { if (auth) performLogout(auth, '/admin/login'); };

    const getIcon = (type: string) => {
        switch (type) {
            case 'signup': return { icon: UserPlus, color: 'text-blue-500', bg: 'bg-blue-500/10' };
            case 'ride': return { icon: Car, color: 'text-primary', bg: 'bg-primary/10' };
            case 'parcel': return { icon: Package, color: 'text-orange-500', bg: 'bg-orange-500/10' };
            case 'food': return { icon: Utensils, color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
            case 'transaction': return { icon: Wallet, color: 'text-green-500', bg: 'bg-green-500/10' };
            default: return { icon: Receipt, color: 'text-gray-500', bg: 'bg-gray-500/10' };
        }
    };

    const roleLabel = adminProfile?.isSuperAdmin ? 'Super Admin'
      : adminProfile?.role ? adminProfile.role.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())
      : 'Admin';

    return (
        <header className="sticky top-0 z-40 w-full bg-background/95 backdrop-blur-md border-b border-border/50 h-16 md:h-20 px-4 md:px-6 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-4 flex-1">
                <SidebarTrigger className="md:hidden" />
                <div className="hidden md:flex items-center gap-2 max-w-md w-full relative">
                    <Search className="absolute left-3 size-4 text-muted-foreground" />
                    <Input className="w-full bg-secondary/50 border-none pl-10 rounded-full h-10 text-sm focus-visible:ring-primary/20" placeholder="Type to search..." />
                </div>
            </div>

            <div className="flex items-center gap-3 md:gap-6">
                <div className="flex items-center gap-2 border-r border-border pr-4">
                    <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full bg-secondary/50 text-muted-foreground hover:text-primary h-9 w-9">
                        {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
                    </Button>
                    
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="relative rounded-full bg-secondary/50 text-muted-foreground hover:text-primary transition-all h-9 w-9">
                                <Bell className="size-4" />
                                {unreadCount > 0 && <span className="absolute top-2 right-2 size-2 bg-primary rounded-full animate-pulse ring-2 ring-background"></span>}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-[320px] p-0 mt-2 rounded-2xl overflow-hidden shadow-2xl border-border/50">
                            <div className="flex items-center justify-between p-4 border-b bg-background">
                                <h3 className="text-lg font-bold text-foreground">System Alerts</h3>
                                {unreadCount > 0 && <Badge className="bg-primary hover:bg-primary text-white font-bold border-none rounded-lg px-2">{unreadCount} new</Badge>}
                            </div>
                            <div className="max-h-[400px] overflow-y-auto bg-background">
                                {activities.slice(0, 5).map((activity) => {
                                    const { icon: Icon, color, bg } = getIcon(activity.type);
                                    const isUnread = activity.timestamp.getTime() > lastReadTimestamp;
                                    return (
                                        <DropdownMenuItem key={activity.id} className={cn(
                                            "flex items-start gap-4 p-4 border-b border-border/10 cursor-pointer transition-colors focus:bg-muted/50",
                                            isUnread && "bg-primary/5"
                                        )}>
                                            <div className={cn("size-10 rounded-lg flex items-center justify-center shrink-0 shadow-sm", bg, color)}>
                                                <Icon className="size-5" />
                                            </div>
                                            <div className="flex flex-col gap-0.5 min-w-0">
                                                <p className="font-bold text-sm text-foreground truncate uppercase tracking-tighter">{activity.title}</p>
                                                <p className="text-[11px] text-muted-foreground font-medium line-clamp-1">{activity.subtitle}</p>
                                                <p className="text-[9px] font-black text-muted-foreground uppercase opacity-60 mt-1">{formatDistanceToNow(activity.timestamp, { addSuffix: true })}</p>
                                            </div>
                                        </DropdownMenuItem>
                                    );
                                })}
                                {activities.length === 0 && !isLoading && (
                                    <div className="p-12 text-center text-muted-foreground">
                                        <Bell className="size-8 mx-auto opacity-20 mb-2" />
                                        <p className="text-xs font-bold uppercase tracking-widest">No alerts logged</p>
                                    </div>
                                )}
                            </div>
                            <div className="p-4 bg-background">
                                <Link href="/admin/notifications" className="w-full">
                                    <Button variant="outline" className="w-full rounded-xl h-12 text-primary font-bold border-primary/10 hover:bg-primary hover:text-white transition-all">
                                        View All Logs
                                    </Button>
                                </Link>
                            </div>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button className="flex items-center gap-3 group outline-none">
                            <div className="flex flex-col items-end hidden md:flex">
                                <span className="text-sm font-bold leading-none text-foreground">{user?.displayName || 'Admin'}</span>
                                <span className="text-[10px] font-medium text-muted-foreground uppercase mt-1">{roleLabel}</span>
                            </div>
                            <BorderAvatar
                                className="size-9 md:size-11"
                                src={user?.photoURL || undefined}
                                alt={user?.displayName || 'Admin avatar'}
                                fallback={user?.displayName?.[0] || 'A'}
                                showVerification={Boolean(adminProfile?.isSuperAdmin || adminProfile?.role)}
                            />
                            <ChevronDown className="size-4 text-muted-foreground group-hover:text-primary transition-all hidden md:block" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 mt-2 rounded-2xl">
                        <DropdownMenuLabel>My Account</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild className="cursor-pointer py-3 text-foreground">
                            <Link href="/admin/profile" className="flex items-center gap-2">
                                <UserIcon size={16}/> Profile Settings
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem className="cursor-pointer py-3 text-foreground" asChild>
                            <Link href="/admin/settings/system" className="flex items-center gap-2">
                                <Settings size={16}/> System Config
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive cursor-pointer py-3">
                            <Power size={16} className="mr-2"/> Log Out
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </header>
    );
};

const AdminAuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { isAdmin, isLoading, role, adminProfile } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAdmin) {
      router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [isAdmin, isLoading, router, pathname]);

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Verifying Access</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) return null;

  const profileStatus: string = (adminProfile as any)?.status ?? 'active';

  return (
    <>
      <PendingSetupBanner role={role as UserRole} status={profileStatus} />
      {children}
    </>
  );
};


export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const publicAdminPages = ['/admin/login', '/admin/setup', '/admin/signup'];
  const isPublicPage = publicAdminPages.includes(pathname);
  
  if (isPublicPage) {
    return (
      <div style={{ minHeight: '100vh', background: '#0A0E1A' }}>
        {children}
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AdminSidebar />
      <SidebarInset className="bg-background w-full flex-1 min-w-0 min-h-dvh flex flex-col">
        <AdminAuthGuard>
            <AdminTopHeader />
            <div className="w-full flex-1 flex flex-col p-4 md:p-6 lg:p-8 overflow-y-auto">
                <div className="w-full flex-1 flex flex-col min-w-0 max-w-7xl mx-auto">
                    {children}
                </div>
            </div>
        </AdminAuthGuard>
      </SidebarInset>
    </SidebarProvider>
  );
}

