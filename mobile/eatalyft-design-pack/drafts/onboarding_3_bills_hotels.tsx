// DRAFT converted from onboarding_3_bills_hotels/code.html. Match reference/onboarding_3_bills_hotels.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function Onboarding3BillsHotelsScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-inverse-surface flex flex-col justify-between relative overflow-hidden dark:bg-dark-inverse-surface">
          <View className="absolute inset-0 z-0 overflow-hidden">
            <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrDudGMlK_53Xap_ncZ5bfTFbMRadsOlFkHdbG2gHTl8BWNdYNciFeo5GMm3rXyCHhsVAPs3ZOUJQxHochVQFPcotfIq6d8YXNc4fQnbQvykEpJIKYHvJ2_Wt27thRc8Kr4_fEIZt1zi7fcla4VAo4HamsUu8W7mSfS2kpEbF-feNmmaoHLxYNHDtmhApthoOoxTtKiCZe_5aTzMk2m1Gj0AoOcSyzsm2N9e95eo6ghaAZ8bBOXLePxBvoUSTwWzXVgqp-299Z0F" }} accessibilityLabel={"Bill payments and boutique hotel booking"} className="w-full h-full object-cover object-center" />
            <View className="absolute inset-0 bg-gradient-to-t from-light-inverse-surface via-light-inverse-surface/80 via-35% to-transparent" />
          </View>
          <View className="flex-row relative z-10 p-page-margin pt-gutter-xl flex items-center justify-between">
            <View className="flex-row flex items-center gap-gutter-xs">
              <View className="w-2 h-2 rounded-full bg-light-inverse-surface/35 dark:bg-dark-inverse-surface/35" />
              <View className="w-2 h-2 rounded-full bg-light-inverse-surface/35 dark:bg-dark-inverse-surface/35" />
              <View className="w-6 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
            </View>
            <Pressable onPress={() => router.push('/auth-email-login')} className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest/90 shadow-sm dark:bg-dark-surface-container-lowest/90">
              <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"Log In"}</Text>
            </Pressable>
          </View>
          <View className="relative z-10 mt-auto p-page-margin pb-gutter-xl flex flex-col gap-gutter-lg">
            <View className="flex flex-col items-center gap-gutter-sm">
              <Text className="text-center font-label text-label-sm text-light-inverse-primary uppercase tracking-wider dark:text-dark-inverse-primary">{"KoraPay Stays & Bills"}</Text>
              <Text className="text-center font-headline text-headline-lg-mobile text-light-inverse-on-surface text-balance dark:text-dark-inverse-on-surface">{"Bills & Hotel Stays"}</Text>
              <Text className="max-w-xs text-center font-body text-body-md text-light-inverse-on-surface text-pretty dark:text-dark-inverse-on-surface">{"Automate monthly bills with due-date alerts and earn instant cashback on verified hotel stays worldwide."}</Text>
            </View>
            <View>
              <Pressable onPress={() => router.push('/auth-signup')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Get Started"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
