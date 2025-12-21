
'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { SidebarProvider, Sidebar, SidebarTrigger, SidebarInset, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarFooter } from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAdmin } from '@/hooks/use-admin';
import Link from 'next/link';
import { LayoutDashboard, Users, Car, Utensils, Package, Truck, DollarSign, Settings, Shield, Power, User as UserIcon, Send, Wrench, Sparkles, Ticket, Building, BedDouble, Mail, UserCog } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { signOut } from 'firebase/auth';
import LoadingSpinner from '@/components/loading-spinner';
import { useIsMobile } from '@/hooks/use-mobile';

const AdminSidebar = () => {
    const pathname = usePathname();
    const auth = useAuth();
    const router = useRouter();

    const handleLogout = async () => {
      if (auth) {
        await signOut(auth);
        router.push('/admin/login');
      }
    };
  
    const menuItems = useMemo(() => [
      { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      {
        group: 'Management',
        items: [
          { href: '/admin/management/users', label: 'Users', icon: Users },
          { href: '/admin/management/drivers', label: 'Drivers', icon: Car },
          { href: '/admin/management/vendors', label: 'Vendors', icon: Utensils },
          { href: '/admin/management/delivery-agents', label: 'Delivery Agents', icon: Truck },
          { href: '/admin/management/orders', label: 'Orders', icon: Package },
          { href: '/admin/management/parcels', label: 'Parcels', icon: Send },
          { href: '/admin/management/handymen', label: 'Handymen', icon: Wrench },
          { href: '/admin/management/nanny', label: 'Nanny/Cleaning', icon: Sparkles },
          { href: '/admin/management/travel', label: 'Travel', icon: Ticket },
          { href: '/admin/management/properties', label: 'Properties', icon: Building },
          { href: '/admin/management/hotels', label: 'Hotels', icon: BedDouble },
        ],
      },
      {
        group: 'Platform',
        items: [
          { href: '/admin/management/admins', label: 'Admins', icon: UserCog },
          { href: '/admin/settings/payments', label: 'Payments', icon: DollarSign },
          { href: '/admin/settings/parcels', label: 'Parcel Settings', icon: Send },
          { href: '/admin/settings/seo', label: 'SEO', icon: Shield },
          { href: '/admin/settings/email', label: 'Email', icon: Mail },
          { href: '/admin/settings/system', label: 'System', icon: Settings },
        ],
      },
    ], []);

    const accountItems = useMemo(() => [
        { href: '/admin/profile', label: 'Account', icon: UserIcon },
    ], []);
  
    return (
      <Sidebar collapsible="icon" variant="sidebar" side="left">
        <SidebarHeader>
          <div className="flex items-center gap-2 p-2">
            <Avatar>
              <AvatarImage src="/logo.png" alt="Logo" />
              <AvatarFallback>EH</AvatarFallback>
            </Avatar>
            <span className="text-lg font-semibold">Eatalyft Admin</span>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            {menuItems.map((menu, index) => (
              <React.Fragment key={index}>
                {menu.href ? (
                  <SidebarMenuItem>
                    <Link href={menu.href} passHref>
                      <SidebarMenuButton isActive={pathname === menu.href} tooltip={menu.label}>
                        <menu.icon />
                        <span>{menu.label}</span>
                      </SidebarMenuButton>
                    </Link>
                  </SidebarMenuItem>
                ) : menu.group && (
                  <SidebarGroup>
                    <SidebarGroupLabel>{menu.group}</SidebarGroupLabel>
                    {menu.items.map(item => (
                       <SidebarMenuItem key={item.href}>
                         <Link href={item.href} passHref>
                           <SidebarMenuButton isActive={pathname.startsWith(item.href)} tooltip={item.label}>
                             <item.icon />
                             <span>{item.label}</span>
                           </SidebarMenuButton>
                         </Link>
                       </SidebarMenuItem>
                    ))}
                  </SidebarGroup>
                )}
              </React.Fragment>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>
            <SidebarMenu>
                {accountItems.map(item => (
                    <SidebarMenuItem key={item.href}>
                        <Link href={item.href} passHref>
                        <SidebarMenuButton isActive={pathname.startsWith(item.href)} tooltip={item.label}>
                            <item.icon />
                            <span>{item.label}</span>
                        </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                ))}
                 <SidebarMenuItem>
                    <SidebarMenuButton onClick={handleLogout} tooltip="Log Out">
                        <Power/>
                        <span>Log Out</span>
                    </SidebarMenuButton>
                 </SidebarMenuItem>
            </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    );
};

const AdminAuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { isAdmin, isLoading } = useAdmin();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAdmin) {
      router.replace('/admin/login');
    }
  }, [isLoading, isAdmin, router]);

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (!isAdmin) {
    return null;
  }

  // Return a placeholder instead of the children to prevent rendering the admin pages
  return (
    <div className="flex h-full w-full items-center justify-center p-8">
        <div className="text-center">
            <h2 className="text-2xl font-bold">Admin Section Under Construction</h2>
            <p className="text-muted-foreground">Data fetching is currently disabled while the database is being set up.</p>
        </div>
    </div>
  );
}


export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isMobile = useIsMobile();

  const publicAdminPages = ['/admin/login'];
  const isPublicPage = publicAdminPages.includes(pathname) || pathname === '/admin';
  
  if (isPublicPage) {
    return <>{children}</>;
  }

  if (isMobile) {
    return (
        <SidebarProvider>
            <AdminSidebar/>
            <AdminAuthGuard>{children}</AdminAuthGuard>
        </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <AdminSidebar />
      <SidebarInset>
        <AdminAuthGuard>{children}</AdminAuthGuard>
      </SidebarInset>
    </SidebarProvider>
  );
}
