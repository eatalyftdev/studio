'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
    ArrowLeft, 
    ArrowRight, 
    Bus, 
    ShieldCheck, 
    Calendar, 
    Hash, 
    Info,
    UploadCloud,
    Image as ImageIcon,
    Loader2,
    CheckCircle2,
    Clock
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useS3Upload } from '@/hooks/use-s3-upload';
import { useUser, useFirestore } from '@/firebase';
import { doc, collection, serverTimestamp, increment, writeBatch } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';

export default function DeployAssetPage() {
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    
    const [isSaving, setIsSaving] = useState(false);
    const [assetImageUrl, setAssetImageUrl] = useState<string | null>(null);

    const handleAssetMediaSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const result = await uploadFile(file, 'agencies'); 
        if (result) {
            setAssetImageUrl(result.publicUrl);
            toast({ title: "Asset Node Synchronized", description: "Vehicle media successfully deployed to the hub." });
        }
    };

    const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!user || !firestore) return;
        if (!assetImageUrl) {
            toast({ variant: 'destructive', title: 'Media Node Required', description: 'Sync a vehicle photo before deployment.' });
            return;
        }

        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        const capacityType = formData.get('type') as string;
        const model = formData.get('model') as string;
        const plate = formData.get('plate') as string;
        const year = formData.get('year') as string;
        
        try {
            const batch = writeBatch(firestore);
            
            // 1. Individual Asset Node - Initialized as PENDING VERIFICATION
            const fleetCol = collection(firestore, 'fleet', user.uid, 'assets');
            const assetData = {
                firstName: model,
                photoUrl: assetImageUrl,
                vehicleDetails: {
                    model: model,
                    licensePlate: plate,
                    type: capacityType,
                    seater: Number(capacityType),
                    year: year,
                },
                status: 'pending_verification',
                isOnline: false,
                agencyId: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            };

            const assetRef = doc(fleetCol);
            batch.set(assetRef, { id: assetRef.id, ...assetData });

            // 2. Atomic Sync: Set/Merge Count in Fleet Hub Node
            // Using batch.set with merge: true ensures the document is created if it doesn't exist
            const fleetHubRef = doc(firestore, 'fleet', user.uid);
            const busKey = `bus${capacityType}`;
            batch.set(fleetHubRef, {
                [busKey]: increment(1),
                updatedAt: serverTimestamp()
            }, { merge: true });

            await batch.commit();

            toast({ title: "Asset Node Deployed", description: "Vehicle synchronized. Awaiting administrative audit." });
            router.push('/agency/fleet');
        } catch (error: any) {
            console.error("Fleet sync failure:", error);
            toast({ variant: 'destructive', title: 'Sync Failure', description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="min-h-screen bg-background text-foreground font-display selection:bg-primary selection:text-white flex flex-col animate-in fade-in duration-700">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Fleet Registry</span>
                    <h1 className="text-lg font-black uppercase tracking-tighter leading-none">Initialize New Asset</h1>
                </div>
                <div className="size-11"></div>
            </header>

            <main className="flex-1 max-w-2xl mx-auto w-full px-6 py-10 space-y-12">
                <section className="space-y-4">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-500 border border-orange-500/20">
                            <Clock size={20} />
                        </div>
                        <h2 className="text-3xl font-black uppercase tracking-tight leading-none">Awaiting Audit</h2>
                    </div>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-relaxed opacity-60">
                        Provide the high-fidelity parameters required to synchronize this asset. New nodes will be processed by the administrative cluster before mission activation.
                    </p>
                </section>

                <form onSubmit={handleSave} id="fleet-deployment-form" className="space-y-10">
                    <div className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">
                            <ImageIcon size={14} /> Asset Visual Node
                        </h3>
                        <div className="relative group border-2 border-dashed border-border/50 rounded-[2.5rem] p-12 bg-secondary/20 hover:bg-primary/5 hover:border-primary/30 transition-all duration-700 cursor-pointer text-center overflow-hidden">
                            <input type="file" className="sr-only" id="asset-media" onChange={handleAssetMediaSync} accept="image/*" disabled={isUploading} />
                            <Label htmlFor="asset-media" className="cursor-pointer absolute inset-0 z-20"></Label>
                            
                            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            
                            {assetImageUrl ? (
                                <div className="relative z-10 w-full h-full">
                                    <div className="relative max-h-48 mx-auto w-fit">
                                        <img src={assetImageUrl} alt="Asset Preview" className="max-h-48 rounded-2xl shadow-2xl object-cover" />
                                        <div className="absolute -top-3 -right-3 size-8 rounded-full bg-primary text-white flex items-center justify-center border-4 border-background shadow-lg">
                                            <CheckCircle2 size={16} strokeWidth={3} />
                                        </div>
                                    </div>
                                    <div className="mt-6 flex items-center justify-center gap-2 text-green-500">
                                        <span className="text-[10px] font-black uppercase tracking-widest">Node Synchronized</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="relative z-10 flex flex-col items-center">
                                    <div className="size-20 rounded-[2rem] bg-primary/10 flex items-center justify-center text-primary mb-6 shadow-sm group-hover:scale-110 group-hover:rotate-3 transition-all duration-700">
                                        {isUploading ? <Loader2 className="animate-spin size-10" /> : <UploadCloud size={40} strokeWidth={1.5} />}
                                    </div>
                                    <span className="font-black text-sm uppercase tracking-widest text-foreground">Sync Asset Media</span>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter mt-3 opacity-60 leading-relaxed">
                                        Max 5MB • 16:9 Landscape Recommended
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Classification</Label>
                            <select 
                                name="type" 
                                required 
                                className="w-full h-14 rounded-2xl bg-secondary/50 border-none font-black text-sm uppercase tracking-widest focus:ring-1 focus:ring-primary shadow-inner px-5 outline-none appearance-none"
                            >
                                <option value="75">75-Seater S-Class Coach</option>
                                <option value="65">65-Seater VIP Luxury</option>
                                <option value="50">50-Seater Business Liner</option>
                                <option value="30">30-Seater Urban Shuttle</option>
                                <option value="18">18-Seater Executive Van</option>
                            </select>
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Model</Label>
                            <div className="relative group">
                                <Bus className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <Input name="model" required className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-bold text-base shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20" placeholder="e.g. Marcopolo Paradiso" />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Digital Plate ID</Label>
                            <div className="relative group">
                                <Hash className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <Input name="plate" required className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-black text-base uppercase tracking-[0.2em] shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20" placeholder="LT-000-XX" />
                            </div>
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Manufacturing Vector</Label>
                            <div className="relative group">
                                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <Input name="year" required type="number" min="2000" max="2025" className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-black text-base shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20" placeholder="2024" />
                            </div>
                        </div>
                    </div>

                    <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex items-start gap-4">
                        <Info className="size-5 text-primary shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-foreground">Operational Protocol</p>
                            <p className="text-[9px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                                Assets will appear in your registry as "Pending" until verified by the administration. This ensures ecosystem-wide quality assurance.
                            </p>
                        </div>
                    </div>

                    <div className="h-24" />
                </form>
            </main>

            <footer className="fixed bottom-0 left-0 right-0 p-6 bg-background/90 backdrop-blur-xl border-t border-border/50 z-50 shadow-2xl">
                <div className="max-w-2xl mx-auto w-full">
                    <Button 
                        form="fleet-deployment-form"
                        type="submit"
                        disabled={isSaving || isUploading}
                        className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-2xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group relative overflow-hidden"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <div className="flex flex-col items-start leading-none relative z-10">
                            <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isSaving ? 'Processing...' : 'Ready for Audit'}</span>
                            <span className="text-sm font-black uppercase tracking-[0.2em]">{isSaving ? 'Synchronizing Node...' : 'Commit Asset Deployment'}</span>
                        </div>
                        <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                            <ArrowRight size={20} />
                        </div>
                    </Button>
                </div>
            </footer>
        </div>
    );
}
