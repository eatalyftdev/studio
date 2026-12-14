// DRAFT converted from profile/code.html. Match reference/profile.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function ProfileScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col relative pb-28 dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-md">
            <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Back to dashboard"} className="flex-row items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <MaterialIcons name="chevron-left" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
            </Pressable>
            <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Settings"}</Text>
            <View className="w-10 h-10" />
          </View>
          <View className="px-page-margin flex flex-col gap-gutter-lg">
            <View className="flex flex-col gap-gutter-sm">
              <Text className="px-gutter-xs font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"General"}</Text>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Pressable className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="notifications" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Notifications"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
                <Pressable className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="light-mode" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Appearance"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
                <Pressable className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="language" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Language"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <Text className="px-gutter-xs font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Security"}</Text>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="face" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Face ID"}</Text>
                  </View>
                  <Pressable accessibilityLabel={"Toggle Face ID"} className="flex-row w-12 h-7 rounded-full bg-success p-1 flex items-center justify-end">
                    <View className="w-5 h-5 rounded-full bg-on-success shadow-sm" />
                  </Pressable>
                </View>
                <Pressable onPress={() => router.push('/security-settings')} className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="devices" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Linked Devices"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
                <Pressable onPress={() => router.push('/pin-setup')} className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="password" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Passcode"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
                <Pressable onPress={() => router.push('/security-settings')} className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="verified-user" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Transaction Confirmation"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
                <Pressable onPress={() => router.push('/face-biometrics')} className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="fingerprint" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Biometrics"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <Text className="px-gutter-xs font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Payments & Transfers"}</Text>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Pressable onPress={() => router.push('/transfer-contact')} className="flex-row px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-9 h-9 rounded-lg bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                      <MaterialIcons name="arrow-upward" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                    </View>
                    <Text className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{"Faster Payments System"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} className="font-body text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" />
                </Pressable>
              </View>
            </View>
            <View className="pt-gutter-xs">
              <Pressable className="flex-row w-full items-center justify-center gap-gutter-sm py-gutter-md px-gutter-lg rounded-xl bg-light-error-container border border-light-error/20 dark:bg-dark-error-container dark:border-dark-error/20">
                <MaterialIcons name="delete-forever" size={20} className="text-light-on-error-container font-label text-title-md dark:text-dark-on-error-container" />
                <Text className="text-light-on-error-container font-label text-label-lg dark:text-dark-on-error-container">{"Delete Account"}</Text>
              </Pressable>
            </View>
          </View>
          {false && ( // hidden state in the design: wire to real state
          <View className="flex-row fixed inset-0 z-50 bg-light-inverse-surface/60 flex items-center justify-center p-page-margin dark:bg-dark-inverse-surface/60">
            <View className="w-full max-w-[340px] rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-lg flex flex-col gap-gutter-lg dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="flex flex-col items-center gap-gutter-sm">
                <View className="flex-row w-12 h-12 rounded-full bg-light-error-container flex items-center justify-center dark:bg-dark-error-container">
                  <MaterialIcons name="warning" size={20} className="font-body text-center text-light-error text-headline-md dark:text-dark-error" />
                </View>
                <Text className="text-center font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Delete Account?"}</Text>
                <Text className="text-center font-body text-body-sm text-light-on-surface-variant text-pretty dark:text-dark-on-surface-variant">{"This permanently removes your KoraPay wallet, virtual cards, and transaction history. This action cannot be undone."}</Text>
              </View>
              <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm">
                <Pressable className="py-gutter-sm px-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <Text className="text-light-on-surface font-label text-label-lg dark:text-dark-on-surface">{"Cancel"}</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/auth-login')} className="py-gutter-sm px-gutter-md rounded-lg bg-light-error dark:bg-dark-error">
                  <Text className="text-light-on-error font-label text-label-lg text-center dark:text-dark-on-error">{"Delete"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
          )}
          <View className="flex-row fixed bottom-4 left-1/2 -translate-x-1/2 z-30 items-center gap-gutter-xs rounded-full bg-light-inverse-surface border border-light-outline-variant/20 shadow-lg px-gutter-sm py-1 dark:bg-dark-inverse-surface dark:border-dark-outline-variant/20">
            <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Home"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="home" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Home"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/wallet')} accessibilityLabel={"Wallet"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="account-balance-wallet" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Wallet"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/activity')} accessibilityLabel={"Activity"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="receipt-long" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Activity"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/profile')} accessibilityLabel={"Profile"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest">
              <MaterialIcons name="person" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-on-surface font-label text-label-sm dark:text-dark-on-surface">{"Profile"}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
