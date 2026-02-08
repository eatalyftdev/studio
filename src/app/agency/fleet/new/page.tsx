
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
    ArrowLeft, 
    ArrowRight, 
    Bus, 
    FileText, 
    ShieldCheck, 
    Calendar, 
    Hash, 
    Info,
    ChevronDown,
    Plus,
    UploadCloud,
    Image as ImageIcon,
    Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export default function DeployAssetPage() {
    const router = useRouter();
    const { toast } = useToast();
    const [isSaving, setIsSaving] = useState(false);

    const handleFileUploadRequest = () => {
        toast({
            title: "Feature Integration Pending",
            description: "Real-time visual node synchronization will be added shortly.",
        });
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        
        // Simulate network synchronization
        setTimeout(() => {
            toast({
                title: "Asset Node Deployed",
                description: "Vehicle has been synchronized with the fleet cluster.",
            });
            setIsSaving(false);
            router.push('/agency/fleet');
        }, 1500);
    };

    return (
        <div className="min-h-screen bg-background text-foreground font-display selection:bg-primary selection:text-white flex flex-col animate-in fade-in duration-700">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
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
                <section className="space-y-2">
                    <h2 className="text-3xl font-black uppercase tracking-tight leading-none">Vehicle Intelligence</h2>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-relaxed opacity-60">
                        Provide the high-fidelity parameters required to synchronize this asset with the E-Travey network nodes.
                    </p>
                </section>

                <form onSubmit={handleSave} className="space-y-10">
                    <div className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1 flex items-center gap-2">
                            <ImageIcon size={14} /> Asset Visual Node
                        </h3>
                        <div 
                            onClick={handleFileUploadRequest}
                            className="relative group border-2 border-dashed border-border/50 rounded-[2.5rem] p-12 bg-secondary/20 hover:bg-primary/5 hover:border-primary/30 transition-all duration-700 cursor-pointer text-center overflow-hidden"
                        >
                            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            <div className="relative z-10 flex flex-col items-center">
                                <div className="size-20 rounded-[2rem] bg-primary/10 flex items-center justify-center text-primary mb-6 shadow-sm group-hover:scale-110 group-hover:rotate-3 transition-all duration-700">
                                    <UploadCloud size={40} strokeWidth={1.5} />
                                </div>
                                <span className="font-black text-sm uppercase tracking-widest text-foreground">Sync Asset Media</span>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter mt-3 opacity-60 leading-relaxed">
                                    Capture or upload cinematic visuals <br/> for high-fidelity manifest rendering.
                                </p>
                                <div className="mt-6 flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary text-[8px] font-black uppercase tracking-widest border border-border/50 group-hover:border-primary/20">
                                    <Sparkles size={10} className="text-primary animate-pulse" /> EataSync Logic Pending
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Classification</Label>
                            <Select required>
                                <SelectTrigger className="h-14 rounded-2xl bg-secondary/50 border-none font-black text-sm uppercase tracking-widest focus:ring-1 focus:ring-primary shadow-inner">
                                    <SelectValue placeholder="Select Hub Category" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="70">70-Seater S-Class Coach</SelectItem>
                                    <SelectItem value="50">50-Seater Business Liner</SelectItem>
                                    <SelectItem value="30">30-Seater Urban Shuttle</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Asset Model</Label>
                            <div className="relative group">
                                <Bus className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <Input required className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-bold text-base shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20" placeholder="e.g. Marcopolo Paradiso" />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Digital Plate ID</Label>
                            <div className="relative group">
                                <Hash className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <Input required className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-black text-base uppercase tracking-[0.2em] shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20" placeholder="LT-000-XX" />
                            </div>
                        </div>

                        <div className="space-y-3">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Manufacturing Vector</Label>
                            <div className="relative group">
                                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <Input required type="number" min="2000" max="2025" className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-black text-base shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20" placeholder="2024" />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4 pt-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1 flex items-center gap-2">
                            <ShieldCheck size={14} className="text-primary" /> Protocol Documentation
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div onClick={handleFileUploadRequest} className="relative group">
                                <div className="border-2 border-dashed border-border/50 rounded-[2rem] p-8 flex flex-col items-center justify-center bg-secondary/20 hover:bg-primary/5 hover:border-primary/30 transition-all duration-500 cursor-pointer text-center">
                                    <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-4 transition-transform group-hover:scale-110">
                                        <FileText size={28} />
                                    </div>
                                    <span className="font-black text-[10px] uppercase tracking-widest text-foreground">Sync Registration</span>
                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter mt-2 opacity-60">PDF / JPG • MAX 10MB</span>
                                </div>
                            </div>

                            <div onClick={handleFileUploadRequest} className="relative group">
                                <div className="border-2 border-dashed border-border/50 rounded-[2rem] p-8 flex flex-col items-center justify-center bg-secondary/20 hover:bg-primary/5 hover:border-primary/30 transition-all duration-500 cursor-pointer text-center">
                                    <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-4 transition-transform group-hover:scale-110">
                                        <ShieldCheck size={28} />
                                    </div>
                                    <span className="font-black text-[10px] uppercase tracking-widest text-foreground">Sync Insurance</span>
                                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter mt-2 opacity-60">PDF / JPG • MAX 10MB</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 flex items-start gap-4">
                        <Info className="size-5 text-primary shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-foreground">Operational Protocol</p>
                            <p className="text-[9px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                                All newly deployed assets are subject to physical inspection at the primary hub node within 72 hours of registration.
                            </p>
                        </div>
                    </div>

                    <div className="h-24" />
                </form>
            </main>

            <footer className="fixed bottom-0 left-0 right-0 p-6 bg-background/90 backdrop-blur-xl border-t border-border/50 z-50 shadow-2xl">
                <div className="max-w-2xl mx-auto w-full">
                    <Button 
                        onClick={handleSave}
                        disabled={isSaving}
                        className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-2xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group relative overflow-hidden"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <div className="flex flex-col items-start leading-none relative z-10">
                            <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Process Action</span>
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
