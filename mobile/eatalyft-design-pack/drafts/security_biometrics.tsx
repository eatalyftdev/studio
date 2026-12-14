// DRAFT converted from security_biometrics/code.html. Match reference/security_biometrics.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function SecurityBiometricsScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl dark:bg-dark-surface">
          <View className="flex flex-col gap-section">
            <View className="flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between">
                <Pressable onPress={() => router.push('/profile')} accessibilityLabel={"Back"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
                </Pressable>
                <View className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container">
                  <MaterialIcons name="shield" size={20} className="text-light-on-secondary-container font-label text-body-sm dark:text-dark-on-secondary-container" />
                  <Text className="text-light-on-secondary-container font-label text-label-sm dark:text-dark-on-secondary-container">{"Firebase Auth Synced"}</Text>
                </View>
              </View>
              <View>
                <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Security & Biometrics"}</Text>
                <Text className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Protect your wallet with hardware-backed biometrics and Firebase passkeys."}</Text>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"BIOMETRIC UNLOCK"}</Text>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row p-gutter-lg flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                      <MaterialIcons name="face" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                    </View>
                    <View>
                      <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Face ID (iOS)"}</Text>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Instant app & transfer approval"}</Text>
                    </View>
                  </View>
                  <Pressable className="flex-row w-12 h-7 rounded-full bg-light-primary p-1 flex items-center justify-end dark:bg-dark-primary">
                    <View className="w-5 h-5 rounded-full bg-light-surface-container-lowest shadow-sm dark:bg-dark-surface-container-lowest" />
                  </Pressable>
                </View>
                <View className="flex-row p-gutter-lg flex items-center justify-between gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                      <MaterialIcons name="fingerprint" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                    </View>
                    <View>
                      <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Fingerprint (Android)"}</Text>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Expo LocalAuthentication ready"}</Text>
                    </View>
                  </View>
                  <Pressable className="flex-row w-12 h-7 rounded-full bg-light-primary p-1 flex items-center justify-end dark:bg-dark-primary">
                    <View className="w-5 h-5 rounded-full bg-light-surface-container-lowest shadow-sm dark:bg-dark-surface-container-lowest" />
                  </Pressable>
                </View>
              </View>
            </View>
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-primary p-gutter-lg shadow-sm flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-primary">
              <View className="flex-row flex items-center gap-gutter-md">
                <View className="flex-row w-11 h-11 rounded-full bg-light-primary flex items-center justify-center dark:bg-dark-primary">
                  <MaterialIcons name="face" size={20} className="font-body text-light-on-primary text-headline-md dark:text-dark-on-primary" />
                </View>
                <View>
                  <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Confirm Face ID (iOS)"}</Text>
                  <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Verify your biometric or enter your 4-digit PIN to activate."}</Text>
                </View>
              </View>
              <View className="flex flex-col gap-gutter-xs">
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"AUTHORIZATION PIN OR PASSCODE"}</Text>
                <TextInput placeholder={"••••"} defaultValue={""} secureTextEntry className="w-full px-gutter-lg py-gutter-sm rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-mono text-mono-md tracking-widest dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface" />
              </View>
              <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm">
                <Pressable onPress={() => router.push('/face-biometrics')} className="flex-row py-gutter-sm px-gutter-md rounded-lg bg-light-secondary-container items-center justify-center gap-gutter-xs dark:bg-dark-secondary-container">
                  <MaterialIcons name="center-focus-strong" size={20} className="text-light-on-secondary-container font-label text-title-md dark:text-dark-on-secondary-container" />
                  <Text className="text-light-on-secondary-container font-label text-label-sm dark:text-dark-on-secondary-container">{"Open Face Scan"}</Text>
                </Pressable>
                <Pressable className="flex-row py-gutter-sm px-gutter-md rounded-lg bg-light-primary items-center justify-center gap-gutter-xs dark:bg-dark-primary">
                  <MaterialIcons name="check-circle" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
                  <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"Verify & Save"}</Text>
                </Pressable>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"PASSWORDLESS PASSKEY"}</Text>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="flex-row flex items-start justify-between gap-gutter-sm">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-10 h-10 rounded-full bg-light-primary flex items-center justify-center dark:bg-dark-primary">
                      <MaterialIcons name="key" size={20} className="font-body text-light-on-primary text-title-md dark:text-dark-on-primary" />
                    </View>
                    <View>
                      <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Hardware Passkey"}</Text>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Synced via iCloud Keychain & Google Password Manager"}</Text>
                    </View>
                  </View>
                  <Text className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">{"Ready"}</Text>
                </View>
                <Pressable className="flex-row w-full py-gutter-sm px-gutter-md rounded-lg bg-light-secondary-container items-center justify-center gap-gutter-xs dark:bg-dark-secondary-container">
                  <MaterialIcons name="add" size={20} className="text-light-on-secondary-container font-label text-title-md dark:text-dark-on-secondary-container" />
                  <Text className="text-light-on-secondary-container font-label text-label-lg dark:text-dark-on-secondary-container">{"Register Device Passkey"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <View className="pt-gutter-lg">
            <Pressable onPress={() => router.push('/dashboard')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
              <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Finish & Open Dashboard"}</Text>
              <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
