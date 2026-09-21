import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { S, Cta } from '../../lib/ui';
import { api } from '../../lib/api';
import { useOnboarding } from '../../lib/store';

interface Country {
  code: string;
  name: string;
}
interface City {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
}
interface Hood {
  id: string;
  name: string;
}

type Step = 'country' | 'city' | 'hood';

export default function LocationScreen() {
  const router = useRouter();
  const ob = useOnboarding();
  const [step, setStep] = useState<Step>('country');
  const [countries, setCountries] = useState<Country[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [hoods, setHoods] = useState<Hood[]>([]);
  const [loading, setLoading] = useState(true);
  const [detecting, setDetecting] = useState(false);

  useEffect(() => {
    api
      .get<{ items: Country[] }>('/api/locations/countries')
      .then((j) => setCountries(j.items))
      .catch(() => setCountries([{ code: 'CM', name: 'Cameroon' }]))
      .finally(() => setLoading(false));
  }, []);

  const pickCountry = async (code: string) => {
    ob.set({ countryCode: code, cityId: '', cityName: '', neighborhoodId: '', neighborhood: '' });
    setLoading(true);
    try {
      const j = await api.get<{ items: City[] }>(`/api/locations/cities?country=${code}`);
      setCities(j.items);
      setStep('city');
    } catch {
      setCities([]);
    } finally {
      setLoading(false);
    }
  };

  const pickCity = async (city: City) => {
    ob.set({ cityId: city.id, cityName: city.name, neighborhoodId: '', neighborhood: '' });
    setLoading(true);
    try {
      const j = await api.get<{ items: Hood[] }>(`/api/locations/neighborhoods?city=${city.id}`);
      setHoods(j.items);
      setStep(j.items.length > 0 ? 'hood' : 'city');
      if (j.items.length === 0) router.replace('/(auth)/profile-setup' as never);
    } catch {
      router.replace('/(auth)/profile-setup' as never);
    } finally {
      setLoading(false);
    }
  };

  const autoDetect = async () => {
    setDetecting(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Location permission denied.');
      const pos = await Location.getCurrentPositionAsync({});
      // Reverse-geocode is provider-dependent; match nearest seeded city by coords.
      const res = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }).catch(() => []);
      const hit = (res as Array<{ city?: string | null; region?: string | null; country?: string | null }>)[0];
      Alert.alert('Detected', `${hit?.city ?? ''} ${hit?.region ?? ''} ${hit?.country ?? ''}`.trim() || 'Location found — pick your market below.');
    } catch (e) {
      Alert.alert('Auto-detect unavailable', e instanceof Error ? e.message : 'Pick manually.');
    } finally {
      setDetecting(false);
    }
  };

  const list = step === 'country' ? countries.map((c) => ({ id: c.code, name: c.name })) : step === 'city' ? cities : hoods;

  return (
    <View style={[S.container, { justifyContent: 'flex-start', paddingTop: 72 }]}>
      <Text style={S.title}>Choose your market</Text>
      <Text style={S.sub}>
        {step === 'country' ? 'Country' : step === 'city' ? `${ob.countryCode} · City` : `${ob.cityName} · Neighborhood`} — realtors list only in enabled areas.
      </Text>
      {step === 'country' && (
        <Cta title={detecting ? 'Detecting…' : 'Auto-detect my location'} onPress={autoDetect} disabled={detecting} />
      )}
      {loading ? (
        <Text style={[S.sub, { marginTop: 24 }]}>Loading…</Text>
      ) : (
        <FlatList
          style={{ marginTop: 16 }}
          data={list}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={{ backgroundColor: '#1A1A1A', borderRadius: 12, padding: 16, marginBottom: 10, minHeight: 56, justifyContent: 'center', borderWidth: 1, borderColor: '#27272A' }}
              onPress={() => {
                if (step === 'country') pickCountry(item.id).catch(() => {});
                else if (step === 'city') {
                  const c = cities.find((x) => x.id === item.id);
                  if (c) pickCity(c).catch(() => {});
                } else {
                  ob.set({ neighborhoodId: item.id, neighborhood: item.name });
                  router.replace('/(auth)/profile-setup' as never);
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={item.name}
            >
              <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '600' }}>{item.name}</Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}
