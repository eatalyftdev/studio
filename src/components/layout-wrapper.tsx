"use client";

import { useState, useEffect, type ReactNode } from "react";
import LoadingSpinner from "./loading-spinner";

export default function LayoutWrapper({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
      document.body.style.overflow = 'auto';
    }, 2000); 

    document.body.style.overflow = 'hidden';

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = 'auto';
    }
  }, []);

  if (loading) {
    return <LoadingSpinner />;
  }

  return <>{children}</>;
}
