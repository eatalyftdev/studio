
'use client';

/**
 * @fileOverview Redefined Agency Fleet Registry.
 * High-fidelity terminal for individual asset management and visual manifest synchronization.
 * Synchronized with the EataSync S3 media protocol and the new /fleet root path.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection, useFirebase } from '@/firebase';
import { doc, collection, query, where, updateDoc, serverTimestamp, deleteDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
    Bus, 
    Search, 
    Bell, 
    SlidersHorizontal, 
    ArrowLeft, 
    Plus, 
    ChevronRight,
    Car,
    Truck,
    Settings,
    LayoutDashboard,
    BarChart3,
    Activity,
    MoreHorizontal,
    ShieldCheck,
    QrCode,
    Edit,
    Trash2,
    Camera,
    Loader2,
    CheckCircle2,
    X,
    Hash,
    Users,
    Sparkles
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { Label } from '@/components/ui/label';

type FleetAsset = {
    id: string;
    firstName: string; // Model name
    lastName: string;
    photoUrl?: string;
    vehicleDetails: {
        model: string;
        licensePlate: string;
        type: string;
        seater: number;
        year?: string;
    };
    status: string;
    isOnline: boolean;
};

const EditAssetForm = ({ asset, onComplete, agencyId }: { asset: FleetAsset, onComplete: () => void, agencyId: string }) => {
    const { firestore } = useFirebase();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const [isSaving, setIsSaving] = useState(false);
    const [syncedUrl, setSyncedUrl] = useState(asset.photoUrl);

    const handlePhotoSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const result = await uploadFile(file, 'agencies');
        if (result) {
            setSyncedUrl(result.publicUrl);
            toast({ title: "Visual Node Synced" });
        }
    };

    const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!firestore) return;
        setIsSaving(true);

        const formData = new FormData(e.currentTarget);
        const updates = {
            firstName: formData.get('model') as string,
            photoUrl: syncedUrl || asset.photoUrl || '',
            vehicleDetails: {
                ...asset.vehicleDetails,
                model: formData.get('model') as string,
                licensePlate: formData.get('plate') as string,
                seater: Number(formData.get('seater')),
            },
            updatedAt: serverTimestamp()
        };

        try {
            await updateDoc(doc(firestore, 'fleet', agencyId, 'assets', asset.id), updates);
            toast({ title: "Asset Synchronized", description: "Vehicle manifest has been updated in the cloud registry." });
            onComplete();
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSave} className="space-y-8 pt-4">
            <div className="flex flex-col items-center py-6 bg-secondary/30 rounded-[2.5rem] border border-border/50 shadow-inner relative group">
                <div className="size-32 rounded-2xl overflow-hidden relative border-2 border-primary/20 shadow-xl bg-background flex items-center justify-center">
                    {syncedUrl ? (
                        <Image src={syncedUrl} alt="Bus" fill className="object-cover" unoptimized={syncedUrl.startsWith('blob:')} />
                    ) : (
                        <Bus size={32} className="text-muted-foreground opacity-20" />
                    )}
                    {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
                </div>
                <input type="file" id="edit-bus-photo" className="sr-only" onChange={handlePhotoSync} accept="image/*" disabled={isUploading} />
                <Label htmlFor="edit-bus-photo" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                    <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC PHOTO'}
                </Label>
            </div>

            <div className="space-y-4">
                <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Model</Label>
                    <Input name="model" defaultValue={asset.vehicleDetails.model} required className="h-14 rounded-2xl bg-secondary/50 border-none font-bold shadow-inner" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Plate ID</Label>
                        <Input name="plate" defaultValue={asset.vehicleDetails.licensePlate} required className="h-14 rounded-2xl bg-secondary/50 border-none font-black uppercase tracking-widest shadow-inner" />
                    </div>
                    <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Capacity</Label>
                        <select 
                            name="seater" 
                            defaultValue={asset.vehicleDetails.seater}
                            className="w-full h-14 rounded-2xl bg-secondary/50 border-none font-black text-sm uppercase tracking-widest focus:ring-1 focus:ring-primary shadow-inner px-5 outline-none appearance-none"
                        >
                            <option value="75">75 Seats</option>
                            <option value="65">65 Seats</option>
                            <option value="50">50 Seats</option>
                            <option value="30">30 Seats</option>
                            <option value="18">18 Seats</option>
                        </select>
                    </div>
                </div>
            </div>

            <Button type="submit" disabled={isSaving || isUploading} className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[11px] shadow-xl transition-all">
                {isSaving ? 'Synchronizing Node...' : 'Commit Manifest Updates'}
            </Button>
        </form>
    );
};

export default function AgencyFleetPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');
    const [editingAsset, setEditingAsset] = useState<FleetAsset | null>(null);

    const fleetQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'fleet', user.uid, 'assets'));
    }, [user, firestore]);

    const { data: assets, isLoading: areAssetsLoading } = useCollection<FleetAsset>(fleetQuery);

    const filteredAssets = useMemo(() => {
        if (!assets) return [];
        const valid = assets.filter(a => a.id !== '_init');
        if (!searchQuery.trim()) return valid;
        const q = searchQuery.toLowerCase();
        return valid.filter(a => 
            a.vehicleDetails.model.toLowerCase().includes(q) || 
            a.vehicleDetails.licensePlate.toLowerCase().includes(q)
        );
    }, [assets, searchQuery]);

    const handleDelete = async (assetId: string) => {
        if (!user || !firestore || !confirm('Execute nuclear wipe for this asset? This action is terminal.')) return;
        try {
            await deleteDoc(doc(firestore, 'fleet', user.uid, 'assets', assetId));
            toast({ title: "Node Erased", description: "Vehicle has been purged from the fleet registry." });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Wipe Failed", description: error.message });
        }
    };

    if (isUserLoading || areAssetsLoading) return <LoadingSpinner />;
    if (!user) return null;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground selection:bg-primary selection:text-white">
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12" onClick={() => router.push('/agency/dashboard')}>
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 cursor-pointer">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase cursor-pointer">Agency Pro</span>
                </div>

                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutDashboard, label: 'Overview', href: '/agency/dashboard' },
                        { icon: QrCode, label: 'Ticket Scanner', href: '/agency/scan' },
                        { icon: Activity, label: 'Manage Missions', href: '/agency/trips' },
                        { icon: Bus, label: 'Fleet Management', active: pathname === '/agency/fleet', href: '/agency/fleet' },
                        { icon: Settings, label: 'Configurations', href: '/agency/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Fleet Registry</span>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Vehicle Management</h1>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary">
                            <SlidersHorizontal size={20} />
                        </Button>
                        <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                            <Bell size={20} />
                            <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>
                        </Button>
                    </div>
                </header>

                <div className="p-6 space-y-8 max-w-6xl mx-auto w-full">
                    <section className="space-y-6">
                        <div className="relative group">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={20} />
                            <Input 
                                className="h-14 pl-12 pr-6 rounded-2xl bg-secondary/50 border-none shadow-inner font-black uppercase tracking-[0.3em] text-[10px] focus-visible:ring-primary/20" 
                                placeholder="Search asset model or plate number..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </section>

                    <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                        {filteredAssets.length > 0 ? (
                            filteredAssets.map(asset => (
                                <div key={asset.id} className="group relative flex flex-col gap-6 p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 shadow-sm hover:shadow-2xl overflow-hidden active:scale-[0.99]">
                                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                    
                                    <div className="flex justify-between items-start relative z-10">
                                        <div className="flex items-center gap-4">
                                            <div className="size-16 rounded-[1.5rem] bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/50 relative overflow-hidden">
                                                <Avatar className="size-full rounded-none">
                                                    <AvatarImage src={asset.photoUrl} className="object-cover" />
                                                    <AvatarFallback className="bg-transparent"><Bus size={32} /></AvatarFallback>
                                                </Avatar>
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2 mb-1.5">
                                                    <div className={cn("size-1.5 rounded-full", asset.isOnline ? "bg-green-500 animate-pulse" : "bg-slate-500")}></div>
                                                    <span className={cn("text-[8px] font-black uppercase tracking-widest", asset.isOnline ? "text-green-500" : "text-muted-foreground opacity-40")}>{asset.isOnline ? 'Grid Active' : 'Offline'}</span>
                                                </div>
                                                <h3 className="text-foreground text-xl font-black uppercase tracking-tighter leading-tight group-hover:text-primary transition-colors truncate max-w-[150px]">{asset.vehicleDetails.model}</h3>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <Badge variant="outline" className="h-6 px-3 rounded-lg border-primary/20 text-primary bg-primary/5 font-black uppercase text-[9px] tracking-widest">{asset.vehicleDetails.seater} SEATS</Badge>
                                            <p className="text-[10px] font-mono font-black text-muted-foreground uppercase tracking-widest mt-2 opacity-40">{asset.vehicleDetails.licensePlate}</p>
                                        </div>
                                    </div>

                                    <div className="pt-6 border-t border-border/10 flex items-center justify-between relative z-10">
                                        <div className="flex items-center gap-2 text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                                            <ShieldCheck size={12} className="text-primary" /> Verified Node
                                        </div>
                                        <div className="flex gap-2">
                                            <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-secondary/50 hover:bg-primary hover:text-white transition-all" onClick={() => setEditingAsset(asset)}>
                                                <Edit size={18} />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-secondary/50 text-destructive hover:bg-destructive hover:text-white transition-all" onClick={() => handleDelete(asset.id)}>
                                                <Trash2 size={18} />
                                            </Button>
                                        </div>
                                    </div>
                                    
                                    <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-1000"></div>
                                </div>
                            ))
                        ) : (
                            <div className="col-span-full py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                                <Bus size={64} className="text-muted-foreground" />
                                <div className="space-y-2">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Inventory Empty</h3>
                                    <p className="text-[10px] font-bold uppercase tracking-widest">Awaiting organizational node configuration</p>
                                </div>
                                <Button variant="outline" className="rounded-xl px-8 h-12 font-black uppercase tracking-widest text-[10px]" asChild>
                                    <Link href="/agency/fleet/new">Deploy First Asset</Link>
                                </Button>
                            </div>
                        )}
                    </section>
                </div>
            </main>

            <Dialog open={!!editingAsset} onOpenChange={(open) => !open && setEditingAsset(null)}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <Sparkles className="text-primary size-6 animate-pulse" /> Asset Intelligence
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold uppercase tracking-widest mt-1">Refine vehicle manifest nodes</DialogDescription>
                    </DialogHeader>
                    <div className="p-8">
                        {editingAsset && (
                            <EditAssetForm asset={editingAsset} agencyId={user.uid} onComplete={() => setEditingAsset(null)} />
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            <Link href="/agency/fleet/new" className="fixed right-6 bottom-32 lg:bottom-10 lg:right-10 flex h-16 w-auto px-8 items-center justify-center gap-3 rounded-[2rem] bg-primary text-white shadow-2xl shadow-primary/40 hover:bg-red-600 active:scale-[0.98] transition-all z-50 border border-white/10 group overflow-hidden">
                <Plus className="group-hover:rotate-90 transition-transform duration-500" />
                <span className="font-black text-[11px] uppercase tracking-[0.3em]">Deploy New Asset</span>
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
            </Link>

            <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20">
                <Link href="/agency/dashboard" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/dashboard' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <LayoutDashboard size={20} className={cn(pathname === '/agency/dashboard' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Hub</span>
                </Link>
                <Link href="/agency/trips" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/trips' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Activity size={20} className={cn(pathname === '/agency/trips' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Missions</span>
                </Link>

                <Link href="/agency/scan" className="relative -top-10 group transition-all">
                    <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                    <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background">
                        <QrCode size={28} />
                    </div>
                </Link>

                <Link href="/agency/fleet" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/fleet' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Bus size={20} className={cn(pathname === '/agency/fleet' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Fleet</span>
                </Link>
                <Link href="/agency/profile" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/profile' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Settings size={20} className={cn(pathname === '/agency/profile' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Config</span>
                </Link>
            </nav>
        </div>
    );
}
