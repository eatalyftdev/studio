'use client';

/**
 * /realtor/listings/new — PWA creation wizard (Phase: realtor panel).
 * Step 1 details → step 2 photos (client compress/WebP/EXIF-strip, progress +
 * retry, reorder, cover, captions) → review → submit for moderation.
 * Desktop grid + mobile single column; 44px targets.
 */
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useAuthedFetch } from '@/hooks/useAuthedFetch';
import { blobToBase64, prepareImage } from '@/lib/image-prep';

interface Photo {
  url?: string;
  order: number;
  pending: boolean;
  failed?: boolean;
  caption?: string;
  progress?: string;
}

const KINDS = ['rent', 'sale', 'wanted', 'hotel', 'other'];
const PHOTO_CAP = 20;

const input = 'h-12 w-full rounded-xl border border-border bg-background px-4 text-sm font-semibold';
const label = 'mt-4 block text-[11px] font-black uppercase tracking-widest text-muted-foreground';

export default function RealtorListingNewPage() {
  const router = useRouter();
  const api = useAuthedFetch();
  const [step, setStep] = React.useState(0);
  const [kind, setKind] = React.useState('rent');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [price, setPrice] = React.useState('');
  const [currency, setCurrency] = React.useState('XAF');
  const [countryCode, setCountryCode] = React.useState('CM');
  const [cityName, setCityName] = React.useState('');
  const [neighborhood, setNeighborhood] = React.useState('');
  const [amenities, setAmenities] = React.useState('');
  const [photos, setPhotos] = React.useState<Photo[]>([]);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const renumber = (list: Photo[]): Photo[] => list.map((x, i) => ({ ...x, order: i }));

  const uploadFiles = async (files: File[]) => {
    const room = PHOTO_CAP - photos.length;
    if (room <= 0) {
      setError(`Max ${PHOTO_CAP} photos.`);
      return;
    }
    const batch = files.slice(0, Math.min(room, 10));
    const base = photos.length;
    const fresh: Photo[] = batch.map((_, i) => ({ order: base + i, pending: true, progress: 'Preparing…' }));
    setPhotos((p) => [...p, ...fresh]);
    for (let i = 0; i < batch.length; i++) {
      const order = base + i;
      try {
        setPhotos((p) => p.map((x) => (x.order === order ? { ...x, progress: 'Compressing…' } : x)));
        const prepared = await prepareImage(batch[i] as File);
        if (prepared.blob.size > 5 * 1024 * 1024) throw new Error('Still over 5MB after compression.');
        const b64 = await blobToBase64(prepared.blob);
        setPhotos((p) => p.map((x) => (x.order === order ? { ...x, progress: 'Uploading…' } : x)));
        const j = await api.post<{ url: string }>('/api/listings/photos', {
          filename: `photo-${order}.${prepared.contentType === 'image/webp' ? 'webp' : 'jpg'}`,
          contentType: prepared.contentType,
          dataBase64: b64,
          order,
        });
        setPhotos((p) => p.map((x) => (x.order === order ? { ...x, url: j.url, pending: false, failed: false, progress: undefined } : x)));
      } catch (e: unknown) {
        setPhotos((p) => p.map((x) => (x.order === order ? { ...x, pending: false, failed: true, progress: e instanceof Error ? e.message : 'Failed' } : x)));
      }
    }
  };

  const retryPhoto = async (order: number) => {
    setPhotos((p) => p.filter((x) => x.order !== order));
    setError('Re-select the photo to retry (originals are never stored).');
  };

  const movePhoto = (order: number, dir: -1 | 1) =>
    setPhotos((p) => {
      const i = p.findIndex((x) => x.order === order);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.length) return p;
      const next = [...p];
      const [moved] = next.splice(i, 1);
      next.splice(j, 0, moved as Photo);
      return renumber(next);
    });

  const canDetails = title.trim().length >= 8 && Number(price) > 0 && cityName.trim().length >= 2 && currency.trim().length === 3;
  const donePhotos = photos.filter((p) => p.url);

  const submit = async (draft: boolean) => {
    setWorking(true);
    setError(null);
    try {
      const j = await api.post<{ id: string; status: string }>('/api/listings', {
        kind,
        title: title.trim(),
        description: description.trim() || undefined,
        priceMinor: Math.round(Number(price)),
        currency: currency.trim().toUpperCase(),
        countryCode: countryCode.trim().toUpperCase(),
        cityName: cityName.trim(),
        neighborhood: neighborhood.trim() || undefined,
        amenities: amenities.split(',').map((a) => a.trim()).filter(Boolean).slice(0, 40),
        photos: donePhotos.map((p) => ({ url: p.url as string, order: p.order, caption: p.caption ?? '', alt: p.caption ?? '' })),
        draft,
      });
      router.push(draft ? '/realtor/listings' : `/realtor/listings/${j.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Submit failed.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">New listing ({step + 1}/3)</h1>
      {error && <p role="alert" className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500">{error}</p>}

      {step === 0 && (
        <div>
          <span className={label}>Type</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button key={k} onClick={() => setKind(k)} className={`h-11 rounded-xl px-4 text-xs font-bold uppercase ${kind === k ? 'bg-emerald-600 text-white' : 'bg-muted text-muted-foreground'}`}>{k}</button>
            ))}
          </div>
          <label className={label} htmlFor="nl-title">Title (min 8 chars)</label>
          <input id="nl-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={`${input} mt-1`} />
          <label className={label} htmlFor="nl-desc">Description</label>
          <textarea id="nl-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} rows={4} className={`${input} mt-1 h-auto py-3`} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="nl-price">Price (minor units)</label>
              <input id="nl-price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className={`${input} mt-1`} />
            </div>
            <div>
              <label className={label} htmlFor="nl-cur">Currency</label>
              <input id="nl-cur" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={3} className={`${input} mt-1`} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="nl-cc">Country</label>
              <input id="nl-cc" value={countryCode} onChange={(e) => setCountryCode(e.target.value.toUpperCase())} maxLength={2} className={`${input} mt-1`} />
            </div>
            <div>
              <label className={label} htmlFor="nl-city">City</label>
              <input id="nl-city" value={cityName} onChange={(e) => setCityName(e.target.value)} maxLength={80} className={`${input} mt-1`} />
            </div>
          </div>
          <label className={label} htmlFor="nl-hood">Neighborhood</label>
          <input id="nl-hood" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} maxLength={80} className={`${input} mt-1`} />
          <label className={label} htmlFor="nl-amen">Amenities (comma separated)</label>
          <input id="nl-amen" value={amenities} onChange={(e) => setAmenities(e.target.value)} placeholder="pool, parking, wifi" className={`${input} mt-1`} />
        </div>
      )}

      {step === 1 && (
        <div>
          <p className="mt-2 text-sm text-muted-foreground">{donePhotos.length}/{photos.length} uploaded · first photo is the cover · compressed + GPS-stripped in-browser.</p>
          <label htmlFor="nl-files" className="mt-3 inline-flex h-12 cursor-pointer items-center rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white">
            + Add photos (multi-select)
          </label>
          <input id="nl-files" type="file" accept="image/*" multiple className="sr-only"
            onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length > 0) void uploadFiles(f); }} />
          <ul className="mt-4 space-y-3">
            {photos.map((p) => (
              <li key={p.order} className={`rounded-2xl border p-3 ${p.order === 0 ? 'border-emerald-600' : 'border-border'}`}>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-black">{p.order === 0 ? '★ Cover' : `#${p.order + 1}`}</span>
                  <span className="text-xs text-muted-foreground">{p.pending ? p.progress ?? 'Working…' : p.failed ? `Failed — ${p.progress ?? ''}` : 'Uploaded ✓'}</span>
                  <span className="ml-auto flex gap-1">
                    <button aria-label="Move earlier" onClick={() => movePhoto(p.order, -1)} className="flex size-11 items-center justify-center rounded-xl bg-muted">◀</button>
                    <button aria-label="Move later" onClick={() => movePhoto(p.order, 1)} className="flex size-11 items-center justify-center rounded-xl bg-muted">▶</button>
                    <button aria-label="Delete photo" onClick={() => setPhotos((x) => renumber(x.filter((y) => y.order !== p.order)))} className="flex size-11 items-center justify-center rounded-xl bg-red-500/10 text-red-500">✕</button>
                    {p.failed && <button onClick={() => retryPhoto(p.order)} className="flex h-11 items-center rounded-xl bg-muted px-3 text-xs font-bold">Retry</button>}
                  </span>
                </div>
                <input value={p.caption ?? ''} onChange={(e) => setPhotos((x) => x.map((y) => (y.order === p.order ? { ...y, caption: e.target.value.slice(0, 140) } : y)))}
                  placeholder="Caption / alt text…" maxLength={140} aria-label={`Caption for photo ${p.order + 1}`} className={`${input} mt-2`} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === 2 && (
        <div className="mt-2 rounded-3xl border border-border bg-card p-5">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">{kind}</p>
          <h2 className="mt-1 text-xl font-black">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{cityName} {neighborhood} · {countryCode}</p>
          <p className="mt-1 text-lg font-black text-emerald-600">{price} {currency}</p>
          <p className="mt-1 text-sm text-muted-foreground">{donePhotos.length} photos · {amenities || 'no amenities'}</p>
          <p className="mt-2 text-xs text-muted-foreground">Submit sends this to moderation. You&apos;ll be notified on approve/reject.</p>
        </div>
      )}

      <div className="mt-6 flex gap-2">
        {step > 0 && (
          <button onClick={() => setStep((s) => s - 1)} className="h-12 flex-1 rounded-xl bg-muted text-sm font-bold">Back</button>
        )}
        {step < 2 ? (
          <button onClick={() => setStep((s) => s + 1)} disabled={step === 0 && !canDetails} className="h-12 flex-[2] rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-50">
            Continue
          </button>
        ) : (
          <button onClick={() => submit(false)} disabled={working} className="h-12 flex-[2] rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-50">
            {working ? 'Submitting…' : 'Submit for review'}
          </button>
        )}
      </div>
      <button onClick={() => submit(true)} disabled={working || !canDetails} className="mt-2 h-12 w-full rounded-xl border border-border text-sm font-bold disabled:opacity-50">
        Save draft
      </button>
    </div>
  );
}
