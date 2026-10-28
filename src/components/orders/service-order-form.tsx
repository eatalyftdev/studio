'use client';

import { useCallback, useState } from 'react';
import { getServiceBySlug } from '@/lib/services-config';
import { useTranslation } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type PaymentMethod = 'wallet' | 'mtn' | 'orange' | 'card';
type ServiceKey = 'handyman' | 'nanny';

interface ServiceOrderFormProps {
  service: ServiceKey;
  onPaymentDispatched?: (reference: string) => void;
}

const METHOD_LABEL: Record<PaymentMethod, { en: string; fr: string }> = {
  wallet: { en: 'EataPay Wallet', fr: 'Portefeuille EataPay' },
  mtn: { en: 'MTN Mobile Money', fr: 'MTN Mobile Money' },
  orange: { en: 'Orange Money', fr: 'Orange Money' },
  card: { en: 'Credit / Debit Card', fr: 'Carte bancaire' },
};

const METHOD_HINT: Record<PaymentMethod, { en: string; fr: string }> = {
  wallet: { en: 'Debited from your EataPay wallet balance.', fr: 'Débit sur votre solde EataPay.' },
  mtn: { en: 'Confirm the prompt on your MTN handset.', fr: 'Confirmez l’invite sur votre téléphone MTN.' },
  orange: { en: 'Confirm the prompt on your Orange handset.', fr: 'Confirmez l’invite sur votre téléphone Orange.' },
  card: { en: 'You will open a secure hosted checkout.', fr: 'Vous ouvrirez un paiement sécurisé hébergé.' },
};

function L<T extends { en: string; fr: string }>(v: T, language: string) {
  return language === 'fr' ? v.fr : v.en;
}

