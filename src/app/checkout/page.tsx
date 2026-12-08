
'use client';

import { apiClient } from '@/lib/api-client';
import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
    ArrowLeft, Wallet, Sparkles, Receipt, ShieldCheck, Smartphone, Loader2, ArrowRight, Tag,
    SmartphoneNfc, Activity, Star, Truck, Car, Bus, Utensils, X, CircleDollarSign, Wrench, Baby, BedDouble, ShieldAlert, Zap, CheckCircle2,
    Building2, MapPin
} from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { onSnapshot, serverTimestamp, collection, addDoc, updateDoc, getDoc, doc as fsDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { useCart } from '@/context/cart-context';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';
import { processWalletPayment } from '@/ai/flows/payment-flow';
import { initiateRailwayPayment, PaymentError, PAYMENT_ERROR_MESSAGES } from '@/lib/payment';
import { generatePublicIdClient } from '@/lib/public-id-client';
import { validateCheckoutForm, type FieldErrors } from '@/lib/payment-validation';
import { SlideToConfirmButton } from '@/components/shadcn-space/button/button-28';

const allPaymentMethods = [
    { id: 'wallet', name: 'EataPay', icon: Wallet, sub: 'Digital Balance' },
    { id: 'momo', name: 'MoMo Pay', icon: SmartphoneNfc, sub: 'Mobile Money' },
    { id: 'cash', name: 'Cash / COD', icon: CircleDollarSign, sub: 'Direct Settlement' },
];

function CheckoutFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { cart, cartTotal, clearCart } = useCart();

  const [serviceType, setServiceType] = useState('');
  const [baseFare, setBaseFare] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'waiting_ussd' | 'finalizing'>('idle');
  
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'momo' | 'cash'>('wallet');
  const [momoNumber, setMomoNumber] = useState('');
  const [momoService, setMomoService] = useState<'MTN' | 'ORANGE'>('MTN');

  // Bus-specific passenger fields
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');

  // Inline field validation errors shown before any API call
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [pricingQuote, setPricingQuote] = useState<{
      platformFeeAmount: number;
      platformFeePercent: number;
      pricingVersion: number;
      customerTotal: number;
  } | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError, setPricingError] = useState<string | null>(null);

  // Filter out cash for bus bookings
  const paymentMethods = useMemo(
    () => serviceType === 'Bus' ? allPaymentMethods.filter((m) => m.id !== 'cash') : allPaymentMethods,
    [serviceType]
  );

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const configRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return {
          parcel: doc(firestore, 'system/settings/parcels', 'config')
      }
  }, [firestore]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<{balance: number}>(walletRef);
  const { data: parcelConfig } = useDoc<any>(configRef?.parcel);

  useEffect(() => {
    if (user?.phoneNumber) setMomoNumber(user.phoneNumber);
  }, [user]);

  useEffect(() => {
    const type = searchParams.get('type');
    const fare = searchParams.get('fare');
    if (type) {
        setServiceType(type);
        if (type === 'Food') setBaseFare(cartTotal);
        else if (fare) setBaseFare(parseFloat(fare));
    }
  }, [searchParams, cartTotal]);

  const subtotal = serviceType === 'Food' ? cartTotal : baseFare;
  const deliveryFee = useMemo(() => {
    if (serviceType !== 'Food') return 0;
    const fromUrl = searchParams.get('deliveryFee');
    if (fromUrl) return parseFloat(fromUrl);
    if (parcelConfig?.weightTiers?.length) return parcelConfig.weightTiers[0].baseFare;
    return 500;
  }, [serviceType, searchParams, parcelConfig]);

  const seatCount = useMemo(() => {
    if (serviceType !== 'Bus') return 0;
    return searchParams.get('seats')?.split(',').filter(Boolean).length || 1;
  }, [serviceType, searchParams]);

  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const pricingBaseAmount = Math.max(0, Math.floor(subtotal + deliveryFee - discount));

  useEffect(() => {
    if (!serviceType || serviceType === 'Bus') {
      setPricingQuote(null);
      setPricingError(null);
      setPricingLoading(false);
      return;
    }
    if (!user) {
      setPricingQuote(null);
      setPricingLoading(false);
      return;
    }

    let cancelled = false;
    setPricingLoading(true);
    setPricingError(null);
    setPricingQuote(null);

    user.getIdToken()
      .then((token) => fetch(
        `/api/pricing/quote?serviceType=${encodeURIComponent(serviceType)}&baseAmount=${pricingBaseAmount}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
      ))
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body?.error || 'PRICING_QUOTE_FAILED');
        return body.quote;
      })
      .then((quote) => {
        if (!cancelled) {
          setPricingQuote({
            platformFeeAmount: Number(quote.platformFeeAmount) || 0,
            platformFeePercent: Number(quote.platformFeePercent) || 0,
            pricingVersion: Number(quote.pricingVersion) || 1,
            customerTotal: Number(quote.customerTotal) || pricingBaseAmount,
          });
        }
      })
      .catch((error) => {
        if (!cancelled) setPricingError(error instanceof Error ? error.message : 'PRICING_QUOTE_FAILED');
      })
      .finally(() => {
        if (!cancelled) setPricingLoading(false);
      });

    return () => { cancelled = true; };
  }, [user, serviceType, pricingBaseAmount]);

  const busBookingFee = serviceType === 'Bus' ? 200 * seatCount : 0;
  const platformFeeAmount = serviceType === 'Bus' ? 0 : (pricingQuote?.platformFeeAmount ?? 0);
  const platformFeePercent = serviceType === 'Bus' ? 0 : (pricingQuote?.platformFeePercent ?? 0);
  const netPayable = Math.max(0, subtotal + platformFeeAmount + deliveryFee + busBookingFee - discount);
  const finalPayable = netPayable;

  const hasBalance = (walletData?.balance ?? 0) >= netPayable;

  const handleApplyPromo = async () => {
    if (!promoCode || !user || isValidatingPromo) return;
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoAction({
            code: promoCode,
            userId: user.uid,
            serviceType: serviceType,
            orderAmount: subtotal
        });
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!" });
        } else {
            toast({ variant: 'destructive', title: "Voucher Error", description: (result as { error?: string }).error });
        }
    } catch (error) {
        toast({ variant: 'destructive', title: "Validation Node Offline" });
    } finally {
        setIsValidatingPromo(false);
    }
  };

  const handleProcessTotal = async () => {
      if (!user || !firestore || isProcessing) return;
      if (serviceType !== 'Bus' && (pricingLoading || pricingError || !pricingQuote)) {
          toast({ variant: 'destructive', title: 'Pricing unavailable', description: 'We could not verify the current Platform Fee. Please retry before paying.' });
          return;
      }

      // ── Client-side validation (runs before any Firestore write or API call) ──
      const validation = validateCheckoutForm({
          paymentMethod,
          momoNumber,
          finalPayable,
          walletBalance: walletData?.balance ?? 0,
          netPayable,
          serviceType,
          passengerName,
          passengerPhone,
      });

      if (!validation.valid) {
          if (validation.summary) {
              toast({ variant: 'destructive', title: 'Check your details', description: validation.summary });
          }
          setFieldErrors(validation.errors);
          return;
      }
      setFieldErrors({});
      setIsProcessing(true);

      let missionId = searchParams.get('rideId') || searchParams.get('parcelId') || searchParams.get('tripId') || searchParams.get('bookingId');
      let busAgencyId: string | undefined;
      let busTripId: string | undefined;
      let busSeats: string[] = [];
      let busWalletPaid = false;
      
      const commonData = {
          subtotal: subtotal,
          platformFeeAmount,
          platformFeePercent,
          pricingVersion: pricingQuote?.pricingVersion ?? 1,
          // Legacy fields retained for existing mission readers; now represent the Platform Fee, not tax.
          taxAmount: platformFeeAmount,
          taxRate: platformFeePercent,
          deliveryFee: deliveryFee,
          busBookingFee: busBookingFee,
          discountAmount: discount,
          amount: netPayable,
          fee: protocolFee,
          totalAmount: finalPayable,
          paymentMethod: paymentMethod,
          paymentStatus: 'pending',
          promoId: appliedPromo?.promo?.id || null,
          updatedAt: serverTimestamp()
      };

      try {
          if (serviceType === 'Food' && !missionId) {
              if (cart.length === 0) {
                  toast({ variant: 'destructive', title: 'Cart Empty', description: 'Add items before checking out.' });
                  setIsProcessing(false);
                  return;
              }
              const vendorId = searchParams.get('vendorId');
              const foodPublicId = await generatePublicIdClient(firestore, 'food_order');
              const orderRef = await addDoc(collection(firestore, 'food_orders'), {
                  ...commonData,
                  publicId: foodPublicId,
                  userId: user.uid,
                  vendorId: vendorId,
                  items: cart.map(i => ({ name: i.name, quantity: i.quantity, price: i.price, imageUrl: i.imageUrl })),
                  status: 'pending',
                  orderDate: serverTimestamp()
              });
              missionId = orderRef.id;
          } else if (serviceType === 'Ride' && !missionId) {
              const token = await user.getIdToken();
              const lat1 = parseFloat(searchParams.get('lat1') || '0');
              const lng1 = parseFloat(searchParams.get('lng1') || '0');
              const lat2 = parseFloat(searchParams.get('lat2') || '0');
              const lng2 = parseFloat(searchParams.get('lng2') || '0');
              const pickup = decodeURIComponent(searchParams.get('pickup') || '');
              const dropoff = decodeURIComponent(searchParams.get('dropoff') || '');
              const serviceClass = searchParams.get('class') || 'standard';
              const rideResponse = await apiClient('/api/rides/request', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                  body: JSON.stringify({
                      pickupAddress: pickup, dropoffAddress: dropoff,
                      pickupCoords: { latitude: lat1, longitude: lng1 },
                      dropoffCoords: { latitude: lat2, longitude: lng2 },
                      fare: baseFare, serviceClass, paymentMethod: 'momo',
                  }),
              });
              const rideResult = await rideResponse.json();
              if (!rideResponse.ok) throw new Error(rideResult.error || rideResult.message || 'Ride dispatch failed');
              missionId = rideResult.rideId;
          } else if (serviceType === 'Bus' && !missionId) {
              busTripId = searchParams.get('tripId') || undefined;
              const seatNumbersParam = searchParams.get('seatNumbers') || searchParams.get('seats') || '';
              busSeats = seatNumbersParam.split(',').filter(Boolean);

              if (!busTripId || busSeats.length === 0) {
                  throw new Error('Missing trip or seat information. Please start over.');
              }
              if (!passengerName.trim() || !passengerPhone.trim()) {
                  throw new Error('Passenger name and phone number are required.');
              }

              const token = await user.getIdToken();
              const busApiRes = await fetch('/api/bus/book-trip', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                  body: JSON.stringify({
                      tripId: busTripId,
                      seatNumbers: busSeats,
                      passengerName: passengerName.trim(),
                      passengerPhone: passengerPhone.trim(),
                      paymentMethod: paymentMethod === 'momo' ? 'momopay' : 'wallet',
                  }),
              });
              const busApiResult = await busApiRes.json();
              if (!busApiRes.ok) {
                  throw new Error(busApiResult.error || 'Bus booking failed. Please try again.');
              }

              missionId = busApiResult.bookingId || busApiResult.ticketIds?.[0] || '';
              busAgencyId = busApiResult.agencyId || undefined;

              // For wallet payments the API already deducted the balance and recorded the transaction.
              // Skip processWalletPayment below to avoid a double deduction.
              if (paymentMethod === 'wallet') {
                  busWalletPaid = true;
              }
          } else if (serviceType === 'Handyman' && !missionId) {
              const handymanPublicId = await generatePublicIdClient(firestore, 'handyman_job');
              const token = await user.getIdToken();
              const handymanRes = await apiClient('/api/services/handyman/create', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                  body: JSON.stringify({
                      ...commonData,
                      publicId: handymanPublicId,
                      handymanId: searchParams.get('proId'),
                      category: searchParams.get('category'),
                      description: searchParams.get('desc'),
                      address: searchParams.get('addr'),
                      scheduledAt: new Date(searchParams.get('date') || Date.now()).toISOString(),
                      estimatedCost: netPayable,
                  }),
              });
              const handymanResult = await handymanRes.json();
              if (!handymanRes.ok) throw new Error(handymanResult.message || 'Handyman booking failed. Please try again.');
              missionId = handymanResult.id;
          } else if (serviceType === 'Nanny' && !missionId) {
              const nannyPublicId = await generatePublicIdClient(firestore, 'nanny_job');
              const jobRef = await addDoc(collection(firestore, 'nanny_jobs'), {
                  ...commonData,
                  publicId: nannyPublicId,
                  userId: user.uid,
                  nannyId: searchParams.get('proId'),
                  serviceType: searchParams.get('category'),
                  address: searchParams.get('addr'),
                  scheduledAt: new Date(searchParams.get('date') || Date.now()),
                  status: 'requested',
                  totalCost: netPayable,
                  createdAt: serverTimestamp()
              });
              missionId = jobRef.id;
          }
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Booking failed", description: e.message });
          setIsProcessing(false);
          return;
      }

      if (!missionId) missionId = `UNLINKED_${Date.now()}`;
      const missionMetadata = { type: serviceType, id: missionId };

      if (paymentMethod === 'wallet') {
          setPaymentStatus('finalizing');
          try {
              if (busWalletPaid) {
                  // Bus API already handled wallet deduction — just redirect
                  await finalizeMissionRedirection(missionId, busTripId ? { tripId: busTripId, seats: busSeats } : undefined);
                  toast({ title: "Booking Confirmed", description: `${busSeats.length} seat${busSeats.length > 1 ? 's' : ''} reserved successfully.` });
              } else {
                  const result = await processWalletPayment({
                      userId: user.uid,
                      amount: netPayable,
                      serviceType,
                      missionMetadata,
                      promoDetails: appliedPromo ? { id: appliedPromo.promo.id, discount: appliedPromo.discountAmount } : undefined,
                      platformFeeAmount,
                      platformFeePercent,
                      baseAmount: pricingBaseAmount,
                      pricingVersion: pricingQuote?.pricingVersion ?? 1,
                      agencyId: busAgencyId,
                  });

                  if (result.success) {
                      await finalizeMissionRedirection(missionId, busTripId ? { tripId: busTripId, seats: busSeats } : undefined);
                      toast({ title: "Settlement Confirmed" });
                  } else throw new Error((result as { error?: string }).error);
              }
          } catch (error) {
              toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      } else if (paymentMethod === 'momo') {
          setPaymentStatus('waiting_ussd');
          try {
              const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
                  userId: user.uid,
                  amount: netPayable,
                  totalAmount: finalPayable,
                  type: "SERVICE",
                  status: "PENDING",
                  details: `${serviceType} Mission Settlement`,
                  missionMetadata,
                  promoId: appliedPromo?.promo?.id || null,
                  discountAmount: discount,
                  platformFeeAmount,
                  platformFeePercent,
                  pricingVersion: pricingQuote?.pricingVersion ?? 1,
                  taxAmount: platformFeeAmount,
                  taxRate: platformFeePercent,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp()
              });

              const token = await user.getIdToken();
              const payResult = await initiateRailwayPayment({
                  paymentRequestId: requestRef.id,
                  userId: user.uid,
                  amount: netPayable,
                  phoneNumber: momoNumber,
                  service: momoService,
                  serviceType: serviceType,
                  missionId: missionId,
                  token: token
              });

              // Track whether either listener already resolved to avoid double-finalize
              let resolved = false;
              const onSuccess = () => {
                  if (resolved) return;
                  resolved = true;
                  unsubPrimary();
                  unsubFallback();
                  void finalizeMissionRedirection(missionId!, busTripId ? { tripId: busTripId, seats: busSeats } : undefined);
              };
              const onFailed = (reason?: string) => {
                  if (resolved) return;
                  resolved = true;
                  unsubPrimary();
                  unsubFallback();
                  toast({ variant: 'destructive', title: "Settlement Failed", description: reason || "Payment could not be completed." });
                  setPaymentStatus('idle');
                  setIsProcessing(false);
              };

              // ── Primary: listen on payments/{trxID} (microservice writes here) ──
              // The microservice writes { status: 'SUCCESS' | 'FAILED' } to this
              // Firestore path when it receives the MeSomb webhook.
              let unsubPrimary: () => void = () => {};
              if (payResult.trxID) {
                  const paymentsDoc = fsDoc(firestore, 'payments', payResult.trxID);
                  unsubPrimary = onSnapshot(paymentsDoc, (snap) => {
                      if (!snap.exists()) return;
                      const s = snap.data()?.status;
                      if (s === 'SUCCESS')       onSuccess();
                      else if (s === 'FAILED')   onFailed();
                  });
              }

              // ── Fallback: listen on payment_requests/{id} (main-app webhook writes) ──
              let unsubFallback: () => void = () => {};
              unsubFallback = onSnapshot(requestRef, (snap) => {
                  const state = snap.data();
                  if (state?.status === 'SUCCESS')      onSuccess();
                  else if (state?.status === 'FAILED')  onFailed(state.failureReason);
              });
          } catch (e: any) {
              const userMessage = e instanceof PaymentError
                ? e.userMessage
                : PAYMENT_ERROR_MESSAGES.NETWORK_ERROR;
              toast({ variant: 'destructive', title: 'Payment Failed', description: userMessage });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      } else {
          setPaymentStatus('finalizing');
          try {
              await finalizeMissionRedirection(missionId, busTripId ? { tripId: busTripId, seats: busSeats } : undefined);
              toast({ title: "Order placed – pay on delivery" });
          } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      }
  };

  const finalizeMissionRedirection = async (missionId: string, busInfo?: { tripId: string; seats: string[] }) => {
      if (serviceType === 'Food') {
          clearCart();
          if (firestore && missionId && !missionId.startsWith('UNLINKED')) {
              try {
                  await updateDoc(doc(firestore, 'food_orders', missionId), {
                      paymentStatus: 'paid', paymentMethod, paidAmount: netPayable, updatedAt: serverTimestamp()
                  });
              } catch {}
          }
      }
      if (serviceType === 'Parcel' && firestore && missionId && !missionId.startsWith('UNLINKED')) {
          try {
              await updateDoc(doc(firestore, 'parcels', missionId), {
                  paymentStatus: 'paid', paymentMethod, paidAmount: netPayable, updatedAt: serverTimestamp()
              });
              try { await autoAssignParcel({ parcelId: missionId }); } catch {}
          } catch {}
      }
      if (serviceType === 'Handyman' && firestore && missionId && !missionId.startsWith('UNLINKED')) {
          try {
              await updateDoc(doc(firestore, 'handyman_jobs', missionId), {
                  paymentStatus: 'paid', paymentMethod, paidAmount: netPayable, updatedAt: serverTimestamp()
              });
          } catch {}
      }
      if (serviceType === 'Nanny' && firestore && missionId && !missionId.startsWith('UNLINKED')) {
          try {
              await updateDoc(doc(firestore, 'nanny_jobs', missionId), {
                  paymentStatus: 'paid', paymentMethod, paidAmount: netPayable, updatedAt: serverTimestamp()
              });
          } catch {}
      }
      if (serviceType === 'Bus' && firestore && missionId && !missionId.startsWith('UNLINKED')) {
          try {
              const isCash = paymentMethod === 'cash';
              await updateDoc(doc(firestore, 'bus', missionId), {
                  paymentStatus: isCash ? 'pending' : 'paid',
                  bookingStatus: 'confirmed',
                  status: 'confirmed',
                  paymentMethod,
                  paidAmount: isCash ? 0 : netPayable,
                  updatedAt: serverTimestamp()
              });
              if (busInfo && busInfo.tripId && busInfo.seats.length > 0) {
                  await updateDoc(fsDoc(firestore, 'trips', busInfo.tripId), {
                      pendingSeats: arrayRemove(...busInfo.seats),
                      bookedSeats: arrayUnion(...busInfo.seats),
                      updatedAt: serverTimestamp()
                  });
              }
          } catch { /* non-fatal */ }
      }
      switch(serviceType) {
          case 'Food': router.push(`/food/track/${missionId}`); break;
          case 'Ride': router.push(`/ride/${missionId}`); break;
          case 'Parcel': router.push(`/parcel/${missionId}`); break;
          case 'Bus': router.push(`/bus/success/${missionId}`); break;
          case 'Handyman': router.push(`/history/Handyman/${missionId}`); break;
          case 'Nanny': router.push(`/history/Nanny/${missionId}`); break;
          case 'Hotel': router.push(`/history/Hotel/${missionId}`); break;
          default: router.push('/user/dashboard'); break;
      }
  };

  const getServiceIcon = () => {
      switch(serviceType) {
          case 'Ride': return <Car size={20} />;
          case 'Food': return <Utensils size={20} />;
          case 'Parcel': return <Truck size={20} />;
          case 'Bus': return <Bus size={20} />;
          case 'Handyman': return <Wrench size={20} />;
          case 'Nanny': return <Baby size={20} />;
          case 'Hotel': return <BedDouble size={20} />;
          default: return <Activity size={20} />;
      }
  };

  if (isWalletLoading) return <LoadingSpinner />;

  if (serviceType === 'Food' && cart.length === 0) {
      return (
          <div className="flex h-svh flex-col items-center justify-center gap-8 bg-background text-foreground font-display p-10 text-center">
              <div className="size-24 rounded-[2.5rem] bg-secondary flex items-center justify-center opacity-40">
                  <Utensils size={48} className="text-muted-foreground" />
              </div>
              <div className="space-y-3">
                  <h2 className="text-2xl font-black uppercase tracking-tighter">Basket is Empty</h2>
                  <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest leading-relaxed max-w-[220px] mx-auto opacity-60">
                      Add items to your basket before proceeding to checkout.
                  </p>
              </div>
              <Button onClick={() => router.push('/food')} className="h-14 px-10 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20">
                  Explore Kitchens
              </Button>
          </div>
      );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background font-display selection:bg-primary selection:text-white">
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Settlement Hub</span>
                <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Checkout</h1>
            </div>
        </div>
        <Badge variant="outline" className="h-10 px-4 rounded-xl border-green-500/20 text-green-500 font-black uppercase tracking-widest text-[10px] bg-green-500/5 animate-pulse">Secure Node</Badge>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12">
        {paymentStatus !== 'idle' ? (
            <div className="max-w-md mx-auto py-20 text-center animate-in zoom-in-95 duration-700">
                <div className="relative mb-10 mx-auto w-fit">
                    <div className="absolute inset-0 bg-primary/20 rounded-full blur-[60px] animate-pulse"></div>
                    <div className="relative size-32 rounded-[2.5rem] bg-secondary flex items-center justify-center border border-primary/20 shadow-2xl">
                        {paymentStatus === 'waiting_ussd' ? <Smartphone className="size-14 text-primary animate-bounce" /> : <Loader2 className="size-14 text-primary animate-spin" />}
                    </div>
                </div>
                <h2 className="text-3xl font-black uppercase tracking-tighter">{paymentStatus === 'waiting_ussd' ? 'Handshake Active' : 'Commiting Mission'}</h2>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-widest mt-4 max-w-[280px] mx-auto leading-relaxed opacity-60">{paymentStatus === 'waiting_ussd' ? 'Authorize the USSD prompt on your primary handset.' : 'Finalizing mission manifests...'}</p>
            </div>
        ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                    <section className="flex flex-col items-center justify-center py-10 md:py-16 bg-secondary/30 rounded-[3rem] border border-border/50 shadow-inner relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-48 bg-primary/5 rounded-full blur-[80px]"></div>
                        <span className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.4em] opacity-60 mb-3">Final Authorized Total</span>
                        <h1 className="text-6xl md:text-7xl font-black tracking-tighter text-foreground">₣{finalPayable.toLocaleString()}</h1>
                        <div className="mt-6 flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 shadow-sm">
                            <Star className="size-4 text-amber-500" />
                            <span className="text-[10px] font-black text-amber-600 uppercase tracking-[0.2em]">Accrual: +{Math.floor(netPayable * 0.1)} Pts</span>
                        </div>
                    </section>

                    {/* Rewards & Campaigns Section */}
                    <section className="space-y-6">
                        <div className="flex items-center justify-between px-1">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Rewards & Campaigns</h3>
                            <Badge variant="outline" className="text-[8px] font-black border-primary/20 text-primary bg-primary/5 uppercase">Voucher Sync</Badge>
                        </div>
                        
                        <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm flex flex-col sm:flex-row gap-4 group focus-within:border-primary/30 transition-all">
                            <div className="relative flex-1">
                                <Tag className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                <Input 
                                    className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-black uppercase tracking-[0.2em] text-sm shadow-inner" 
                                    placeholder="ENTER PROMO CODE" 
                                    value={promoCode}
                                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                                    disabled={!!appliedPromo || isValidatingPromo}
                                />
                                {appliedPromo && (
                                    <button 
                                        onClick={() => { setAppliedPromo(null); setPromoCode(''); }}
                                        className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                                    >
                                        <X size={18} />
                                    </button>
                                )}
                            </div>
                            <Button 
                                onClick={handleApplyPromo} 
                                disabled={!promoCode || isValidatingPromo || !!appliedPromo}
                                className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20"
                            >
                                {isValidatingPromo ? <Loader2 className="size-4 animate-spin" /> : (appliedPromo ? <CheckCircle2 className="size-4" /> : 'Apply')}
                            </Button>
                        </div>
                        
                        {appliedPromo && (
                            <div className="px-4 py-3 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center gap-3 animate-in slide-in-from-top-2 duration-500">
                                <Sparkles className="size-4 text-green-500" />
                                <p className="text-[10px] font-black text-green-600 uppercase tracking-widest">
                                    Manifest synchronized: ₣{appliedPromo.discountAmount.toLocaleString()} discount authorized.
                                </p>
                            </div>
                        )}
                    </section>

                    {/* Bus boarding station */}
                    {serviceType === 'Bus' && searchParams.get('stationName') && (
                        <section className="space-y-4 animate-in slide-in-from-top-2 duration-700">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Boarding Station</h3>
                            <div className="rounded-[2.5rem] bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 p-6 flex items-start gap-5">
                                <div className="size-12 rounded-2xl bg-primary/15 flex items-center justify-center text-primary shrink-0 border border-primary/20">
                                    <Building2 size={22} />
                                </div>
                                <div className="space-y-1 min-w-0">
                                    <p className="text-base font-black uppercase tracking-tighter text-foreground leading-tight">{searchParams.get('stationName')}</p>
                                    {searchParams.get('stationLocation') && (
                                        <div className="flex items-center gap-1.5 mt-1">
                                            <MapPin size={11} className="text-primary shrink-0" />
                                            <p className="text-xs text-muted-foreground font-bold">{searchParams.get('stationLocation')}</p>
                                        </div>
                                    )}
                                    <p className="text-[10px] font-black text-primary uppercase tracking-widest mt-2 opacity-70">Present your ticket at this location</p>
                                </div>
                            </div>
                        </section>
                    )}

                    {pricingLoading && serviceType !== 'Bus' && (
                        <div className="rounded-2xl border border-border/50 bg-secondary/30 px-5 py-4 text-xs text-muted-foreground">
                            Verifying the current Platform Fee…
                        </div>
                    )}
                    {pricingError && serviceType !== 'Bus' && (
                        <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 px-5 py-4 text-xs text-destructive">
                            Pricing could not be verified. Payment is disabled until the server returns a valid quote.
                        </div>
                    )}

                    {/* Bus booking fee notice */}
                    {serviceType === 'Bus' && busBookingFee > 0 && (
                        <div className="flex items-start gap-3 px-5 py-4 rounded-2xl bg-primary/5 border border-primary/20">
                            <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                                <Bus className="size-4 text-primary" />
                            </div>
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-0.5">Booking Fee Notice</p>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed">
                                    A non-refundable platform fee of <span className="font-black text-foreground">₣500 × {seatCount} seat{seatCount !== 1 ? 's' : ''} = ₣{busBookingFee.toLocaleString()}</span> is included in your total. This covers seat reservation processing.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Bus passenger details */}
                    {serviceType === 'Bus' && (
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Passenger Details</h3>
                            <div className="rounded-[2.5rem] bg-card p-8 border border-border/50 space-y-4">
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Full Name *</Label>
                                    <Input
                                        value={passengerName}
                                        onChange={(e) => { setPassengerName(e.target.value); if (fieldErrors.passengerName) setFieldErrors(prev => ({ ...prev, passengerName: '' })); }}
                                        placeholder="Passenger full name"
                                        required
                                        className={cn("h-14 rounded-2xl bg-secondary/50 border-none font-bold text-sm shadow-inner", fieldErrors.passengerName && "ring-2 ring-destructive/60")}
                                    />
                                    {fieldErrors.passengerName && (
                                        <p className="text-[11px] font-bold text-destructive px-1 animate-in slide-in-from-top-1 duration-200">{fieldErrors.passengerName}</p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Phone Number *</Label>
                                    <Input
                                        value={passengerPhone}
                                        onChange={(e) => { setPassengerPhone(e.target.value); if (fieldErrors.passengerPhone) setFieldErrors(prev => ({ ...prev, passengerPhone: '' })); }}
                                        placeholder="+237 6XX XXX XXX"
                                        required
                                        className={cn("h-14 rounded-2xl bg-secondary/50 border-none font-bold text-sm shadow-inner", fieldErrors.passengerPhone && "ring-2 ring-destructive/60")}
                                    />
                                    {fieldErrors.passengerPhone && (
                                        <p className="text-[11px] font-bold text-destructive px-1 animate-in slide-in-from-top-1 duration-200">{fieldErrors.passengerPhone}</p>
                                    )}
                                </div>
                            </div>
                        </section>
                    )}

                    <section className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Payment Protocol</h3>
                        <RadioGroup value={paymentMethod} onValueChange={(val: any) => setPaymentMethod(val)} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {paymentMethods.map(m => (
                                <Label key={m.id} className={cn(
                                    "flex flex-col items-start gap-6 p-6 rounded-[2.5rem] border-2 transition-all duration-500 cursor-pointer group relative overflow-hidden",
                                    paymentMethod === m.id ? "border-primary bg-primary/5" : "border-border/50 bg-card hover:border-primary/20",
                                    m.id === 'wallet' && !hasBalance && "opacity-40"
                                )}>
                                    <div className="flex justify-between items-start w-full relative z-10">
                                        <div className={cn("size-10 rounded-xl flex items-center justify-center transition-all duration-500", paymentMethod === m.id ? "bg-primary text-white" : "bg-secondary")}>
                                            <m.icon size={20} />
                                        </div>
                                        <RadioGroupItem value={m.id} disabled={m.id === 'wallet' && !hasBalance} />
                                    </div>
                                    <div className="space-y-1 relative z-10">
                                        <span className="text-sm font-black uppercase tracking-tighter text-foreground">{m.name}</span>
                                        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-60">{m.id === 'wallet' ? `₣${walletData?.balance?.toLocaleString() || '0.00'}` : m.id === 'momo' ? 'Mobile Money' : 'Direct Settlement'}</p>
                                    </div>
                                </Label>
                            ))}
                        </RadioGroup>

                        {paymentMethod === 'momo' && (
                            <div className="mt-8 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-8 animate-in slide-in-from-top-4 duration-700">
                                <div className="grid grid-cols-2 gap-4">
                                    <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all font-black text-xs uppercase tracking-widest", momoService === 'MTN' ? "border-primary bg-background" : "border-border/50 opacity-60")}>
                                        <input type="radio" className="sr-only" checked={momoService === 'MTN'} onChange={() => setMomoService('MTN')} />
                                        <Image src="/logos/mtn.svg" alt="MTN" width={28} height={28} /> MTN
                                    </Label>
                                    <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all font-black text-xs uppercase tracking-widest", momoService === 'ORANGE' ? "border-primary bg-background" : "border-border/50 opacity-60")}>
                                        <input type="radio" className="sr-only" checked={momoService === 'ORANGE'} onChange={() => setMomoService('ORANGE')} />
                                        <Image src="/logos/orange.svg" alt="Orange" width={28} height={28} /> Orange
                                    </Label>
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Payment Terminal Number</Label>
                                    <div className="relative group">
                                        <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        <Input
                                            className={cn("h-16 pl-12 rounded-2xl bg-background border-border/50 font-black text-2xl tracking-[0.3em]", fieldErrors.momoNumber && "ring-2 ring-destructive/60")}
                                            placeholder="6XX XXX XXX"
                                            value={momoNumber}
                                            onChange={(e) => { setMomoNumber(e.target.value); if (fieldErrors.momoNumber) setFieldErrors(prev => ({ ...prev, momoNumber: '' })); }}
                                        />
                                    </div>
                                    {fieldErrors.momoNumber && (
                                        <p className="text-[11px] font-bold text-destructive px-1 animate-in slide-in-from-top-1 duration-200">{fieldErrors.momoNumber}</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </section>
                </div>

                <div className="lg:col-span-5 space-y-8">
                    <div className="sticky top-28 space-y-8">
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Audit Summary</h3>
                            <div className="rounded-[3rem] bg-card p-10 space-y-8 border border-border/50 shadow-2xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                                <div className="space-y-4">
                                    {serviceType === 'Food' && cart.length > 0 ? (
                                        <div className="space-y-3">
                                            {cart.map(item => (
                                                <div key={item.id} className="flex justify-between items-center">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <span className="size-6 rounded-lg bg-primary/10 text-primary text-[9px] font-black flex items-center justify-center shrink-0">{item.quantity}×</span>
                                                        <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wide truncate">{item.name}</span>
                                                    </div>
                                                    <span className="font-black text-sm shrink-0 ml-2">₣{(item.price * item.quantity).toLocaleString()}</span>
                                                </div>
                                            ))}
                                            <div className="h-px bg-border/50 border-dashed" />
                                            <div className="flex justify-between items-center">
                                                <div className="flex items-center gap-3">
                                                    <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground">{getServiceIcon()}</div>
                                                    <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Items Subtotal</span>
                                                </div>
                                                <span className="font-black">₣{subtotal.toLocaleString()}</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground">{getServiceIcon()}</div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">{serviceType} Fare</span>
                                            </div>
                                            <span className="font-black">₣{subtotal.toLocaleString()}</span>
                                        </div>
                                    )}

                                    {deliveryFee > 0 && (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground"><Truck size={16}/></div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Delivery Fee</span>
                                            </div>
                                            <span className="font-black">₣{deliveryFee.toLocaleString()}</span>
                                        </div>
                                    )}

                                    {busBookingFee > 0 && (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><Bus size={16}/></div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Ticket Fee ({seatCount} × ₣200)</span>
                                            </div>
                                            <span className="font-black">₣{busBookingFee.toLocaleString()}</span>
                                        </div>
                                    )}

                                    {platformFeeAmount > 0 && serviceType !== 'Bus' && (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground"><Receipt size={16}/></div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Platform Fee ({platformFeePercent}%)</span>
                                            </div>
                                            <span className="font-black">₣{platformFeeAmount.toLocaleString()}</span>
                                        </div>
                                    )}
                                    
                                    {discount > 0 && (
                                        <div className="flex justify-between items-center text-sm text-green-500">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-green-500/10 flex items-center justify-center text-green-600"><Tag size={16}/></div>
                                                <span className="text-[10px] font-black uppercase tracking-widest">Promo Applied</span>
                                            </div>
                                            <span className="font-black">-₣{discount.toLocaleString()}</span>
                                        </div>
                                    )}

                                    <div className="h-px bg-border/50 border-dashed mt-2"></div>
                                    <div className="flex justify-between items-end">
                                        <div className="flex flex-col">
                                            <span className="text-primary font-black uppercase tracking-[0.2em] text-[10px]">Final Settlement</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">Fully Authorized</span>
                                        </div>
                                        <span className="text-4xl font-black text-foreground tracking-tighter leading-none">₣{finalPayable.toLocaleString()}</span>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <SlideToConfirmButton
                                        label={isProcessing ? 'Payment is processing…' : `Slide to authorize ₣${finalPayable.toLocaleString()}`}
                                        confirmedLabel="Payment authorization sent"
                                        onConfirm={handleProcessTotal}
                                        autoResetDelay={0}
                                        disabled={isProcessing || finalPayable <= 0 || pricingLoading || (!!pricingError) || (serviceType !== 'Bus' && !pricingQuote)}
                                        className="h-16 max-w-none"
                                    />
                                    <p className="text-center text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                                        Swipe only after checking the amount, method, and settlement details.
                                    </p>
                                </div>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        )}
      </main>
    </div>
  );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}><CheckoutFlow /></Suspense>
    )
}
