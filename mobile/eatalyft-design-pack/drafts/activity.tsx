// DRAFT converted from activity/code.html. Match reference/activity.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function ActivityScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col relative pb-24 dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-md">
            <View>
              <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Activity"}</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Searchable transaction ledger"}</Text>
            </View>
            <Text className="tabular-nums font-mono text-mono-md text-light-primary dark:text-dark-primary">{"5 items"}</Text>
          </View>
          <View className="px-page-margin flex flex-col gap-gutter-lg">
            <View>
              <View className="flex-row w-full relative flex items-center">
                <Text className="sr-only text-light-on-surface font-body dark:text-dark-on-surface">{"Search transactions"}</Text>
                <MaterialIcons name="search" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                <TextInput placeholder={"Search merchant, contact, or ID"} defaultValue={""} className="w-full pl-10 pr-gutter-lg py-gutter-md rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-on-surface-variant font-body text-body-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:text-dark-on-surface" />
              </View>
            </View>
            <View className="flex-row flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs">
              <Pressable className="flex-row items-center justify-center px-gutter-lg py-gutter-sm rounded-full bg-light-primary dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"All"}</Text>
              </Pressable>
              <Pressable className="flex-row items-center justify-center px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-lg dark:text-dark-on-surface-variant">{"Sent"}</Text>
              </Pressable>
              <Pressable className="flex-row items-center justify-center px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-lg dark:text-dark-on-surface-variant">{"Received"}</Text>
              </Pressable>
              <Pressable className="flex-row items-center justify-center px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-lg dark:text-dark-on-surface-variant">{"Pending"}</Text>
              </Pressable>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <View className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                    <MaterialIcons name="sim-card" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                  </View>
                  <View className="flex flex-col gap-gutter-xs">
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Global eSIM 10GB"}</Text>
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Today · 09:42 AM"}</Text>
                      <Text className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm dark:bg-dark-surface-container dark:text-dark-on-surface-variant">{"Sent"}</Text>
                    </View>
                  </View>
                </View>
                <Text className="tabular-nums font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">{"-$24.00"}</Text>
              </View>
              <View className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-10 h-10 rounded-full bg-success-container flex items-center justify-center">
                    <MaterialIcons name="arrow-downward" size={20} className="font-body text-on-success-container text-title-md" />
                  </View>
                  <View className="flex flex-col gap-gutter-xs">
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Kofi Mensah"}</Text>
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Yesterday · MTN MoMo"}</Text>
                      <Text className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">{"Received"}</Text>
                    </View>
                  </View>
                </View>
                <Text className="tabular-nums font-mono text-mono-md text-success">{"+$420.00"}</Text>
              </View>
              <View className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-10 h-10 rounded-full bg-warning-container flex items-center justify-center">
                    <MaterialIcons name="schedule" size={20} className="font-body text-on-warning-container text-title-md" />
                  </View>
                  <View className="flex flex-col gap-gutter-xs">
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Nadia Diallo"}</Text>
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Dec 11 · Orange Money"}</Text>
                      <Text className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">{"Pending"}</Text>
                    </View>
                  </View>
                </View>
                <Text className="tabular-nums font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">{"-$150.00"}</Text>
              </View>
              <View className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                    <MaterialIcons name="hotel" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                  </View>
                  <View className="flex flex-col gap-gutter-xs">
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Noom Hotel Abidjan"}</Text>
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Dec 10 · EUR Wallet"}</Text>
                      <Text className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm dark:bg-dark-surface-container dark:text-dark-on-surface-variant">{"Sent"}</Text>
                    </View>
                  </View>
                </View>
                <Text className="tabular-nums font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">{"-€185.00"}</Text>
              </View>
              <View className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-10 h-10 rounded-full bg-success-container flex items-center justify-center">
                    <MaterialIcons name="real-estate-agent" size={20} className="font-body text-on-success-container text-title-md" />
                  </View>
                  <View className="flex flex-col gap-gutter-xs">
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Realtor Escrow Refund"}</Text>
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Dec 08 · USD Wallet"}</Text>
                      <Text className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">{"Received"}</Text>
                    </View>
                  </View>
                </View>
                <Text className="tabular-nums font-mono text-mono-md text-success">{"+$650.00"}</Text>
              </View>
            </View>
          </View>
          <View className="flex-row flex-wrap fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[358px] z-30 rounded-full bg-light-surface-container-lowest/80 border border-light-outline-variant shadow-lg px-gutter-sm py-gutter-sm grid-cols-5 items-center dark:bg-dark-surface-container-lowest/80 dark:border-dark-outline-variant">
            <Pressable onPress={() => router.push('/dashboard')} className="flex flex-col items-center gap-gutter-xs">
              <MaterialIcons name="home" size={20} className="font-body text-light-on-surface-variant text-headline-md dark:text-dark-on-surface-variant" />
              <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Home"}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/wallet')} className="flex flex-col items-center gap-gutter-xs">
              <MaterialIcons name="account-balance-wallet" size={20} className="font-body text-light-on-surface-variant text-headline-md dark:text-dark-on-surface-variant" />
              <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Wallet"}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/transfer-contact')} className="flex flex-col items-center gap-gutter-xs">
              <MaterialIcons name="swap-horiz" size={20} className="font-body text-light-on-surface-variant text-headline-md dark:text-dark-on-surface-variant" />
              <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Transfer"}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/activity')} className="flex flex-col items-center gap-gutter-xs">
              <MaterialIcons name="receipt-long" size={20} className="font-body text-light-primary text-headline-md dark:text-dark-primary" />
              <Text className="text-light-primary font-label text-label-sm dark:text-dark-primary">{"Activity"}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/profile')} className="flex flex-col items-center gap-gutter-xs">
              <MaterialIcons name="person" size={20} className="font-body text-light-on-surface-variant text-headline-md dark:text-dark-on-surface-variant" />
              <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Profile"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
