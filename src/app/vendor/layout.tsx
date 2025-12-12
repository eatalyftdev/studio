'use client';

import React from 'react';

export default function VendorLayout({ children }: { children: React.ReactNode }) {
    // A simple layout for now, can be expanded with a vendor-specific sidebar
    return (
        <div>
            {children}
        </div>
    );
}
