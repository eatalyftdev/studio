// DRAFT converted from convert/code.html. Match reference/convert.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function ConvertScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-sm">
            <View className="flex-row flex items-center gap-gutter-sm">
              <Pressable onPress={() => router.push('/wallet')} accessibilityLabel={"Back to wallet"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-headline-md dark:text-dark-on-surface" />
              </Pressable>
              <View className="flex flex-col">
                <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Convert"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Instant multi-currency FX"}</Text>
              </View>
            </View>
            <View className="flex-row items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-success-container">
              <MaterialIcons name="verified" size={20} className="text-on-success-container font-label text-body-md" />
              <Text className="text-on-success-container font-label text-label-sm">{"Live Rate"}</Text>
            </View>
          </View>
          <View className="px-page-margin flex-1 flex flex-col gap-gutter-lg">
            <View className="flex flex-col">
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row flex items-center justify-between gap-gutter-sm">
                  <Text className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider dark:text-dark-on-surface-variant">{"You Send"}</Text>
                  <View className="flex-row flex items-center gap-gutter-xs">
                    <Text className="tabular-nums font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Bal: $12,480.50"}</Text>
                    <Pressable className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container">
                      <Text className="text-light-on-secondary-container font-label text-label-sm dark:text-dark-on-secondary-container">{"Max"}</Text>
                    </Pressable>
                  </View>
                </View>
                <View className="flex-row flex items-center justify-between gap-gutter-md">
                  <View className="flex-row relative items-center gap-gutter-xs rounded-lg bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm shrink-0 dark:bg-dark-surface-container-low dark:border-dark-outline-variant">
                    <Text className="flex-row w-6 h-6 rounded-full bg-light-primary items-center justify-center text-light-on-primary font-label text-label-sm dark:bg-dark-primary dark:text-dark-on-primary">{"$"}</Text>
                    <View className="bg-transparent border-0 p-0 pr-5">
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"USD"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"EUR"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"GBP"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"JPY"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"NGN"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"XAF"}</Text>
                    </View>
                  </View>
                  <View className="flex-row flex-1 flex items-center justify-end">
                    <Text className="sr-only text-light-on-surface font-body dark:text-dark-on-surface">{"Amount to convert"}</Text>
                    <TextInput placeholder={""} defaultValue={"500.00"} className="w-full text-right bg-transparent border-0 p-0 font-mono text-headline-lg-mobile text-light-on-surface tabular-nums dark:text-dark-on-surface" />
                  </View>
                </View>
                <View className="flex-row flex items-center gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                  <Pressable className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low tabular-nums dark:bg-dark-surface-container-low">
                    <Text className="text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"$100"}</Text>
                  </Pressable>
                  <Pressable className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container tabular-nums dark:bg-dark-secondary-container">
                    <Text className="text-light-on-secondary-container font-mono text-label-sm dark:text-dark-on-secondary-container">{"$500"}</Text>
                  </Pressable>
                  <Pressable className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low tabular-nums dark:bg-dark-surface-container-low">
                    <Text className="text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"$1,000"}</Text>
                  </Pressable>
                  <Pressable className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low tabular-nums dark:bg-dark-surface-container-low">
                    <Text className="text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"$2,500"}</Text>
                  </Pressable>
                </View>
              </View>
              <View className="flex-row flex justify-center -my-gutter-md z-10">
                <Pressable accessibilityLabel={"Swap source and target currencies"} className="flex-row w-11 h-11 rounded-full bg-light-primary border-4 border-light-surface shadow-sm flex items-center justify-center dark:bg-dark-primary dark:border-dark-surface">
                  <MaterialIcons name="swap-vert" size={20} className="font-body text-light-on-primary text-title-md dark:text-dark-on-primary" />
                </Pressable>
              </View>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="flex-row flex items-center justify-between gap-gutter-sm text-light-on-surface font-body dark:text-dark-on-surface">{"You Receive Bal: €3,240.00"}</Text>
                <View className="flex-row flex items-center justify-between gap-gutter-md">
                  <View className="flex-row relative items-center gap-gutter-xs rounded-lg bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm shrink-0 dark:bg-dark-surface-container-low dark:border-dark-outline-variant">
                    <Text className="flex-row w-6 h-6 rounded-full bg-light-inverse-surface items-center justify-center text-light-inverse-on-surface font-label text-label-sm dark:bg-dark-inverse-surface dark:text-dark-inverse-on-surface">{"€"}</Text>
                    <View className="bg-transparent border-0 p-0 pr-5">
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"USD"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"EUR"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"GBP"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"JPY"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"NGN"}</Text>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"XAF"}</Text>
                    </View>
                  </View>
                  <Text className="flex-1 text-light-on-surface font-body text-right dark:text-dark-on-surface">{"€458.50"}</Text>
                </View>
              </View>
            </View>
            <View className="flex-row rounded-lg bg-light-surface-container-low border border-light-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm dark:bg-dark-surface-container-low dark:border-dark-outline-variant">
              <View className="flex-row flex items-center gap-gutter-sm">
                <MaterialIcons name="currency-exchange" size={20} className="font-body text-title-md text-light-primary dark:text-dark-primary" />
                <Text className="flex flex-col text-light-on-surface font-body dark:text-dark-on-surface">{"Exchange Rate 1 USD = 0.9216 EUR"}</Text>
              </View>
              <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container shrink-0 text-light-on-secondary-container font-label text-label-sm dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{"Rate Locked"}</Text>
            </View>
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <Text className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider dark:text-dark-on-surface-variant">{"Fee & Settlement Breakdown"}</Text>
              <Text className="flex-row flex items-center justify-between gap-gutter-sm text-light-on-surface font-body dark:text-dark-on-surface">{"Amount to Convert $500.00"}</Text>
              <Text className="flex-row flex items-center justify-between gap-gutter-sm text-light-on-surface font-body dark:text-dark-on-surface">{"Service Fee (0.50%) $2.50"}</Text>
              <Text className="flex-row flex items-center justify-between gap-gutter-sm text-light-on-surface font-body dark:text-dark-on-surface">{"Net Amount Converted $497.50"}</Text>
              <View className="flex-row pt-gutter-sm mt-gutter-xs border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm dark:border-dark-outline-variant">
                <Text className="flex flex-col text-light-on-surface font-body dark:text-dark-on-surface">{"Total You Receive Instant to EUR Wallet"}</Text>
                <Text className="tabular-nums font-mono text-headline-md text-light-primary dark:text-dark-primary">{"€458.50"}</Text>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm mt-auto pt-gutter-sm">
              <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Convert Now"}</Text>
                <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
              </Pressable>
              <View className="flex-row flex items-center justify-center gap-gutter-xs">
                <MaterialIcons name="lock" size={20} className="font-body text-center text-body-md text-light-primary dark:text-dark-primary" />
                <Text className="font-body text-body-sm text-light-on-surface-variant text-center dark:text-dark-on-surface-variant">{"Zero hidden markups · Protected by KoraPay FX"}</Text>
              </View>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
