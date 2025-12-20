
'use client';

import { ArrowLeft, Search, MoreVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";

interface MenuHeaderProps {
    restaurantName: string;
}

export function MenuHeader({ restaurantName }: MenuHeaderProps) {
    const router = useRouter();

    return (
        <div className="absolute top-0 left-0 right-0 p-4 pt-12 flex items-center justify-between z-10">
          <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur-md border border-white/10 text-white hover:bg-black/50 transition-colors" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div className="flex gap-3">
            <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur-md border border-white/10 text-white hover:bg-black/50 transition-colors">
              <Search />
            </Button>
            <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur-md border border-white/10 text-white hover:bg-black/50 transition-colors">
              <MoreVertical />
            </Button>
          </div>
        </div>
    );
}
