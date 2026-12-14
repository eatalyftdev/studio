// DRAFT converted from onboarding_1_bus_travel/code.html. Match reference/onboarding_1_bus_travel.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function Onboarding1BusTravelScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-inverse-surface flex flex-col justify-between relative overflow-hidden dark:bg-dark-inverse-surface">
          <View className="absolute inset-0 z-0 overflow-hidden">
            <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrBwNvnJYxM8ZIX6T4L0TpED93glVXmnOZ22OLPDGS1CYyk7KQHyE5K9bAfmvPTBdhDw-buAK87jEmhc8I3EYsmRz-KZTQHdZg28XFlM_zzKHoNk7M7vHQavxr3k04pOgLikPGzHgqix5vuFzyR9M6zLRnO5fpVSs1Kt2HNcEh74XlgKjNvUoD0yLd_L9epBmWxDNWAc-9ltohxLbq5jkPaRrUYlw4SNk2zRXSX197-rlK4p39gFT3UobyJBuu2f" }} accessibilityLabel={"Express intercity coach driving along a winding highway toward the city"} className="w-full h-full object-cover object-center" />
            <View className="absolute inset-0 bg-gradient-to-t from-light-inverse-surface via-light-inverse-surface/80 via-35% to-transparent" />
          </View>
          <View className="flex-row relative z-10 p-page-margin pt-gutter-xl flex items-center justify-between">
            <View className="flex-row flex items-center gap-gutter-xs">
              <View className="w-6 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
              <View className="w-2 h-2 rounded-full bg-light-inverse-surface/35 dark:bg-dark-inverse-surface/35" />
              <View className="w-2 h-2 rounded-full bg-light-inverse-surface/35 dark:bg-dark-inverse-surface/35" />
            </View>
            <Pressable onPress={() => router.push('/auth-signup')} className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest/90 shadow-sm dark:bg-dark-surface-container-lowest/90">
              <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"Skip"}</Text>
            </Pressable>
          </View>
          <View className="relative z-10 mt-auto p-page-margin pb-gutter-xl flex flex-col gap-gutter-lg">
            <View className="flex flex-col items-center gap-gutter-sm">
              <Text className="text-center font-label text-label-sm text-light-inverse-primary uppercase tracking-wider dark:text-dark-inverse-primary">{"KoraPay Travel"}</Text>
              <Text className="text-center font-headline text-headline-lg-mobile text-light-inverse-on-surface text-balance dark:text-dark-inverse-on-surface">{"Welcome to KoraPay Bus"}</Text>
              <Text className="max-w-xs text-center font-body text-body-md text-light-inverse-on-surface text-pretty dark:text-dark-inverse-on-surface">{"Book intercity coach tickets in seconds and board with a single QR pass from your wallet."}</Text>
            </View>
            <View>
              <Pressable onPress={() => router.push('/onboarding-digital')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Next"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
