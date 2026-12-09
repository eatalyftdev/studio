'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signInWithEmailAndPassword } from 'firebase/auth';

import { authApiError } from '@/lib/auth/auth-errors';
import { agencySignupSchema, type AgencySignupValues } from '@/lib/auth/signup-schemas';
import { firebaseAuth } from '@/lib/firebase/client';
import { completeSignup } from '@/lib/session-client';
import { useTranslation } from '@/lib/i18n';
import { useToast } from '@/hooks/use-toast';
import { RoleAuthShell, AuthInput, AuthButton } from '@/components/auth/RoleAuthShell';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Building, Phone, Mail, Lock, Users, MapPin, Eye, EyeOff, ShieldCheck, Search, Map, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

// Cameroon cities organized by region with transport importance
interface CityData {
  name: string;
  region: string;
  isMajor: boolean; // Major city/transport hub
}

const CITIES_BY_REGION: Record<string, CityData[]> = {
  'Littoral': [
    { name: 'Douala', region: 'Littoral', isMajor: true },
    { name: 'Edéa', region: 'Littoral', isMajor: true },
    { name: 'Nkongsamba', region: 'Littoral', isMajor: true },
    { name: 'Loum', region: 'Littoral', isMajor: false },
    { name: 'Mbanga', region: 'Littoral', isMajor: false },
    { name: 'Manjo', region: 'Littoral', isMajor: false },
    { name: 'Dibombari', region: 'Littoral', isMajor: false },
    { name: 'Piti', region: 'Littoral', isMajor: false },
    { name: 'Yabassi', region: 'Littoral', isMajor: false },
  ],
  'Centre': [
    { name: 'Yaoundé', region: 'Centre', isMajor: true },
    { name: 'Bafia', region: 'Centre', isMajor: false },
    { name: 'Mbalmayo', region: 'Centre', isMajor: true },
    { name: 'Nanga-Eboko', region: 'Centre', isMajor: false },
    { name: 'Obala', region: 'Centre', isMajor: false },
    { name: 'Monatélé', region: 'Centre', isMajor: false },
    { name: 'Ngoro', region: 'Centre', isMajor: false },
    { name: 'Eséka', region: 'Centre', isMajor: true },
    { name: 'Makenene', region: 'Centre', isMajor: false },
  ],
  'Nord-Ouest': [
    { name: 'Bamenda', region: 'Nord-Ouest', isMajor: true },
    { name: 'Kumbo', region: 'Nord-Ouest', isMajor: true },
    { name: 'Nkambe', region: 'Nord-Ouest', isMajor: true },
    { name: 'Wum', region: 'Nord-Ouest', isMajor: true },
    { name: 'Fundong', region: 'Nord-Ouest', isMajor: false },
    { name: 'Batibo', region: 'Nord-Ouest', isMajor: false },
    { name: 'Bali', region: 'Nord-Ouest', isMajor: false },
    { name: 'Mbengwi', region: 'Nord-Ouest', isMajor: false },
    { name: 'Ndop', region: 'Nord-Ouest', isMajor: false },
    { name: 'Oku', region: 'Nord-Ouest', isMajor: false },
  ],
  'Ouest': [
    { name: 'Bafoussam', region: 'Ouest', isMajor: true },
    { name: 'Dschang', region: 'Ouest', isMajor: true },
    { name: 'Mbouda', region: 'Ouest', isMajor: true },
    { name: 'Bafang', region: 'Ouest', isMajor: false },
    { name: 'Bamendjou', region: 'Ouest', isMajor: false },
    { name: 'Bangou', region: 'Ouest', isMajor: false },
    { name: 'Batcham', region: 'Ouest', isMajor: false },
    { name: 'Bandjoun', region: 'Ouest', isMajor: false },
    { name: 'Bana', region: 'Ouest', isMajor: false },
    { name: 'Bazou', region: 'Ouest', isMajor: false },
    { name: 'Bamenkombo', region: 'Ouest', isMajor: false },
    { name: 'Foumban', region: 'Ouest', isMajor: true },
    { name: 'Foumbot', region: 'Ouest', isMajor: false },
    { name: 'Koutaba', region: 'Ouest', isMajor: false },
    { name: 'Malentouen', region: 'Ouest', isMajor: false },
  ],
  'Sud-Ouest': [
    { name: 'Buea', region: 'Sud-Ouest', isMajor: true },
    { name: 'Limbe', region: 'Sud-Ouest', isMajor: true },
    { name: 'Kumba', region: 'Sud-Ouest', isMajor: true },
    { name: 'Tiko', region: 'Sud-Ouest', isMajor: true },
    { name: 'Mamfe', region: 'Sud-Ouest', isMajor: true },
    { name: 'Idenau', region: 'Sud-Ouest', isMajor: false },
    { name: 'Ekondo Titi', region: 'Sud-Ouest', isMajor: false },
    { name: 'Fontem', region: 'Sud-Ouest', isMajor: false },
    { name: 'Muyuka', region: 'Sud-Ouest', isMajor: false },
    { name: 'Tombel', region: 'Sud-Ouest', isMajor: false },
  ],
  'Est': [
    { name: 'Bertoua', region: 'Est', isMajor: true },
    { name: 'Batouri', region: 'Est', isMajor: true },
    { name: 'Bélabo', region: 'Est', isMajor: false },
    { name: 'Diang', region: 'Est', isMajor: false },
    { name: 'Dimako', region: 'Est', isMajor: false },
    { name: 'Lomié', region: 'Est', isMajor: false },
    { name: 'Moloundou', region: 'Est', isMajor: false },
    { name: 'Messamena', region: 'Est', isMajor: false },
    { name: 'Mindourou', region: 'Est', isMajor: false },
  ],
  'Sud': [
    { name: 'Ebolowa', region: 'Sud', isMajor: true },
    { name: 'Sangmélima', region: 'Sud', isMajor: true },
    { name: 'Ambam', region: 'Sud', isMajor: false },
    { name: 'Kribi', region: 'Sud', isMajor: true },
    { name: 'Lolodorf', region: 'Sud', isMajor: false },
    { name: 'Meyomessala', region: 'Sud', isMajor: false },
    { name: 'Mengong', region: 'Sud', isMajor: false },
    { name: 'Akom II', region: 'Sud', isMajor: false },
  ],
  'Adamaoua': [
    { name: 'Ngaoundéré', region: 'Adamaoua', isMajor: true },
    { name: 'Meiganga', region: 'Adamaoua', isMajor: true },
    { name: 'Tibati', region: 'Adamaoua', isMajor: true },
    { name: 'Banyo', region: 'Adamaoua', isMajor: false },
    { name: 'Dir', region: 'Adamaoua', isMajor: false },
    { name: 'Ngaoui', region: 'Adamaoua', isMajor: false },
    { name: 'Tignère', region: 'Adamaoua', isMajor: false },
  ],
  'Nord': [
    { name: 'Garoua', region: 'Nord', isMajor: true },
    { name: 'Guider', region: 'Nord', isMajor: true },
    { name: 'Poli', region: 'Nord', isMajor: false },
    { name: 'Figuil', region: 'Nord', isMajor: false },
    { name: 'Rey-Bouba', region: 'Nord', isMajor: false },
    { name: 'Bibemi', region: 'Nord', isMajor: false },
    { name: 'Touboro', region: 'Nord', isMajor: false },
    { name: 'Garoua-Boulaï', region: 'Nord', isMajor: false },
  ],
  'Extrême-Nord': [
    { name: 'Maroua', region: 'Extrême-Nord', isMajor: true },
    { name: 'Mora', region: 'Extrême-Nord', isMajor: true },
    { name: 'Kousseri', region: 'Extrême-Nord', isMajor: true },
    { name: 'Yagoua', region: 'Extrême-Nord', isMajor: true },
    { name: 'Kaélé', region: 'Extrême-Nord', isMajor: false },
    { name: 'Mokolo', region: 'Extrême-Nord', isMajor: false },
    { name: 'Mindif', region: 'Extrême-Nord', isMajor: false },
    { name: 'Waza', region: 'Extrême-Nord', isMajor: false },
    { name: 'Bogo', region: 'Extrême-Nord', isMajor: false },
    { name: 'Dourbeye', region: 'Extrême-Nord', isMajor: false },
  ],
};