export function ServiceOrderForm({ service, onPaymentDispatched }: ServiceOrderFormProps) {
  const { language } = useTranslation();
  const svc = getServiceBySlug(service);
  const title = language === 'fr' ? (svc?.nameFr ?? svc?.name ?? service) : svc?.name ?? service;
  const unitPrice = svc?.pricing?.startingFrom ?? 0;
  const protocolFee = Math.max(0, Math.floor(unitPrice * 0.02));
  const total = unitPrice + protocolFee;

  const [method, setMethod] = useState<string>('wallet');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [details, setDetails] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ reference: string; authorizationUrl?: string } | null>(null);

  const needsPhone = method === 'mtn' || method === 'orange';

  const submit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setError(null);
      if (!address.trim()) {
        setError(language === 'fr' ? 'Veuillez indiquer une adresse.' : 'Please enter an address.');
        return;
      }
      if (needsPhone && !/^\+?\d{8,15}$/.test(phone.trim())) {
        setError(
          language === 'fr' ? 'Numéro de téléphone invalide.' : 'Invalid phone number.',
        );
        return;
      }
      const body = {
        serviceType: service,
        address: address.trim(),
        ...(details.trim() ? { locationDetails: details.trim() } : {}),
        ...(scheduledAt ? { scheduledAt } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        method,
        ...(needsPhone ? { phone: phone.trim() } : {}),
      };
      try {
        setLoading(true);
        const res = await fetch(`/api/user/services/${service}/pay`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          setError(
            json.message || json.error || (language === 'fr' ? 'Paiement refusé.' : 'Payment request failed.'),
          );
          return;
        }
        setSent({ reference: json.reference, authorizationUrl: json.authorizationUrl ?? undefined });
        onPaymentDispatched?.(json.reference);
      } catch {
        setError(language === 'fr' ? 'Erreur réseau.' : 'Network error.');
      } finally {
        setLoading(false);
      }
    },
    [service, address, details, scheduledAt, description, method, phone, needsPhone, language, onPaymentDispatched],
  );

      if (sent) {
    const { authorizationUrl } = sent;
    return (
      <Card className="border-brand/50 bg-brand/5">
        <CardHeader className="flex flex-row items-center space-x-2">
          <span className="flex size-3.5 rounded-full bg-brand text-brand-fg items-center justify-center text-[10px] font-black">
            ✓
          </span>
          <CardTitle className="text-brand">{L(
            { en: 'Payment dispatched', fr: 'Paiement envoyé' },
            language,
          )}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            {L(
              { en: 'Reference: ', fr: 'Référence : ' },
              language,
            )}
            <span className="font-mono text-xs">{sent.reference}</span>
          </p>
          {authorizationUrl ? (
            <>
              <p>{L({ en: 'Next step:', fr: 'Étape suivante :' }, language)}</p>
              <Button
                onClick={() => {
                  window.location.href = authorizationUrl;
                }}
                className="w-full"
              >
                {L({ en: 'Open secure checkout', fr: 'Ouvrir le paiement sécurisé' }, language)}
              </Button>
            </>
          ) : (
            <p>
              {L(
                { en: 'Confirm the prompt on your phone, then check Activity for the status.',
                  fr: 'Confirmez l’invite sur votre téléphone, puis consultez l’activité pour le statut.',
                },
                language,
              )}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {L(
              { en: 'Amounts are in XAF and re-confirmed by our payment provider before anything is charged.',
                fr: 'Les montants sont en XAF et re-confirmés par notre prestataire de paiement avant tout débit.',
              },
              language,
            )}
          </p>
          <Button asChild>
            <a href="/user/activity" className="w-full">
              {L({ en: 'View Activity', fr: 'Voir l’activité' }, language)}
            </a>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{L({ en: 'Book ', fr: 'Réserver ' }, language) + title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-secondary/30 rounded-xl p-3">
              <div className="text-xs text-muted-foreground uppercase tracking-wider">
                {L({ en: 'Price (from)', fr: 'Prix (à partir de)' }, language)}
              </div>
              <div className="font-black">{unitPrice.toLocaleString('en-US')} XAF</div>
              <div className="text-[10px] text-muted-foreground">
                {L(
                  { en: '/unit · estimate, confirmed at checkout', fr: '/unité · estimation, confirmée au paiement' },
                  language,
                )}
              </div>
            </div>
            <div className="bg-secondary/30 rounded-xl p-3">
              <div className="text-xs text-muted-foreground uppercase tracking-wider">
                {L({ en: 'Estimated total', fr: 'Total estimé' }, language)}
              </div>
              <div className="font-black">{total.toLocaleString('en-US')} XAF</div>
              <div className="text-[10px] text-muted-foreground">
                {L(
                  { en: 'incl. 2% platform fee', fr: 'frais de plateforme 2 % inclus' },
                  language,
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">{L({ en: 'Address', fr: 'Adresse' }, language)}</Label>
            <Input
              id="address"
              placeholder={L({ en: 'Street, neighborhood, city', fr: 'Rue, quartier, ville' }, language)}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="details">{L({ en: 'Location details (optional)', fr: 'Précisions de localisation (facultatif)' }, language)}</Label>
            <Input
              id="details"
              placeholder={L({ en: 'Gate code, floor, landmark', fr: 'Code de porte, étage, repère' }, language)}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="scheduledAt">{L({ en: 'Preferred date and time', fr: 'Date et heure souhaitées' }, language)}</Label>
            <Input
              id="scheduledAt"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">{L({ en: 'What do you need done?', fr: 'Que faut-il faire ?' }, language)}</Label>
            <Textarea
              id="description"
              placeholder={L(
                { en: 'e.g. fix leaking tap in the kitchen', fr: 'par ex. réparer un robinet qui fuit dans la cuisine' },
                language,
              )}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
            />
          </div>

          <div className="space-y-2">
            <Label>{L({ en: 'Pay with', fr: 'Payer avec' }, language)}</Label>
            <div className="grid grid-cols-2 gap-2">
              {['wallet', 'mtn', 'orange', 'card'].map((m) => (
                <label key={m} className={cn(
                  'flex flex-col items-center gap-1 p-3 rounded-xl border text-sm font-medium transition-colors',
                  method === m ? 'border-brand bg-brand/10 text-brand' : 'border-input bg-secondary/30 text-muted-foreground hover:border-input/80',
                )}>
                  <input
                    type="radio"
                    name="method"
                    value={m}
                    checked={method === m}
                    onChange={() => setMethod(m)}
                    className="sr-only peer"
                  />
                  <span className="peer-checked:font-black">{L(METHOD_LABEL[m], language)}</span>
                </label>
              ))}
            </div>
            {needsPhone && (
              <div className="space-y-2">
                <Label htmlFor="phone">{L({ en: 'Phone number', fr: 'Numéro de téléphone' }, language)}</Label>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="+237 6XX XXX XXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
                <p className="text-[10px] text-muted-foreground">
                  {L(METHOD_HINT[method], language)}
                </p>
              </div>
            )}
            {!needsPhone && (
              <p className="text-[10px] text-muted-foreground">{L(METHOD_HINT[method], language)}</p>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-destructive bg-destructive/10 p-3 text-xs text-destructive">
              {error}
            </div>
          )}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? L({ en: 'Dispatching…', fr: 'Envoi…' }, language) : L({ en: 'Review and pay', fr: 'Vérifier et payer' }, language)}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
