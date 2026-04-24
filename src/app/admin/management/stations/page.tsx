'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase, useUser, useAuth } from '@/firebase';
import {
  collection, addDoc, updateDoc, deleteDoc, doc, query, orderBy, serverTimestamp, where
} from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  MapPin, Plus, MoreHorizontal, CheckCircle2, XCircle,
  Building2, Bus, Search, Activity, Trash2, Pencil, Train,
  Users, UserCheck, UserX, QrCode, Phone, Mail, ShieldCheck, Zap
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const CAMEROON_CITIES = [
  'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua',
  'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe',
  'Dschang', 'Foumban', 'Kousseri', 'Edéa', 'Kumbo', 'Nkongsamba', 'Tiko', 'Mbalmayo'
];

const STATION_TYPES = ['bus_park', 'terminal', 'depot', 'agency_office'] as const;
type StationType = typeof STATION_TYPES[number];

const STATION_TYPE_LABELS: Record<StationType, string> = {
  bus_park: 'Bus Park',
  terminal: 'Terminal',
  depot: 'Depot',
  agency_office: 'Agency Office',
};

type Station = {
  id: string;
  name: string;
  city: string;
  address: string;
  type: StationType;
  status: 'active' | 'inactive';
  amenities?: string[];
  agencyId?: string;
  phone?: string;
  createdAt?: any;
  updatedAt?: any;
};

type SubAgent = {
  id: string;
  name?: string;
  displayName?: string;
  email?: string;
  phoneNumber?: string;
  stationName?: string;
  managedAgencyId?: string;
  role: string;
  status?: 'active' | 'suspended' | 'inactive';
  createdAt?: any;
};

type StationFormData = Omit<Station, 'id' | 'createdAt' | 'updatedAt'> & { amenitiesInput?: string };

const AMENITY_OPTIONS = ['Waiting Lounge', 'Restrooms', 'Parking', 'WiFi', 'ATM', 'Cafeteria', 'Luggage Storage', 'Ticket Counter'];

const defaultForm: StationFormData = {
  name: '', city: '', address: '', type: 'bus_park', status: 'active', amenities: [], phone: '', amenitiesInput: '',
};

