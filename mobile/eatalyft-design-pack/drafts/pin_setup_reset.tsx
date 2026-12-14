// DRAFT converted from pin_setup_reset/code.html. Match reference/pin_setup_reset.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function PinSetupResetScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl relative overflow-hidden dark:bg-dark-surface">
          <View className="fixed inset-0 max-w-[390px] mx-auto bg-light-primary flex flex-col items-center justify-center gap-gutter-sm z-40 dark:bg-dark-primary">
            <MaterialIcons name="shield" size={20} className="font-body text-light-on-primary text-display-lg dark:text-dark-on-primary" />
            <Text className="text-light-on-primary font-headline text-headline-md dark:text-dark-on-primary">{"Securing Vault..."}</Text>
          </View>
          <View className="flex flex-col gap-gutter-lg">
            <View className="flex-row flex items-center justify-between">
              <Pressable onPress={() => router.push('/profile')} accessibilityLabel={"Back to profile"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              </Pressable>
              <View className="flex-row rounded-full bg-light-surface-container-low p-1 border border-light-outline-variant dark:bg-dark-surface-container-low dark:border-dark-outline-variant">
                <Pressable className="px-gutter-md py-gutter-xs rounded-full bg-light-primary dark:bg-dark-primary">
                  <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"Setup PIN"}</Text>
                </Pressable>
                <Pressable className="px-gutter-md py-gutter-xs rounded-full">
                  <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Reset PIN"}</Text>
                </Pressable>
              </View>
            </View>
            <View className="flex flex-col items-center gap-gutter-xs">
              <View className="flex-row w-12 h-12 rounded-full bg-light-secondary-container flex items-center justify-center mb-gutter-xs dark:bg-dark-secondary-container">
                <MaterialIcons name="lock" size={20} className="font-body text-center text-light-on-secondary-container text-headline-md dark:text-dark-on-secondary-container" />
              </View>
              <Text className="text-center font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Set Transaction PIN"}</Text>
              <Text className="text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Enter a 4-digit PIN to authorize transfers and bill payments."}</Text>
            </View>
          </View>
          <View className="flex flex-col items-center gap-gutter-xl my-auto py-gutter-lg">
            <View className="flex-row flex items-center justify-center gap-gutter-lg">
              <View className="w-4 h-4 rounded-full bg-light-primary dark:bg-dark-primary" />
              <View className="w-4 h-4 rounded-full bg-light-primary dark:bg-dark-primary" />
              <View className="w-4 h-4 rounded-full bg-light-surface-container-high border border-light-outline-variant dark:bg-dark-surface-container-high dark:border-dark-outline-variant" />
              <View className="w-4 h-4 rounded-full bg-light-surface-container-high border border-light-outline-variant dark:bg-dark-surface-container-high dark:border-dark-outline-variant" />
            </View>
            <Text className="min-h-[20px] font-label text-label-sm text-light-primary dark:text-dark-primary">{"Avoid sequential digits like 1234"}</Text>
            <View className="flex-row flex-wrap w-full max-w-[280px] grid-cols-3 gap-gutter-md">
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"1"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"2"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"3"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"4"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"5"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"6"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"7"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"8"}</Text>
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"9"}</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/face-biometrics')} accessibilityLabel={"Use Face ID instead"} className="flex-row h-14 rounded-xl bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                <MaterialIcons name="face" size={20} className="font-body text-light-primary text-headline-md dark:text-dark-primary" />
              </Pressable>
              <Pressable className="h-14 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface">{"0"}</Text>
              </Pressable>
              <Pressable accessibilityLabel={"Delete digit"} className="flex-row h-14 rounded-xl bg-light-surface-container-low flex items-center justify-center dark:bg-dark-surface-container-low">
                <MaterialIcons name="backspace" size={20} className="font-body text-light-on-surface text-headline-md dark:text-dark-on-surface" />
              </Pressable>
            </View>
          </View>
          <View>
            <Pressable onPress={() => router.push('/profile')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
              <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Save Security PIN"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
