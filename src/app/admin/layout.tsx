'use client';

import React from 'react';
import { SidebarProvider, Sidebar, SidebarTrigger, SidebarInset, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroup, SidebarGroupLabel, SidebarFooter } from '@/components/ui/sidebar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAdmin } from '@/hooks/use-admin';
import Link from 'next/link';
import { LayoutDashboard, Users, Car, Utensils, Package, Truck, DollarSign, Settings, Shield, Power } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { signOut } from 'firebase/auth';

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
        ],
      },
      {
        group: 'Settings',
        items: [
          { href: '/admin/settings/payments', label: 'Payments', icon: DollarSign },
          { href: '/admin/settings/seo', label: 'SEO', icon: Shield },
          { href: '/admin/settings/system', label: 'System', icon: Settings },
        ],
      },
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

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const { isAdmin, isLoading } = useAdmin();
    const router = useRouter();
    const pathname = usePathname();

    React.useEffect(() => {
        if (!isLoading && !isAdmin && pathname !== '/admin/login') {
          router.replace('/admin/login');
        }
    }, [isAdmin, isLoading, router, pathname]);

    if (pathname === '/admin/login') {
        return <>{children}</>;
    }

    if (isLoading) {
        return <div>Loading...</div>; // Or a proper loading spinner
    }

    if (!isAdmin) {
        return null; // Don't render anything while redirecting
    }

  return (
    <SidebarProvider>
      <AdminSidebar />
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  );
}
