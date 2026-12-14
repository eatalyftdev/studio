// DRAFT converted from wallet/code.html. Match reference/wallet.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function WalletScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col relative pb-24 dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-md">
            <View>
              <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Wallet"}</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Multi-currency accounts & FX"}</Text>
            </View>
            <Pressable className="flex-row items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
              <MaterialIcons name="swap-horiz" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
              <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"Convert"}</Text>
            </Pressable>
          </View>
          <View className="px-page-margin flex flex-col gap-section">
            <View className="flex flex-col gap-gutter-sm">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Currency Cards"}</Text>
                <View className="flex-row flex items-center gap-gutter-xs">
                  <Pressable accessibilityLabel={"USD card"} className="w-5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary" />
                  <Pressable accessibilityLabel={"EUR card"} className="w-1.5 h-1.5 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
                  <Pressable accessibilityLabel={"JPY card"} className="w-1.5 h-1.5 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
                  <Pressable accessibilityLabel={"NGN card"} className="w-1.5 h-1.5 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
                </View>
              </View>
              <View className="flex-row flex gap-gutter-md overflow-x-auto pb-gutter-xs">
                <View className="min-w-[296px] rounded-xl bg-light-primary p-gutter-lg flex flex-col justify-between gap-gutter-lg shadow-sm dark:bg-dark-primary">
                  <View className="flex-row flex items-center justify-between">
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <MaterialIcons name="sim-card" size={20} className="font-body text-headline-md text-light-on-primary-container dark:text-dark-on-primary-container" />
                      <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm dark:bg-dark-primary-container dark:text-dark-on-primary-container">{"USD · Primary"}</Text>
                    </View>
                    <MaterialIcons name="contactless" size={20} className="font-body text-headline-md text-light-on-primary/80 dark:text-dark-on-primary/80" />
                  </View>
                  <View>
                    <Text className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">{"US Dollar Balance"}</Text>
                    <Text className="tabular-nums font-mono text-headline-lg-mobile text-light-on-primary dark:text-dark-on-primary">{"$12,480.50"}</Text>
                  </View>
                  <Text className="flex-row flex items-center justify-between pt-gutter-xs border-t border-light-on-primary/15 font-body text-light-on-primary dark:border-dark-on-primary/15 dark:text-dark-on-primary">{"•••• 4829 VISA"}</Text>
                </View>
                <View className="min-w-[296px] rounded-xl bg-light-inverse-surface p-gutter-lg flex flex-col justify-between gap-gutter-lg shadow-sm dark:bg-dark-inverse-surface">
                  <View className="flex-row flex items-center justify-between">
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <MaterialIcons name="sim-card" size={20} className="font-body text-headline-md text-light-inverse-primary dark:text-dark-inverse-primary" />
                      <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-highest/15 text-light-inverse-on-surface font-label text-label-sm dark:bg-dark-surface-container-highest/15 dark:text-dark-inverse-on-surface">{"EUR · SEPA"}</Text>
                    </View>
                    <MaterialIcons name="contactless" size={20} className="font-body text-headline-md text-light-inverse-on-surface/80 dark:text-dark-inverse-on-surface/80" />
                  </View>
                  <View>
                    <Text className="font-body text-body-sm text-light-inverse-on-surface/75 dark:text-dark-inverse-on-surface/75">{"Euro Balance"}</Text>
                    <Text className="tabular-nums font-mono text-headline-lg-mobile text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"€3,240.00"}</Text>
                  </View>
                  <Text className="flex-row flex items-center justify-between pt-gutter-xs border-t border-light-inverse-on-surface/15 font-body text-light-inverse-on-surface dark:border-dark-inverse-on-surface/15 dark:text-dark-inverse-on-surface">{"•••• 7310 VISA"}</Text>
                </View>
                <View className="min-w-[296px] rounded-xl bg-light-tertiary p-gutter-lg flex flex-col justify-between gap-gutter-lg shadow-sm dark:bg-dark-tertiary">
                  <View className="flex-row flex items-center justify-between">
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <MaterialIcons name="sim-card" size={20} className="font-body text-headline-md text-light-on-tertiary-container dark:text-dark-on-tertiary-container" />
                      <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-tertiary-container text-light-on-tertiary-container font-label text-label-sm dark:bg-dark-tertiary-container dark:text-dark-on-tertiary-container">{"JPY · FX"}</Text>
                    </View>
                    <MaterialIcons name="contactless" size={20} className="font-body text-headline-md text-light-on-tertiary/80 dark:text-dark-on-tertiary/80" />
                  </View>
                  <View>
                    <Text className="font-body text-body-sm text-light-on-tertiary-container dark:text-dark-on-tertiary-container">{"Japanese Yen Balance"}</Text>
                    <Text className="tabular-nums font-mono text-headline-lg-mobile text-light-on-tertiary dark:text-dark-on-tertiary">{"¥1,850,000"}</Text>
                  </View>
                  <Text className="flex-row flex items-center justify-between pt-gutter-xs border-t border-light-on-tertiary/15 font-body text-light-on-tertiary dark:border-dark-on-tertiary/15 dark:text-dark-on-tertiary">{"•••• 9042 VISA"}</Text>
                </View>
                <View className="min-w-[296px] rounded-xl bg-light-secondary p-gutter-lg flex flex-col justify-between gap-gutter-lg shadow-sm dark:bg-dark-secondary">
                  <View className="flex-row flex items-center justify-between">
                    <View className="flex-row flex items-center gap-gutter-sm">
                      <MaterialIcons name="sim-card" size={20} className="font-body text-headline-md text-light-secondary-container dark:text-dark-secondary-container" />
                      <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{"NGN · Local"}</Text>
                    </View>
                    <MaterialIcons name="contactless" size={20} className="font-body text-headline-md text-light-on-secondary/80 dark:text-dark-on-secondary/80" />
                  </View>
                  <View>
                    <Text className="font-body text-body-sm text-light-secondary-container dark:text-dark-secondary-container">{"Nigerian Naira Balance"}</Text>
                    <Text className="tabular-nums font-mono text-headline-lg-mobile text-light-on-secondary dark:text-dark-on-secondary">{"₦1,840,000"}</Text>
                  </View>
                  <Text className="flex-row flex items-center justify-between pt-gutter-xs border-t border-light-on-secondary/15 font-body text-light-on-secondary dark:border-dark-on-secondary/15 dark:text-dark-on-secondary">{"•••• 1184 VISA"}</Text>
                </View>
              </View>
            </View>
            <View className="flex-row flex-wrap grid-cols-2 gap-gutter-md">
              <Pressable className="flex-row rounded-xl bg-light-primary p-gutter-lg flex items-center justify-center gap-gutter-sm shadow-sm dark:bg-dark-primary">
                <MaterialIcons name="add-circle" size={20} className="font-body text-light-on-primary text-headline-md dark:text-dark-on-primary" />
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Top Up"}</Text>
              </Pressable>
              <Pressable className="flex-row rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex items-center justify-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-circle-up" size={20} className="font-body text-headline-md text-light-primary dark:text-dark-primary" />
                <Text className="text-light-on-surface font-label text-label-lg dark:text-dark-on-surface">{"Withdraw"}</Text>
              </Pressable>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Add Card"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Credit or Debit"}</Text>
              </View>
              <Pressable className="flex-row w-full rounded-xl bg-light-surface-container-lowest border border-dashed border-light-outline p-gutter-lg flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-11 h-11 rounded-full bg-light-secondary-container flex items-center justify-center shrink-0 dark:bg-dark-secondary-container">
                    <MaterialIcons name="add-card" size={20} className="font-body text-left text-light-on-secondary-container text-headline-md dark:text-dark-on-secondary-container" />
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Link a New Card Add Visa or Mastercard for instant funding"}</Text>
                </View>
                <Text className="px-gutter-md py-gutter-xs rounded-full bg-light-primary shrink-0 text-left text-light-on-primary font-label text-label-sm dark:bg-dark-primary dark:text-dark-on-primary">{"+ Add"}</Text>
              </Pressable>
            </View>
            <View className="flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Recent Transactions"}</Text>
                <Pressable onPress={() => router.push('/activity')}>
                  <Text className="font-label text-label-sm text-light-primary dark:text-dark-primary">{"See All"}</Text>
                </Pressable>
              </View>
              <View className="flex flex-col gap-gutter-sm">
                <Pressable onPress={() => router.push('/activity')} className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                      <MaterialIcons name="sim-card" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                    </View>
                    <View>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Global eSIM 10GB"}</Text>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Today · 09:42 AM"}</Text>
                    </View>
                  </View>
                  <Text className="tabular-nums font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">{"-$24.00"}</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/activity')} className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-10 h-10 rounded-full bg-success-container flex items-center justify-center">
                      <MaterialIcons name="arrow-downward" size={20} className="font-body text-on-success-container text-title-md" />
                    </View>
                    <View>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Kofi Mensah"}</Text>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Yesterday · MTN MoMo"}</Text>
                    </View>
                  </View>
                  <Text className="tabular-nums font-mono text-mono-md text-success">{"+$420.00"}</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/activity')} className="flex-row rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                      <MaterialIcons name="hotel" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                    </View>
                    <View>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Noom Hotel Abidjan"}</Text>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Dec 10 · EUR Wallet"}</Text>
                    </View>
                  </View>
                  <Text className="tabular-nums font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">{"-€185.00"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <View className="flex-row fixed bottom-4 left-1/2 -translate-x-1/2 z-30 items-center gap-gutter-xs rounded-full bg-light-inverse-surface border border-light-outline-variant/20 shadow-lg px-gutter-sm py-1 dark:bg-dark-inverse-surface dark:border-dark-outline-variant/20">
            <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Home"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="home" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Home"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/wallet')} accessibilityLabel={"Wallet"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest">
              <MaterialIcons name="account-balance-wallet" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-on-surface font-label text-label-sm dark:text-dark-on-surface">{"Wallet"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/activity')} accessibilityLabel={"Activity"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="receipt-long" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Activity"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/profile')} accessibilityLabel={"Profile"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="person" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Profile"}</Text>
              )}
            </Pressable>
          </View>
        </View>
        {false && ( // hidden state in the design: wire to real state
        <View className="flex-row fixed inset-0 z-50 bg-light-inverse-surface/60 flex items-end sm:items-center justify-center p-page-margin dark:bg-dark-inverse-surface/60">
          <View className="w-full max-w-[358px] rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-lg flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
            <View className="flex-row flex items-center justify-between gap-gutter-sm">
              <View>
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Top Up Wallet"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Choose a funding method below"}</Text>
              </View>
              <Pressable accessibilityLabel={"Close payment portal"} className="flex-row w-9 h-9 rounded-full bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                <MaterialIcons name="close" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              </Pressable>
            </View>
            <View className="flex flex-col gap-gutter-xs">
              <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"AMOUNT (USD)"}</Text>
              <TextInput placeholder={""} defaultValue={"500.00"} className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface" />
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <Text className="font-label text-label-sm text-light-on-surface-variant uppercase dark:text-dark-on-surface-variant">{"Select Method"}</Text>
              <Pressable className="flex-row portal-method-btn w-full rounded-lg border-2 border-light-primary bg-light-surface-container-low p-gutter-md flex items-center justify-between gap-gutter-sm dark:border-dark-primary dark:bg-dark-surface-container-low">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-9 h-9 rounded-full bg-warning-container flex items-center justify-center shrink-0">
                    <MaterialIcons name="smartphone" size={20} className="font-body text-left text-on-warning-container text-title-md" />
                  </View>
                  <View>
                    <Text className="text-left font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Mobile Money / Orange Money"}</Text>
                    <Text className="text-left font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Instant · MTN MoMo & Orange"}</Text>
                  </View>
                </View>
                <MaterialIcons name="check-circle" size={20} className="font-body text-left text-title-md text-light-primary dark:text-dark-primary" />
              </Pressable>
              <Pressable className="flex-row portal-method-btn w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex items-center justify-between gap-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-9 h-9 rounded-full bg-light-secondary-container flex items-center justify-center shrink-0 dark:bg-dark-secondary-container">
                    <MaterialIcons name="account-balance" size={20} className="font-body text-left text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                  </View>
                  <View>
                    <Text className="text-left font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Bank Transfer"}</Text>
                    <Text className="text-left font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Linked bank account · 1–2 mins"}</Text>
                  </View>
                </View>
                <MaterialIcons name="radio-button-unchecked" size={20} className="font-body text-left text-title-md text-light-outline-variant dark:text-dark-outline-variant" />
              </Pressable>
              <Pressable className="flex-row portal-method-btn w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex items-center justify-between gap-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-9 h-9 rounded-full bg-light-primary-container flex items-center justify-center shrink-0 dark:bg-dark-primary-container">
                    <MaterialIcons name="credit-card" size={20} className="font-body text-left text-light-on-primary-container text-title-md dark:text-dark-on-primary-container" />
                  </View>
                  <View>
                    <Text className="text-left font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Visa Card"}</Text>
                    <Text className="text-left font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Card ending •••• 4829"}</Text>
                  </View>
                </View>
                <MaterialIcons name="radio-button-unchecked" size={20} className="font-body text-left text-title-md text-light-outline-variant dark:text-dark-outline-variant" />
              </Pressable>
            </View>
            <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary items-center justify-center gap-gutter-sm shadow-sm dark:bg-dark-primary">
              <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Confirm Top Up"}</Text>
              <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
            </Pressable>
          </View>
        </View>
        )}
        {false && ( // hidden state in the design: wire to real state
        <View className="flex-row fixed inset-0 z-50 bg-light-inverse-surface/60 flex items-end sm:items-center justify-center p-page-margin dark:bg-dark-inverse-surface/60">
          <View className="w-full max-w-[358px] rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-lg flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
            <View className="flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between gap-gutter-sm">
                <View>
                  <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Add New Card"}</Text>
                  <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Enter your credit or debit card details"}</Text>
                </View>
                <Pressable accessibilityLabel={"Close add card modal"} className="flex-row w-9 h-9 rounded-full bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                  <MaterialIcons name="close" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                </Pressable>
              </View>
              <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm">
                <Pressable className="flex-row card-type-btn rounded-lg border-2 border-light-primary bg-light-surface-container-low py-gutter-sm px-gutter-md flex items-center justify-center gap-gutter-xs dark:border-dark-primary dark:bg-dark-surface-container-low">
                  <MaterialIcons name="credit-card" size={20} className="font-label text-title-md text-light-primary dark:text-dark-primary" />
                  <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Debit Card"}</Text>
                </Pressable>
                <Pressable className="flex-row card-type-btn rounded-lg border border-light-outline-variant bg-light-surface-container-lowest py-gutter-sm px-gutter-md flex items-center justify-center gap-gutter-xs dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
                  <MaterialIcons name="payments" size={20} className="font-label text-light-on-surface-variant text-title-md dark:text-dark-on-surface-variant" />
                  <Text className="font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Credit Card"}</Text>
                </Pressable>
              </View>
              <View className="flex flex-col gap-gutter-sm">
                <View className="flex flex-col gap-gutter-xs">
                  <Text className="font-label text-label-sm text-light-on-surface-variant uppercase dark:text-dark-on-surface-variant">{"Cardholder Name"}</Text>
                  <TextInput placeholder={"Amara Okafor"} defaultValue={"Amara Okafor"} className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface" />
                </View>
                <View className="flex flex-col gap-gutter-xs">
                  <Text className="font-label text-label-sm text-light-on-surface-variant uppercase dark:text-dark-on-surface-variant">{"Card Number"}</Text>
                  <TextInput placeholder={"4532 8910 2341 5678"} defaultValue={""} className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface" />
                </View>
                <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm">
                  <View className="flex flex-col gap-gutter-xs">
                    <Text className="font-label text-label-sm text-light-on-surface-variant uppercase dark:text-dark-on-surface-variant">{"Expiry Date"}</Text>
                    <TextInput placeholder={"MM/YY"} defaultValue={""} className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface" />
                  </View>
                  <View className="flex flex-col gap-gutter-xs">
                    <Text className="font-label text-label-sm text-light-on-surface-variant uppercase dark:text-dark-on-surface-variant">{"CVV / CVC"}</Text>
                    <TextInput placeholder={"•••"} defaultValue={""} secureTextEntry className="w-full px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface" />
                  </View>
                </View>
              </View>
              <Pressable className="flex-row w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary items-center justify-center gap-gutter-sm shadow-sm dark:bg-dark-primary">
                <MaterialIcons name="add-card" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Add Card"}</Text>
              </Pressable>
            </View>
            {false && ( // hidden state in the design: wire to real state
            <View className="py-gutter-lg flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center gap-gutter-sm">
                <MaterialIcons name="help-outline" size={20} className="font-body text-headline-lg-mobile text-light-primary dark:text-dark-primary" />
                <View>
                  <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Processing"}</Text>
                  <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Verifying and linking your card securely"}</Text>
                </View>
              </View>
              <View className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden dark:bg-dark-surface-container">
                <View className="h-full rounded-full bg-light-primary dark:bg-dark-primary" />
              </View>
            </View>
            )}
            {false && ( // hidden state in the design: wire to real state
            <View className="py-gutter-md flex flex-col items-center gap-gutter-md">
              <View className="flex-row w-14 h-14 rounded-full bg-success-container flex items-center justify-center">
                <MaterialIcons name="check-circle" size={20} className="font-body text-center text-on-success-container text-headline-lg" />
              </View>
              <View className="flex flex-col gap-gutter-xs">
                <Text className="text-center font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Card Added Successfully"}</Text>
                <Text className="text-center font-body text-body-sm text-light-on-surface-variant text-pretty dark:text-dark-on-surface-variant">{"Your card has been verified and linked to your KoraPay wallet for instant top-ups."}</Text>
              </View>
              <Pressable className="flex-row w-full py-gutter-md px-gutter-lg rounded-lg bg-light-primary items-center justify-center gap-gutter-sm shadow-sm dark:bg-dark-primary">
                <Text className="text-center text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Done"}</Text>
              </Pressable>
            </View>
            )}
          </View>
        </View>
        )}
      </View>
    </ScrollView>
  );
}
