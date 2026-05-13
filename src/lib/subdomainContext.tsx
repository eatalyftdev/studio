'use client';

import React, { createContext, useContext, useMemo, useEffect } from 'react';
import { ROLE_REGISTRY, RoleConfig, getRoleBySubdomain } from '@/config/roles';

export interface RoleTheme extends RoleConfig {}

const DEFAULT_ROLE = ROLE_REGISTRY['user'];

export function detectCurrentRole(): RoleTheme {
  if (typeof window === 'undefined') return DEFAULT_ROLE;
  
  const hostname = window.location.hostname;
  const apexDomain = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';
  
  // Remove apex domain and any trailing dots
  const hostWithoutApex = hostname.replace(new RegExp(`\\.?${apexDomain}$`), '');
  const parts = hostWithoutApex.split('.');
  
  // parts[0] would be the subdomain if it exists
  const subdomain = parts.length > 0 && parts[0] !== 'www' && parts[0] !== '' ? parts[0] : null;
  
  return getRoleBySubdomain(subdomain) || DEFAULT_ROLE;
}

export const SubdomainContext = createContext<RoleTheme>(DEFAULT_ROLE);

export const useRole = () => useContext(SubdomainContext);

export function SubdomainProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = React.useState<RoleTheme>(DEFAULT_ROLE);

  useEffect(() => {
    const current = detectCurrentRole();
    setRole(current);
  }, []);

  useEffect(() => {
    // Apply theme CSS variables globally
    document.documentElement.style.setProperty('--color-bg', role.theme_color);
    document.documentElement.style.setProperty('--color-accent', role.theme_accent);
    document.title = `${role.logo_icon} EataLyft ${role.label}`;
    
    // Update favicon dynamically if possible
    const link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
    if (link) {
      // In a real app, you might use a different icon URL or a data URI for the emoji
      // For now, we'll just log it or use a placeholder logic
      // link.href = `/favicons/${role.key}.ico`;
    }
  }, [role]);


  return (
    <SubdomainContext.Provider value={role}>
      {children}
    </SubdomainContext.Provider>
  );
}