function StationForm({ initial, onSubmit, isSubmitting }: {
  initial?: Partial<StationFormData>;
  onSubmit: (data: StationFormData) => Promise<void>;
  isSubmitting: boolean;
}) {
  const [form, setForm] = useState<StationFormData>({ ...defaultForm, ...initial });
  const handleChange = (key: keyof StationFormData, value: any) => setForm(prev => ({ ...prev, [key]: value }));
  const toggleAmenity = (a: string) => {
    const current = form.amenities || [];
    handleChange('amenities', current.includes(a) ? current.filter(x => x !== a) : [...current, a]);
  };

  return (
    <form onSubmit={async e => { e.preventDefault(); await onSubmit(form); }} className="space-y-5 pt-2 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Station Name</Label>
          <Input required value={form.name} onChange={e => handleChange('name', e.target.value)} placeholder="e.g. Bamenda Motor Park" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
        </div>
        <div className="space-y-2">
          <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">City</Label>
          <Select value={form.city} onValueChange={v => handleChange('city', v)}>
            <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold"><SelectValue placeholder="Select city" /></SelectTrigger>
            <SelectContent>{CAMEROON_CITIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Full Address</Label>
        <Input required value={form.address} onChange={e => handleChange('address', e.target.value)} placeholder="e.g. Commercial Avenue, Bamenda" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Station Type</Label>
          <Select value={form.type} onValueChange={v => handleChange('type', v as StationType)}>
            <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold"><SelectValue /></SelectTrigger>
            <SelectContent>{STATION_TYPES.map(t => <SelectItem key={t} value={t}>{STATION_TYPE_LABELS[t]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Status</Label>
          <Select value={form.status} onValueChange={v => handleChange('status', v as 'active' | 'inactive')}>
            <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Contact Phone (optional)</Label>
        <Input value={form.phone || ''} onChange={e => handleChange('phone', e.target.value)} placeholder="+237 6XX XXX XXX" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" />
      </div>
      <div className="space-y-3 p-5 rounded-2xl bg-secondary/30 border border-border/50">
        <Label className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2"><Activity size={12} /> Amenities</Label>
        <div className="flex flex-wrap gap-2">
          {AMENITY_OPTIONS.map(a => (
            <button key={a} type="button" onClick={() => toggleAmenity(a)} className={cn('px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all', (form.amenities || []).includes(a) ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20' : 'bg-background border-border/50 text-muted-foreground hover:border-primary/30')}>{a}</button>
          ))}
        </div>
      </div>
      <Button type="submit" disabled={isSubmitting || !form.name || !form.city || !form.address} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
        {isSubmitting ? 'Saving...' : 'Save Station'}
      </Button>
    </form>
  );
}

export default function StationsManagementPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const auth = useAuth();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'stations' | 'sub_agents'>('stations');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editStation, setEditStation] = useState<Station | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [agentSearch, setAgentSearch] = useState('');
  const [agentAgencyFilter, setAgentAgencyFilter] = useState('all');
  const [suspendingId, setSuspendingId] = useState<string | null>(null);

  const stationsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'stations'), orderBy('createdAt', 'desc'));
  }, [firestore]);

  const subAgentsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), where('role', '==', 'sub_agent'));
  }, [firestore]);

  const { data: rawStations, isLoading: isStationsLoading } = useCollection<Station>(stationsRef);
  const { data: rawAgents, isLoading: isAgentsLoading } = useCollection<SubAgent>(subAgentsRef);

  const stations = useMemo(() => (rawStations || []).filter(s => s.id !== '_init'), [rawStations]);
  const subAgents = useMemo(() => (rawAgents || []).filter(a => a.id !== '_init'), [rawAgents]);

  const filtered = useMemo(() => stations.filter(s => {
    const matchSearch = !search || s.name?.toLowerCase().includes(search.toLowerCase()) || s.city?.toLowerCase().includes(search.toLowerCase()) || s.address?.toLowerCase().includes(search.toLowerCase());
    const matchCity = cityFilter === 'all' || s.city === cityFilter;
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchSearch && matchCity && matchStatus;
  }), [stations, search, cityFilter, statusFilter]);

  const uniqueAgencies = useMemo(() => [...new Set(subAgents.map(a => a.managedAgencyId).filter(Boolean))], [subAgents]);

  const filteredAgents = useMemo(() => subAgents.filter(a => {
    const name = a.name || a.displayName || '';
    const matchSearch = !agentSearch || name.toLowerCase().includes(agentSearch.toLowerCase()) || a.email?.toLowerCase().includes(agentSearch.toLowerCase()) || a.stationName?.toLowerCase().includes(agentSearch.toLowerCase());
    const matchAgency = agentAgencyFilter === 'all' || a.managedAgencyId === agentAgencyFilter;
    return matchSearch && matchAgency;
  }), [subAgents, agentSearch, agentAgencyFilter]);

  const handleCreate = async (data: StationFormData) => {
    if (!firestore) return;
    setIsSubmitting(true);
    try {
      const { amenitiesInput, ...saveData } = data;
      await addDoc(collection(firestore, 'stations'), { ...saveData, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      toast({ title: 'Station Created', description: `${data.name} has been added to the network.` });
      setIsCreateOpen(false);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally { setIsSubmitting(false); }
  };

  const handleUpdate = async (data: StationFormData) => {
    if (!firestore || !editStation) return;
    setIsSubmitting(true);
    try {
      const { amenitiesInput, ...saveData } = data;
      await updateDoc(doc(firestore, 'stations', editStation.id), { ...saveData, updatedAt: serverTimestamp() });
      toast({ title: 'Station Updated' });
      setEditStation(null);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally { setIsSubmitting(false); }
  };

  const handleStatusToggle = async (station: Station) => {
    if (!firestore) return;
    const newStatus = station.status === 'active' ? 'inactive' : 'active';
    try {
      await updateDoc(doc(firestore, 'stations', station.id), { status: newStatus, updatedAt: serverTimestamp() });
      toast({ title: 'Status Updated', description: `${station.name} is now ${newStatus}.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handleDelete = async (station: Station) => {
    if (!firestore) return;
    try {
      await deleteDoc(doc(firestore, 'stations', station.id));
      toast({ title: 'Station Removed' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handleAgentSuspend = async (agent: SubAgent, suspend: boolean) => {
    if (!firestore) return;
    setSuspendingId(agent.id);
    try {
      await updateDoc(doc(firestore, 'users', agent.id), {
        status: suspend ? 'suspended' : 'active',
        updatedAt: serverTimestamp()
      });
      toast({ title: suspend ? 'Sub-Agent Suspended' : 'Sub-Agent Activated', description: `${agent.name || agent.displayName || agent.email} has been ${suspend ? 'suspended' : 'reactivated'}.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally { setSuspendingId(null); }
  };

  const handleAgentDelete = async (agent: SubAgent) => {
    if (!firestore) return;
    try {
      await deleteDoc(doc(firestore, 'users', agent.id));
      toast({ title: 'Sub-Agent Removed' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const activeCount = stations.filter(s => s.status === 'active').length;
  const activeAgents = subAgents.filter(a => a.status !== 'suspended').length;
  const cities = [...new Set(stations.map(s => s.city).filter(Boolean))];

  return (
    <div className="w-full space-y-8 animate-in fade-in duration-700">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
            <Train size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter">Station Network</h2>
            <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Bus Parks, Terminals & Sub-Agent Registry</p>
          </div>
        </div>
        {activeTab === 'stations' && (
          <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3 transition-all active:scale-[0.98]">
            <Plus size={18} /> Add Station
          </Button>
        )}
        {activeTab === 'sub_agents' && (
          <Link href="/admin/management/sub-agents">
            <Button className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3 transition-all active:scale-[0.98]">
              <Users size={18} /> Manage All Sub-Agents
            </Button>
          </Link>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Stations', value: stations.length, color: 'text-foreground', bg: 'bg-secondary/50' },
          { label: 'Active Stations', value: activeCount, color: 'text-green-600', bg: 'bg-green-500/10' },
          { label: 'Sub-Agents', value: subAgents.length, color: 'text-primary', bg: 'bg-primary/10' },
          { label: 'Active Agents', value: activeAgents, color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
        ].map(stat => (
          <div key={stat.label} className={cn('rounded-2xl p-5 border border-border/50', stat.bg)}>
            <p className={cn('text-3xl font-black tracking-tighter leading-none', stat.color)}>{stat.value}</p>
            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-2">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Tab Switch */}
      <div className="flex gap-1 p-1 bg-secondary/50 rounded-2xl w-fit">
        {([
          { key: 'stations', label: 'Stations', icon: Bus },
          { key: 'sub_agents', label: 'Sub-Agents', icon: Users },
        ] as const).map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'flex items-center gap-2 h-10 px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
              activeTab === tab.key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <tab.icon size={14} /> {tab.label}
          </button>
        ))}
      </div>

      {/* ─── STATIONS TAB ─── */}
      {activeTab === 'stations' && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search by name, city, or address..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 h-11 rounded-xl bg-card border-border/50 text-sm font-medium" />
            </div>
            <Select value={cityFilter} onValueChange={setCityFilter}>
              <SelectTrigger className="h-11 w-auto min-w-[160px] rounded-xl bg-card border-border/50 font-bold text-xs"><SelectValue placeholder="All Cities" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Cities</SelectItem>
                {cities.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              {(['all', 'active', 'inactive'] as const).map(s => (
                <Button key={s} variant={statusFilter === s ? 'default' : 'outline'} size="sm" onClick={() => setStatusFilter(s)} className={cn('h-11 rounded-xl text-[10px] font-black uppercase tracking-widest px-4', statusFilter === s ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'border-border/50')}>{s}</Button>
              ))}
            </div>
          </div>

          <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
              <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3">
                <Bus size={20} className="text-primary" /> Station Network ({filtered.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {isStationsLoading ? (
                <div className="p-20 flex justify-center"><LoadingSpinner /></div>
              ) : filtered.length === 0 ? (
                <div className="py-24 flex flex-col items-center gap-4 opacity-30"><MapPin size={48} /><p className="text-xs font-black uppercase tracking-widest">No stations found</p></div>
              ) : (
                <div className="divide-y divide-border/30">
                  {filtered.map(station => (
                    <div key={station.id} className="flex items-center gap-4 p-6 hover:bg-secondary/20 transition-all group">
                      <div className={cn('size-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm border', station.status === 'active' ? 'bg-green-500/10 text-green-600 border-green-500/20' : 'bg-secondary text-muted-foreground border-border/50')}>
                        {station.type === 'terminal' ? <Train size={22} /> : station.type === 'agency_office' ? <Building2 size={22} /> : <Bus size={22} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="font-black text-sm text-foreground">{station.name}</span>
                          <Badge variant="outline" className={cn('text-[8px] font-black uppercase tracking-widest h-5 px-2 border', station.status === 'active' ? 'bg-green-500/10 text-green-600 border-green-500/20' : 'bg-red-500/10 text-red-600 border-red-500/20')}>
                            {station.status === 'active' ? <CheckCircle2 size={8} className="mr-1" /> : <XCircle size={8} className="mr-1" />}{station.status}
                          </Badge>
                          <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest h-5 px-2 border-primary/20 text-primary bg-primary/5">{STATION_TYPE_LABELS[station.type] || station.type}</Badge>
                        </div>
                        <div className="flex items-center gap-3 text-[10px] text-muted-foreground font-bold">
                          <span className="flex items-center gap-1"><MapPin size={9} /> {station.city}</span>
                          <span className="opacity-40">·</span>
                          <span className="truncate opacity-60">{station.address}</span>
                          {station.phone && <><span className="opacity-40">·</span><span className="opacity-60">{station.phone}</span></>}
                        </div>
                        {(station.amenities || []).length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {station.amenities!.slice(0, 4).map(a => <span key={a} className="text-[8px] font-black uppercase px-2 py-0.5 rounded-md bg-secondary text-muted-foreground">{a}</span>)}
                            {station.amenities!.length > 4 && <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-md bg-secondary text-muted-foreground">+{station.amenities!.length - 4} more</span>}
                          </div>
                        )}
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-9 w-9 p-0 hover:bg-secondary rounded-xl transition-all opacity-0 group-hover:opacity-100"><MoreHorizontal className="h-5 w-5" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2 shadow-2xl border-border/50">
                          <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground px-3 py-2">Station Actions</DropdownMenuLabel>
                          <DropdownMenuItem onSelect={() => setEditStation(station)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer font-bold"><Pencil size={15} /> Edit Station</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => handleStatusToggle(station)} className={cn('gap-3 py-3 px-3 rounded-xl cursor-pointer font-bold', station.status === 'active' ? 'text-amber-600' : 'text-green-600')}>
                            {station.status === 'active' ? <XCircle size={15} /> : <CheckCircle2 size={15} />}{station.status === 'active' ? 'Mark Inactive' : 'Mark Active'}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="my-1.5 opacity-50" />
                          <DropdownMenuItem onSelect={() => handleDelete(station)} className="text-destructive font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer"><Trash2 size={15} /> Delete Station</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* ─── SUB-AGENTS TAB ─── */}
      {activeTab === 'sub_agents' && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search by name, email, or station..." value={agentSearch} onChange={e => setAgentSearch(e.target.value)} className="pl-9 h-11 rounded-xl bg-card border-border/50 text-sm font-medium" />
            </div>
            {uniqueAgencies.length > 0 && (
              <Select value={agentAgencyFilter} onValueChange={setAgentAgencyFilter}>
                <SelectTrigger className="h-11 w-auto min-w-[180px] rounded-xl bg-card border-border/50 font-bold text-xs"><SelectValue placeholder="All Agencies" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Agencies</SelectItem>
                  {uniqueAgencies.map(id => <SelectItem key={id!} value={id!}>Agency: {id!.substring(0, 10)}…</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>

          <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
              <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Users size={20} className="text-primary" /> Sub-Agent Registry ({filteredAgents.length})
                </div>
                <Link href="/admin/management/sub-agents">
                  <Button size="sm" className="h-8 px-4 rounded-xl text-[9px] font-black uppercase tracking-widest bg-primary text-white gap-2">
                    <ShieldCheck size={12} /> Full Manager
                  </Button>
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {isAgentsLoading ? (
                <div className="p-20 flex justify-center"><LoadingSpinner /></div>
              ) : filteredAgents.length === 0 ? (
                <div className="py-24 flex flex-col items-center gap-4 opacity-30">
                  <Users size={48} />
                  <p className="text-xs font-black uppercase tracking-widest">No sub-agents found</p>
                  <p className="text-[10px] text-muted-foreground">Agency managers create sub-agents from their dashboard</p>
                </div>
              ) : (
                <div className="divide-y divide-border/30">
                  {filteredAgents.map(agent => {
                    const name = agent.name || agent.displayName || 'Unknown Agent';
                    const isSuspended = agent.status === 'suspended';
                    return (
                      <div key={agent.id} className="flex items-center gap-4 p-6 hover:bg-secondary/20 transition-all group">
                        <div className={cn(
                          'size-12 rounded-2xl flex items-center justify-center shrink-0 border font-black text-sm',
                          isSuspended ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-primary/10 text-primary border-primary/20'
                        )}>
                          {name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="font-black text-sm text-foreground">{name}</span>
                            <Badge className={cn('text-[8px] font-black uppercase tracking-widest h-5 px-2 border-none', isSuspended ? 'bg-red-500/15 text-red-600' : 'bg-emerald-500/15 text-emerald-600')}>
                              {isSuspended ? <UserX size={8} className="mr-1" /> : <UserCheck size={8} className="mr-1" />}
                              {isSuspended ? 'Suspended' : 'Active'}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground font-bold">
                            {agent.email && <span className="flex items-center gap-1"><Mail size={9} />{agent.email}</span>}
                            {agent.phoneNumber && <span className="flex items-center gap-1"><Phone size={9} />{agent.phoneNumber}</span>}
                            {agent.stationName && <span className="flex items-center gap-1"><Building2 size={9} className="text-primary" />{agent.stationName}</span>}
                            {agent.managedAgencyId && <span className="opacity-50 truncate max-w-[120px]">Agency: {agent.managedAgencyId.substring(0, 10)}…</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                          <Button size="sm" variant="outline" className={cn('h-8 px-3 rounded-xl text-[9px] font-black uppercase', isSuspended ? 'text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10' : 'text-amber-600 border-amber-500/30 hover:bg-amber-500/10')}
                            onClick={() => handleAgentSuspend(agent, !isSuspended)}
                            disabled={suspendingId === agent.id}
                          >
                            {isSuspended ? <><CheckCircle2 size={10} className="mr-1" />Activate</> : <><UserX size={10} className="mr-1" />Suspend</>}
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-xl"><MoreHorizontal size={16} /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52 rounded-2xl p-2 shadow-2xl border-border/50">
                              <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground px-3 py-2">Agent Actions</DropdownMenuLabel>
                              <DropdownMenuItem className="gap-3 py-3 px-3 rounded-xl cursor-pointer font-bold" onSelect={() => handleAgentSuspend(agent, !isSuspended)}>
                                {isSuspended ? <><CheckCircle2 size={14} /> Reactivate Account</> : <><UserX size={14} /> Suspend Account</>}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator className="my-1.5 opacity-50" />
                              <DropdownMenuItem className="text-destructive font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer" onSelect={() => handleAgentDelete(agent)}>
                                <Trash2 size={14} /> Remove Agent
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Create Station Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3"><Plus className="text-primary size-6" /> Add New Station</DialogTitle>
            <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Register a new bus park, terminal, or departure node in the network.</DialogDescription>
          </DialogHeader>
          <div className="p-8"><StationForm onSubmit={handleCreate} isSubmitting={isSubmitting} /></div>
        </DialogContent>
      </Dialog>

      {/* Edit Station Dialog */}
      <Dialog open={!!editStation} onOpenChange={open => !open && setEditStation(null)}>
        <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3"><Pencil className="text-primary size-5" /> Edit Station</DialogTitle>
            <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Update the details for {editStation?.name}.</DialogDescription>
          </DialogHeader>
          <div className="p-8">{editStation && <StationForm initial={editStation} onSubmit={handleUpdate} isSubmitting={isSubmitting} />}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
