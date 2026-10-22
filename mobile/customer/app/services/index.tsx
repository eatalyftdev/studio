import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Linking } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { openBoxoServices } from '../../lib/boxo';
import { useAuthStore } from '../../../shared/store';
import { useLocaleStore } from '../../../shared/locale';

const WEB_URL = `${process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm'}/services`;
const MINIAPP_URL = 'https://eatalyft.cm/services/app';

const SERVICES = [
  { id: 'boxo', title: 'More services', label: 'EataLyft mini apps', description: 'eSIM, hotel stays, gift cards and more in one place.', image: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=80', route: 'boxo' },
  { id: 'bus', title: 'Bus booking', label: 'Travel', description: 'Book inter-city tickets with trusted agencies.', image: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=900&q=80', route: '/bus/' },
  { id: 'hotel', title: 'Hotel stays', label: 'Travel', description: 'Find comfortable stays and pay securely in XAF.', image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80', route: '/hotel/' },
  { id: 'handyman', title: 'Handyman', label: 'Home services', description: 'Request trusted help for repairs and maintenance.', image: 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=900&q=80', route: null },
  { id: 'care', title: 'Nanny & care', label: 'Home services', description: 'Dependable support for home and family care.', image: 'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=900&q=80', route: null },
  { id: 'agent', title: 'Agent fulfillment', label: 'Agent network', description: 'Request, assign, fulfill, and confirm without live GPS.', image: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=80', route: null },
  { id: 'payments', title: 'EataPay', label: 'Payments', description: 'Manage XAF payments through EataPay and local methods.', image: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=80', route: '/(tabs)/wallet' },
];

export default function ServicesScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const locale = useLocaleStore((s) => s.locale);
  const [activeFilter, setActiveFilter] = useState('All');
  const filters = ['All', 'EataLyft mini apps', 'Travel', 'Home services', 'Agent network', 'Payments'];
  const visible = activeFilter === 'All' ? SERVICES : SERVICES.filter(service => service.label === activeFilter);

  const openService = async (route: string | null) => {
    if (route === 'boxo') {
      try {
        await openBoxoServices(user?.uid, locale);
      } catch {
        await Linking.openURL(MINIAPP_URL);
      }
      return;
    }
    if (route) router.push(route as any);
    else Linking.openURL(WEB_URL);
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Services', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>EATALYFT CORE</Text>
          <Text style={styles.title}>One network.{"\n"}Services that fit real life.</Text>
          <Text style={styles.desc}>Travel, mini apps, home support, Agent fulfillment, and secure XAF payments in one focused experience.</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {filters.map(filter => (
            <TouchableOpacity key={filter} onPress={() => setActiveFilter(filter)} style={[styles.filter, activeFilter === filter && styles.filterActive]}>
              <Text style={[styles.filterText, activeFilter === filter && styles.filterTextActive]}>{filter}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.grid}>
          {visible.map(service => (
            <TouchableOpacity key={service.id} style={styles.card} onPress={() => openService(service.route)} activeOpacity={0.88}>
              <Image source={{ uri: service.image }} style={styles.cardImage} contentFit="cover" />
              <View style={styles.cardOverlay} />
              <View style={styles.cardContent}>
                <Text style={styles.cardLabel}>{service.label}</Text>
                <Text style={styles.cardTitle}>{service.title}</Text>
                <Text style={styles.cardDescription}>{service.description}</Text>
                <Text style={styles.cardAction}>{service.route === 'boxo' ? 'Open mini apps  ›' : service.route ? 'Open service  ›' : 'Continue on web  ›'}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl * 2, gap: Spacing.md },
  hero: { backgroundColor: '#181818', borderRadius: 28, padding: Spacing.lg, gap: 10, overflow: 'hidden' },
  eyebrow: { ...Fonts.bold, color: Colors.primary, fontSize: 10, letterSpacing: 2 },
  title: { ...Fonts.extrabold, color: Colors.white, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 },
  desc: { ...Fonts.regular, color: 'rgba(255,255,255,0.68)', fontSize: 13, lineHeight: 20, maxWidth: 320 },
  filterRow: { gap: 8, paddingVertical: 2 },
  filter: { borderWidth: 1, borderColor: '#343434', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  filterActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterText: { ...Fonts.bold, color: Colors.textSecondary, fontSize: 11 },
  filterTextActive: { color: Colors.white },
  grid: { gap: Spacing.md },
  card: { minHeight: 190, borderRadius: 24, overflow: 'hidden', backgroundColor: '#232323', position: 'relative' },
  cardImage: { ...StyleSheet.absoluteFillObject },
  cardOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },
  cardContent: { padding: Spacing.md, minHeight: 190, justifyContent: 'flex-end', gap: 5 },
  cardLabel: { ...Fonts.bold, color: Colors.primary, fontSize: 9, letterSpacing: 1.8, textTransform: 'uppercase' },
  cardTitle: { ...Fonts.extrabold, color: Colors.white, fontSize: 22 },
  cardDescription: { ...Fonts.regular, color: 'rgba(255,255,255,0.74)', fontSize: 12, lineHeight: 18, maxWidth: 290 },
  cardAction: { ...Fonts.bold, color: Colors.white, fontSize: 11, marginTop: 5 },
});
