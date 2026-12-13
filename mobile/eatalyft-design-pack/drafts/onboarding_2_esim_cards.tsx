// DRAFT converted from onboarding_2_esim_cards/code.html. Match reference/onboarding_2_esim_cards.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function Onboarding2EsimCardsScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-inverse-surface flex flex-col justify-between relative overflow-hidden dark:bg-dark-inverse-surface">
          <View className="absolute inset-0 z-0 overflow-hidden">
            <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrCgFxaxMZXLCk0mwAocMpUkNfKALTQ8G-DbEFXglpZb5RQDLY7cy1cJh9JhHuawTf5Vc1LTP5X9SMqt_DVa-2Nc-hGPlFTtUw_hkACkfeA7ma2CN6_0dqhDliCpCyaUoTKtaJjw94031jTGfGwiEGtiklKXhSwVfXdIe49oJF8o4Gtx_PrV2aLdbfP2ownOQm6U1VS45N8q47Ijx1cJhRkbcyLtzQZefxy36GtVUZHlwqwqNw2fK7xNjWaA0Hh9fkVRhCj1bw" }} accessibilityLabel={"Global eSIM, gift cards, and gaming integration"} className="w-full h-full object-cover object-center" />
            <View className="absolute inset-0 bg-gradient-to-t from-light-inverse-surface via-light-inverse-surface/80 via-35% to-light-inverse-surface/20" />
          </View>
          <View className="flex-row relative z-10 p-page-margin pt-gutter-xl flex items-center justify-between">
            <View className="flex-row flex items-center gap-gutter-xs">
              <View className="w-2 h-2 rounded-full bg-light-surface-container-lowest/70 dark:bg-dark-surface-container-lowest/70" />
              <View className="w-6 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
              <View className="w-2 h-2 rounded-full bg-light-surface-container-lowest/70 dark:bg-dark-surface-container-lowest/70" />
            </View>
            <Pressable onPress={() => router.push('/auth-signup')} className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest/90 shadow-sm dark:bg-dark-surface-container-lowest/90">
              <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"Skip"}</Text>
            </Pressable>
          </View>
          <View className="relative z-10 mt-auto p-page-margin pb-gutter-xl flex flex-col gap-gutter-lg">
            <View className="flex flex-col items-center gap-gutter-sm">
              <Text className="text-center font-label text-label-sm text-light-inverse-primary uppercase tracking-wider dark:text-dark-inverse-primary">{"KoraPay Digital"}</Text>
              <Text className="text-center font-headline text-headline-lg-mobile text-light-inverse-on-surface text-balance dark:text-dark-inverse-on-surface">{"eSIMs & Gift Cards"}</Text>
              <Text className="max-w-xs text-center font-body text-body-md text-light-inverse-on-surface text-pretty dark:text-dark-inverse-on-surface">{"Activate global roaming data before you land and redeem top gift cards or game credits at local rates."}</Text>
            </View>
            <View>
              <Pressable onPress={() => router.push('/onboarding-bills-hotels')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Next"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
