// DRAFT converted from payment_confirmation_receipt/code.html. Match reference/payment_confirmation_receipt.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function PaymentConfirmationReceiptScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row flex items-center justify-between gap-gutter-sm">
            <View className="flex-row rounded-full bg-light-surface-container-low p-1 border border-light-outline-variant dark:bg-dark-surface-container-low dark:border-dark-outline-variant">
              <Pressable className="px-gutter-sm py-gutter-xs rounded-full">
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Process"}</Text>
              </Pressable>
              <Pressable className="px-gutter-sm py-gutter-xs rounded-full">
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Print"}</Text>
              </Pressable>
              <Pressable className="px-gutter-sm py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"Complete"}</Text>
              </Pressable>
            </View>
            <Pressable className="flex-row px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container items-center gap-gutter-xs dark:bg-dark-secondary-container">
              <MaterialIcons name="replay" size={20} className="text-light-on-secondary-container font-label text-body-md dark:text-dark-on-secondary-container" />
              <Text className="text-light-on-secondary-container font-label text-label-sm dark:text-dark-on-secondary-container">{"Replay"}</Text>
            </Pressable>
          </View>
          <View className="my-auto flex flex-col items-center w-full py-gutter-md">
            <View className="relative flex w-full flex-col items-center">
              <View className="relative w-full overflow-hidden rounded-xl border border-light-outline bg-light-inverse-surface p-gutter-md pb-8 shadow-lg dark:border-dark-outline dark:bg-dark-inverse-surface">
                <View className="flex-row flex h-10 items-center justify-between mb-gutter-sm">
                  <View className="flex-row flex items-center gap-gutter-xs">
                    <View className="flex-row w-6 h-6 rounded-full bg-light-primary flex items-center justify-center dark:bg-dark-primary">
                      <MaterialIcons name="bolt" size={20} className="font-body text-light-on-primary text-body-sm dark:text-dark-on-primary" />
                    </View>
                    <Text className="font-headline text-label-lg text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"KoraPay POS"}</Text>
                  </View>
                  <Pressable onPress={() => router.push('/dashboard')} className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-highest/15 border border-light-outline dark:bg-dark-surface-container-highest/15 dark:border-dark-outline">
                    <MaterialIcons name="home" size={20} className="text-light-inverse-on-surface font-label text-body-sm dark:text-dark-inverse-on-surface" />
                    <Text className="text-light-inverse-on-surface font-label text-label-sm dark:text-dark-inverse-on-surface">{"Home"}</Text>
                  </Pressable>
                </View>
                <View className="relative overflow-hidden rounded-lg border border-light-outline bg-light-on-surface p-gutter-lg shadow-inner dark:border-dark-outline dark:bg-dark-on-surface">
                  <View className="flex flex-col gap-gutter-md">
                    <View className="flex-row flex items-start justify-between gap-gutter-sm">
                      <View>
                        <Text className="font-label text-label-lg text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"Kofi Mensah"}</Text>
                        <Text className="font-body text-body-sm text-light-outline-variant dark:text-dark-outline-variant">{"MTN MoMo · Instant Payout"}</Text>
                      </View>
                      <Text className="tabular-nums font-mono text-headline-md text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"$250.00"}</Text>
                    </View>
                    <View className="flex-row flex items-center gap-gutter-sm pt-gutter-xs border-t border-light-outline/30 dark:border-dark-outline/30">
                      <MaterialIcons name="check-circle" size={20} className="font-body text-title-md text-success" />
                      <Text className="font-label text-label-sm text-light-inverse-primary dark:text-dark-inverse-primary">{"Transfer complete"}</Text>
                    </View>
                  </View>
                </View>
                <View className="absolute inset-x-6 bottom-3 h-2.5 rounded-sm bg-light-on-surface border border-light-outline/40 shadow-inner dark:bg-dark-on-surface dark:border-dark-outline/40" />
              </View>
              <View className="relative z-20 -mt-3.5 w-[88%] overflow-hidden px-gutter-xs pb-gutter-md">
                <View className="h-2 bg-light-on-surface/50 blur-sm -mb-1 dark:bg-dark-on-surface/50" />
                <View className="relative bg-light-surface-container-lowest px-gutter-lg pt-gutter-xl pb-gutter-xl shadow-md receipt-serrated dark:bg-dark-surface-container-lowest">
                  <View className="flex-row flex items-center justify-between border-b border-dashed border-light-outline-variant pb-gutter-sm mb-gutter-md dark:border-dark-outline-variant">
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Receipt"}</Text>
                    <Text className="tabular-nums font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"#KP-948210"}</Text>
                  </View>
                  <View className="flex flex-col gap-gutter-sm">
                    <View className="flex-row flex items-center justify-between">
                      <Text className="font-mono text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Recipient"}</Text>
                      <Text className="font-mono text-body-sm font-semibold text-light-on-surface dark:text-dark-on-surface">{"Kofi Mensah"}</Text>
                    </View>
                    <View className="flex-row flex items-center justify-between">
                      <Text className="font-mono text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Network"}</Text>
                      <Text className="font-mono text-body-sm text-light-on-surface dark:text-dark-on-surface">{"MTN MoMo"}</Text>
                    </View>
                    <View className="flex-row flex items-center justify-between">
                      <Text className="font-mono text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Fee"}</Text>
                      <Text className="tabular-nums font-mono text-body-sm text-success">{"$0.00"}</Text>
                    </View>
                    <View className="flex-row flex items-center justify-between">
                      <Text className="font-mono text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Date"}</Text>
                      <Text className="tabular-nums font-mono text-body-sm text-light-on-surface dark:text-dark-on-surface">{"Dec 12, 2026 · 11:46 AM"}</Text>
                    </View>
                    <View className="flex-row pt-gutter-sm mt-gutter-xs border-t border-dashed border-light-outline-variant flex items-center justify-between dark:border-dark-outline-variant">
                      <Text className="font-mono text-body-sm font-semibold text-light-on-surface dark:text-dark-on-surface">{"Total paid"}</Text>
                      <Text className="tabular-nums font-mono text-headline-md text-light-primary dark:text-dark-primary">{"$250.00"}</Text>
                    </View>
                  </View>
                  <Text className="mt-gutter-md font-mono text-center text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Thanks for transferring with KoraPay."}</Text>
                </View>
              </View>
            </View>
          </View>
          <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm pt-gutter-sm">
            <Pressable onPress={() => router.push('/activity')} className="flex-row items-center justify-center gap-gutter-xs px-gutter-md py-gutter-md rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container">
              <Text className="text-light-on-secondary-container font-label text-label-lg dark:text-dark-on-secondary-container">{"View Ledger"}</Text>
            </Pressable>
            <Pressable onPress={() => router.push('/dashboard')} className="flex-row items-center justify-center gap-gutter-xs px-gutter-md py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
              <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Done"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
