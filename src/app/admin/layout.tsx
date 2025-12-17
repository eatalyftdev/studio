
'use client';

import React, { useEffect, useState } from 'react';
import { SidebarProvider, Sidebar, SidebarTrigger, SidebarInset, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarFooter } from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAdmin } from '@/hooks/use-admin';
import Link from 'next/link';
import { LayoutDashboard, Users, Car, Utensils, Package, Truck, DollarSign, Settings, Shield, Power, User as UserIcon, Send, Wrench, Sparkles, Ticket, Building, BedDouble, Mail } from 'lucide-react';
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
  
    const menuItems = [
      { href: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      {
        group: 'Management',
        items: [
          { href: '/admin/management/users', label: 'Users', icon: Users },
          { href: '/admin/management/drivers', label: 'Drivers', icon: Car },
          { href: '/admin/management/vendors', label: 'Vendors', icon: Utensils },
          { href: '/admin/management/delivery-agents', label: 'Delivery Agents', icon: Truck },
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
          { href: '/admin/settings/payments', label: 'Payments', icon: DollarSign },
          { href: '/admin/settings/seo', label: 'SEO', icon: Shield },
          { href: '/admin/settings/email', label: 'Email', icon: Mail },
          { href: '/admin/settings/system', label: 'System', icon: Settings },
        ],
      },
    ];

    const accountItems = [
        { href: '/admin/profile', label: 'Account', icon: UserIcon },
    ];
  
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
  const [isAllowed, setIsAllowed] = useState(false);

  useEffect(() => {
    // This effect runs only when the authentication state (isLoading, isAdmin) changes.
    // It does not depend on any dashboard data.
    if (isLoading) {
      return; // Wait until the authentication check is complete.
    }
    
    if (!isAdmin) {
      // If the user is not an admin, redirect them to the login page.
      router.replace('/admin/login');
      return;
    }

    // If the user is an admin, grant access and allow rendering of the children.
    // This state change happens only once per successful authentication.
    setIsAllowed(true);

  }, [isAdmin, isLoading, router]);

  // While checking authentication or if not allowed, render a loading spinner.
  // This prevents the children (the dashboard) from mounting prematurely and
  // avoids any visual flicker.
  if (!isAllowed) {
    return <LoadingSpinner />;
  }

  // Once access is granted, render the dashboard components.
  return <>{children}</>;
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