type AgencyFormValue = AgencySignupValues;

const FLEET_TYPES = ['bus75', 'bus65', 'bus50', 'bus30', 'bus18'] as const;
const FLEET_LABELS: Record<(typeof FLEET_TYPES)[number], string> = {
  bus75: '75 seats',
  bus65: '65 seats',
  bus50: '50 seats',
  bus30: '30 seats',
  bus18: '18 seats',
};

export default function AgencySignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { language } = useTranslation();
  const fr = language === 'fr';
  const [citySearch, setCitySearch] = useState('');
  const [expandedRegions, setExpandedRegions] = useState<string[]>(Object.keys(CITIES_BY_REGION));
  const [showOnlyMajor, setShowOnlyMajor] = useState(false);

  const copy = fr
    ? {
        agencyName: 'Nom de l\'agence', agencyPlaceholder: 'Inter-City Express',
        managerName: 'Nom du responsable', managerPlaceholder: 'Nom légal complet',
        email: 'E-mail professionnel', phone: 'Numéro de téléphone',
        office: 'Siège social', officePlaceholder: 'Rue, quartier, ville',
        cities: 'Villes desservies', selected: 'sélectionnée(s)', fleet: 'Taille de la flotte',
        optional: '(facultatif)', password: 'Mot de passe', passwordPlaceholder: 'Créez un mot de passe fort',
        show: 'Afficher le mot de passe', hide: 'Masquer le mot de passe',
        review: 'Les comptes agence sont vérifiés avant activation. Nous pouvons vous contacter pour confirmer votre flotte et vos villes desservies.',
        submit: 'Créer mon compte agence', seats: 'places',
        searchCities: 'Rechercher une ville', filterMajor: 'Villes majeures seulement',
        allRegions: 'Toutes les régions', collapseAll: 'Tout replier', expandAll: 'Tout développer',
      }
    : {
        agencyName: 'Agency name', agencyPlaceholder: 'Inter-City Express',
        managerName: 'Manager name', managerPlaceholder: 'Legal full name',
        email: 'Work email', phone: 'Phone number',
        office: 'Head office', officePlaceholder: 'Street, neighbourhood, city',
        cities: 'Operating cities', selected: 'selected', fleet: 'Fleet size',
        optional: '(optional)', password: 'Password', passwordPlaceholder: 'Create a strong password',
        show: 'Show password', hide: 'Hide password',
        review: 'Agency accounts are reviewed before activation. We may contact you to verify your fleet and operating cities.',
        submit: 'Create agency account', seats: 'seats',
        searchCities: 'Search cities', filterMajor: 'Major hubs only',
        allRegions: 'All regions', collapseAll: 'Collapse all', expandAll: 'Expand all',
      };

  const formSchema = useMemo(() => agencySignupSchema(fr), [fr]);
  const form = useForm<AgencyFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      agencyName: '',
      managerName: '',
      email: '',
      phoneNumber: '',
      headOffice: '',
      country: 'Cameroon',
      cities: [],
      fleet: { bus75: 0, bus65: 0, bus50: 0, bus30: 0, bus18: 0 },
      password: '',
    },
  });

  useEffect(() => { form.clearErrors(); }, [fr, form]);

  const selectedCities = form.watch('cities');
  const errors = form.formState.errors;

  // Filter cities based on search and major filter
  const filteredCitiesByRegion = useMemo(() => {
    const result: Record<string, typeof CITIES_BY_REGION[string]> = {};
    for (const [region, cities] of Object.entries(CITIES_BY_REGION)) {
      let filtered = cities;
      if (citySearch) {
        filtered = filtered.filter(c => c.name.toLowerCase().includes(citySearch.toLowerCase()));
      }
      if (showOnlyMajor) {
        filtered = filtered.filter(c => c.isMajor);
      }
      if (filtered.length > 0) {
        result[region] = filtered;
      }
    }
    return result;
  }, [citySearch, showOnlyMajor]);

  const toggleRegion = (region: string) => {
    setExpandedRegions(prev => prev.includes(region)
      ? prev.filter(r => r !== region)
      : [...prev, region]
    );
  };

  const onSubmit = async (data: AgencyFormValue) => {
    setLoading(true);

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'agency',
          full_name: data.managerName,
          email: data.email,
          phone: data.phoneNumber,
          password: data.password,
          agency_name: data.agencyName,
          head_office: data.headOffice,
          country: data.country,
          operating_cities: data.cities,
          fleet: data.fleet,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Signup failed');

      const cred = await signInWithEmailAndPassword(firebaseAuth, data.email, data.password);
      const completion = await completeSignup(cred.user, result.role ?? 'agency', result.status);
      if (!completion.ok) {
        toast({
          variant: 'destructive',
          title: fr ? 'Compte créé' : 'Account created',
          description: fr
            ? 'Votre agence existe, mais la session n\'a pas pu démarrer. Réessayez dans un instant.'
            : 'Your agency was created, but we could not start your session. Try again in a moment.',
        });
        return;
      }

      toast({
        title: fr ? 'Demande d\'agence reçue' : 'Agency application received',
        description: fr ? 'Votre compte transport est en cours de vérification.' : 'Your transport account is now under review.',
      });
      router.replace(completion.destination);
    } catch (error) {
      toast({ variant: 'destructive', title: fr ? 'Inscription échouée' : 'Signup failed', description: authApiError((error as Error).message, fr) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role="agency" type="signup">
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="agency-name" className="text-sm font-medium text-foreground">{copy.agencyName}</label>
            <AuthInput id="agency-name" icon={Building} placeholder={copy.agencyPlaceholder} error={errors.agencyName?.message} {...form.register('agencyName')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="manager-name" className="text-sm font-medium text-foreground">{copy.managerName}</label>
            <AuthInput id="manager-name" icon={Users} placeholder={copy.managerPlaceholder} error={errors.managerName?.message} {...form.register('managerName')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="agency-email" className="text-sm font-medium text-foreground">{copy.email}</label>
            <AuthInput id="agency-email" icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="fleet@agency.cm" error={errors.email?.message} {...form.register('email')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="agency-phone" className="text-sm font-medium text-foreground">{copy.phone}</label>
            <AuthInput id="agency-phone" icon={Phone} type="tel" inputMode="tel" autoComplete="tel" placeholder="+237 6XX XXX XXX" error={errors.phoneNumber?.message} {...form.register('phoneNumber')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="agency-office" className="text-sm font-medium text-foreground">{copy.office}</label>
          <AuthInput id="agency-office" icon={MapPin} placeholder={copy.officePlaceholder} error={errors.headOffice?.message} {...form.register('headOffice')} />
        </div>

        <fieldset className="rounded-2xl border border-border bg-background/80 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div className="flex items-center justify-between gap-3">
              <legend className="text-sm font-medium text-foreground">{copy.cities}</legend>
              <span className="text-xs text-muted-foreground">{selectedCities.length} {copy.selected}</span>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-sm text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={showOnlyMajor} onChange={e => setShowOnlyMajor(e.target.checked)} className="size-4 rounded border-border text-primary focus:ring-primary" />
                {copy.filterMajor}
              </label>
            </div>
          </div>

          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              value={citySearch}
              onChange={e => setCitySearch(e.target.value)}
              placeholder={copy.searchCities}
              className="w-full h-11 rounded-xl border border-border bg-background px-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              aria-label={copy.searchCities}
            />
          </div>

          {/* Region expand/collapse controls */}
          <div className="flex items-center gap-2 mb-3">
            <button
              type="button"
              onClick={() => setExpandedRegions(Object.keys(CITIES_BY_REGION))}
              className="text-xs font-medium text-primary hover:underline"
            >
              {copy.expandAll}
            </button>
            <span className="text-xs text-muted-foreground">|</span>
            <button
              type="button"
              onClick={() => setExpandedRegions([])}
              className="text-xs font-medium text-primary hover:underline"
            >
              {copy.collapseAll}
            </button>
          </div>

          <ScrollArea className="h-64">
            <div className="space-y-4 pe-3">
              {Object.entries(filteredCitiesByRegion).map(([region, cities]) => (
                <div key={region} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => toggleRegion(region)}
                    className="flex items-center justify-between w-full px-3 py-2 rounded-lg bg-muted/50 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                    aria-expanded={expandedRegions.includes(region)}
                  >
                    <div className="flex items-center gap-2">
                      <Map className="size-4 text-muted-foreground" aria-hidden="true" />
                      <span className="text-foreground">{region}</span>
                      <span className="text-xs text-muted-foreground font-normal">({cities.length})</span>
                    </div>
                    {expandedRegions.includes(region) ? (
                      <ChevronUp className="size-4 text-muted-foreground" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                    )}
                  </button>

                  {expandedRegions.includes(region) && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pl-2">
                      {cities.map((city) => {
                        const checked = selectedCities.includes(city.name);
                        return (
                          <label
                            key={city.name}
                            className={cn(
                              'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground transition-all',
                              checked
                                ? 'bg-primary/10 border border-primary/30 text-primary'
                                : 'hover:bg-muted/60'
                            )}
                          >
                            <Checkbox
                              className="min-h-0"
                              checked={checked}
                              onCheckedChange={(next) => {
                                const current = form.getValues('cities');
                                form.setValue(
                                  'cities',
                                  next ? [...current, city.name] : current.filter((value) => value !== city.name),
                                  { shouldValidate: true },
                                );
                              }}
                            />
                            <div className="flex items-center gap-2">
                              <span>{city.name}</span>
                              {city.isMajor && (
                                <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary/20 text-primary text-[9px] font-black" title={fr ? 'Ville majeure / hub de transport' : 'Major city / transport hub'}>
                                  <MapPin className="size-2.5" aria-hidden="true" />
                                </span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>

          {errors.cities?.message && <p className="mt-2 text-xs text-destructive">{errors.cities.message}</p>}
        </fieldset>

        <fieldset className="rounded-2xl border border-border bg-background/80 p-4">
          <legend className="text-sm font-medium text-foreground">{copy.fleet} <span className="font-normal text-muted-foreground">{copy.optional}</span></legend>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {FLEET_TYPES.map((type) => (
              <div key={type} className="space-y-1.5">
                <label htmlFor={`fleet-${type}`} className="block text-center text-[11px] text-muted-foreground">
                  {FLEET_LABELS[type].replace('seats', copy.seats)}
                </label>
                <input
                  id={`fleet-${type}`}
                  type="number"
                  min={0}
                  inputMode="numeric"
                  className="h-11 w-full rounded-lg border border-border bg-background text-center text-sm text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/25"
                  {...form.register(`fleet.${type}` as const)}
                />
              </div>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor="agency-password" className="text-sm font-medium text-foreground">{copy.password}</label>
          <div className="relative">
            <AuthInput
              id="agency-password"
              icon={Lock}
              showPasswordRequirements
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={copy.passwordPlaceholder}
              error={errors.password?.message}
              className="pe-11"
              {...form.register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? copy.hide : copy.show}
              aria-pressed={showPassword}
              className="absolute end-3.5 top-3 text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-border bg-background/80 p-4">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
          <p className="text-xs leading-5 text-muted-foreground">
            {copy.review}
          </p>
        </div>

        <AuthButton type="submit" loading={loading}>
          {copy.submit}
        </AuthButton>
      </form>
    </RoleAuthShell>
  );
}