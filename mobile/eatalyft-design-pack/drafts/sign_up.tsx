// DRAFT converted from sign_up/code.html. Match reference/sign_up.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function SignUpScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl dark:bg-dark-surface">
          <View className="flex flex-col gap-section">
            <View className="flex flex-col gap-gutter-md">
              <Pressable onPress={() => router.push('/onboarding-bills-hotels')} accessibilityLabel={"Back to onboarding"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              </Pressable>
              <View>
                <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Create Account"}</Text>
                <Text className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Start sending, paying bills, and booking in 60 seconds."}</Text>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-lg">
              <View className="flex flex-col gap-gutter-xs">
                <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Full Legal Name"}</Text>
                <TextInput placeholder={"Amara Okafor"} defaultValue={"Amara Okafor"} className="w-full px-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:text-dark-on-surface" />
              </View>
              <View className="flex flex-col gap-gutter-xs">
                <View className="flex-row flex items-center justify-between">
                  <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Email Address"}</Text>
                  <View className="flex-row items-center gap-gutter-xs">
                    <MaterialIcons name="check-circle" size={20} className="font-label text-success text-body-sm" />
                    <Text className="font-label text-label-sm text-success">{"Valid syntax"}</Text>
                  </View>
                </View>
                <TextInput placeholder={"you@domain.com"} defaultValue={"amara.okafor@korapay.io"} className="w-full px-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-success text-light-on-surface font-body text-body-md dark:bg-dark-surface-container-lowest dark:text-dark-on-surface" />
              </View>
              <View className="flex flex-col gap-gutter-xs">
                <View className="flex-row flex items-center justify-between">
                  <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Password"}</Text>
                  <Text className="font-label text-label-sm text-success">{"Strong"}</Text>
                </View>
                <View className="flex-row relative flex items-center">
                  <TextInput placeholder={""} defaultValue={"KoraPay#2026!"} secureTextEntry className="w-full pr-12 pl-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:text-dark-on-surface" />
                  <Pressable accessibilityLabel={"Toggle password visibility"} className="absolute right-3">
                    <MaterialIcons name="visibility" size={20} className="font-body text-light-on-surface-variant text-title-md dark:text-dark-on-surface-variant" />
                  </Pressable>
                </View>
                <View className="flex-row flex-wrap grid-cols-4 gap-gutter-xs pt-gutter-xs">
                  <View className="h-1.5 rounded-full bg-success" />
                  <View className="h-1.5 rounded-full bg-success" />
                  <View className="h-1.5 rounded-full bg-success" />
                  <View className="h-1.5 rounded-full bg-success" />
                </View>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Use 8+ characters with uppercase, number, and symbol."}</Text>
              </View>
              <Pressable className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm mt-gutter-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Create Account & Secure"}</Text>
                <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
              </Pressable>
            </View>
            <View className="flex-row flex items-center gap-gutter-md">
              <View className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
              <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"OR CONTINUE WITH"}</Text>
              <View className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
            </View>
            <View className="flex-row flex-wrap grid-cols-3 gap-gutter-sm items-stretch">
              <Pressable onPress={() => router.push('/dashboard')} className="flex-row flex items-center justify-center gap-gutter-xs py-gutter-md px-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                {/* TODO: port SVG with react-native-svg (see source HTML) */}
                <Text className="text-light-on-surface font-label text-label-sm dark:text-dark-on-surface">{"Google"}</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/dashboard')} className="flex-row flex items-center justify-center gap-gutter-xs py-gutter-md px-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                {/* TODO: port SVG with react-native-svg (see source HTML) */}
                <Text className="text-light-on-surface font-label text-label-sm dark:text-dark-on-surface">{"Facebook"}</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/auth-whatsapp-otp')} className="flex-row flex items-center justify-center gap-gutter-xs py-gutter-md px-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                {/* TODO: port SVG with react-native-svg (see source HTML) */}
                <Text className="text-light-on-surface font-label text-label-sm dark:text-dark-on-surface">{"WhatsApp"}</Text>
              </Pressable>
            </View>
          </View>
          <View className="pt-gutter-lg">
            <View>
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Already registered?"}</Text>
              <Pressable onPress={() => router.push('/auth-login')}>
                <Text className="text-center font-label text-label-lg text-light-primary dark:text-dark-primary">{"Sign In"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
