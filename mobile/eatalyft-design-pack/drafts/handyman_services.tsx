// DRAFT converted from handyman_services/code.html. Match reference/handyman_services.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function HandymanServicesScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col relative pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
            <View className="flex-row flex items-center gap-gutter-sm min-w-0">
              <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Back to dashboard"} className="flex-row w-10 h-10 shrink-0 rounded-full bg-light-surface-container-low items-center justify-center dark:bg-dark-surface-container-low">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              </Pressable>
              <View className="min-w-0">
                <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Handyman Pros"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Verified home repairs"}</Text>
              </View>
            </View>
            <View className="flex-row shrink-0 items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container">
              <MaterialIcons name="bolt" size={20} className="text-on-success-container font-label text-body-sm" />
              <Text className="text-on-success-container font-label text-label-sm">{"12 Active"}</Text>
            </View>
          </View>
          <View className="px-page-margin pt-gutter-lg flex flex-col gap-section">
            <View className="flex-row flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs">
              <Pressable className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary whitespace-nowrap dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"All Pros"}</Text>
              </Pressable>
              <Pressable className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant whitespace-nowrap dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Electrical"}</Text>
              </Pressable>
              <Pressable className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant whitespace-nowrap dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Plumbing"}</Text>
              </Pressable>
              <Pressable className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant whitespace-nowrap dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"AC & Appliances"}</Text>
              </Pressable>
            </View>
            <View className="flex flex-col gap-gutter-lg">
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm overflow-hidden flex flex-col dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="relative">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrDLm_RjInhy23JIKidExSzbTMmv6Txta5uY0pf83jXiyuITC-bmZjxwOzuu1nwk7_yRihyoqGYZK_Liuvjv9nXmO-Zz8EwmEsXJJpl4WR-WIm98ms6fxBQ0LYVahptmPWyROgkvEduxd4zfxaMQ1TjDLc5L05PMWhaCl0G0EPGp146AjabdMk7zBD_oeCsLpUaWqWafvDlH2kjDMXPymR91PubBuDj1TdsJTp43yQNE1RR59XKpRUJHgtw" }} accessibilityLabel={"Smart home electrical and fixture repair"} className="w-full h-36 object-cover" />
                  <View className="flex-row absolute top-3 left-3 items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container">
                    <View className="w-2 h-2 rounded-full bg-success" />
                    <Text className="text-on-success-container font-label text-label-sm">{"Available Now"}</Text>
                  </View>
                  <Text className="absolute top-3 right-3 px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest tabular-nums text-light-on-surface font-mono text-label-sm dark:bg-dark-surface-container-lowest dark:text-dark-on-surface">{"$28/hr"}</Text>
                </View>
                <View className="p-gutter-lg flex flex-col gap-gutter-md">
                  <View className="flex-row flex items-center justify-between gap-gutter-sm">
                    <View className="flex-row flex items-center gap-gutter-md">
                      <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrA2b3jPWDjoCgMDJWeAOdxFkIPwjDYSugFUW6qxwFgNs8QmgfXY0xjx-4Xy0qnCg93Ql3RKLyN3ejszjgYSaazaBLhGwp19QYFudvSS6tSHfWnkM1jFwMlck_PohAvJOxfukFUtUe2c7GLhD8bws5_j1pjitreXQjWlA6JVkqHKeWSDWOB3bqQIzGt4xPko-yB9WJAR8N353LemIk98lpYb5nLC6ipftiRSBiymsJG2F475mBGTmCEgGMrPmQ" }} accessibilityLabel={"Tunde Bakare"} className="w-12 h-12 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant" />
                      <View>
                        <View className="flex-row flex items-center gap-gutter-xs">
                          <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Tunde Bakare"}</Text>
                          <MaterialIcons name="verified" size={20} className="font-body text-body-md text-success" />
                        </View>
                        <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"4.9 ★ (142 jobs) · 15 mins away"}</Text>
                      </View>
                    </View>
                  </View>
                  <Text className="flex-row flex flex-wrap gap-gutter-xs text-light-on-surface font-body dark:text-dark-on-surface">{"Electrical Wiring Smart Locks Inverter Setup"}</Text>
                  <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row w-full items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-lg rounded-lg bg-light-primary dark:bg-dark-primary">
                    <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Book Tunde · $28/hr"}</Text>
                    <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
                  </Pressable>
                </View>
              </View>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm overflow-hidden flex flex-col dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="relative">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrAZEU_jOvPcpDcHOs9T3M-JxuQCI7Ic8T79ZA6-7UgQFMazx5bxutlAQfpAsCjm0PfRAl8seYWxmEdLglzbpXkiTsyxL3J8DWOSdWZLSznnegS7T4RQx3JtPxROTr8WDcnaRajGJLt5EI-LId4OyhstuL2LhwR_RdtC8vLEmqyuadzdlzk7AdSGFJB-u68VGqnQ0xo7_gPZWaHByjDOw7FQverYwTDCgY_rBNP-b6E3qq3ozM7kofk" }} accessibilityLabel={"Modern kitchen plumbing and appliance servicing"} className="w-full h-36 object-cover" />
                  <View className="flex-row absolute top-3 left-3 items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container">
                    <MaterialIcons name="schedule" size={20} className="text-on-warning-container font-label text-body-sm" />
                    <Text className="text-on-warning-container font-label text-label-sm">{"Next Slot 2:30 PM"}</Text>
                  </View>
                  <Text className="absolute top-3 right-3 px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest tabular-nums text-light-on-surface font-mono text-label-sm dark:bg-dark-surface-container-lowest dark:text-dark-on-surface">{"$24/hr"}</Text>
                </View>
                <View className="p-gutter-lg flex flex-col gap-gutter-md">
                  <View className="flex-row flex items-center justify-between gap-gutter-sm">
                    <View className="flex-row flex items-center gap-gutter-md">
                      <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrB-QbKiNJ5hbfgfs612_JShPV36bqNWQo_rJpftzLHNcs1YiHbL542I1GS-95csWCJ6NjHSfYsO0K4wOPb_EA8kpguZLwcF61ZOWxxNVnolOz2WzmlfpC60h_pV9VIQEIK93-l45y4UW9VzH9kmUWUTQNstPZn7XT0L8eN50pZlkv5nK6a9MAVsswCm8RwVMweDQhJoQMXsaYyJyTmFArptnpSKtTqykwiAKtCokFnZRFTQK4FMH8iMpBPzAQ" }} accessibilityLabel={"Zainab Bello"} className="w-12 h-12 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant" />
                      <View>
                        <View className="flex-row flex items-center gap-gutter-xs">
                          <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Zainab Bello"}</Text>
                          <MaterialIcons name="verified" size={20} className="font-body text-body-md text-success" />
                        </View>
                        <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"4.8 ★ (96 jobs) · 22 mins away"}</Text>
                      </View>
                    </View>
                  </View>
                  <Text className="flex-row flex flex-wrap gap-gutter-xs text-light-on-surface font-body dark:text-dark-on-surface">{"Leak Repair Water Heaters AC Servicing"}</Text>
                  <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row w-full items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-lg rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container">
                    <Text className="text-light-on-secondary-container font-label text-label-lg dark:text-dark-on-secondary-container">{"Reserve 2:30 PM · $24/hr"}</Text>
                    <MaterialIcons name="arrow-forward" size={20} className="text-light-on-secondary-container font-label text-title-md dark:text-dark-on-secondary-container" />
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
