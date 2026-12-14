// DRAFT converted from login_social_auth/code.html. Match reference/login_social_auth.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function LoginSocialAuthScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl dark:bg-dark-surface">
          <View className="flex flex-col gap-section">
            <View className="flex flex-col gap-gutter-md">
              <Pressable onPress={() => router.push('/onboarding-bills-hotels')} accessibilityLabel={"Back"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              </Pressable>
              <View>
                <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Welcome Back"}</Text>
                <Text className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Sign in with WhatsApp OTP or your social account."}</Text>
              </View>
            </View>
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="flex-row flex items-center gap-gutter-sm">
                <View className="flex-row w-9 h-9 rounded-full bg-success-container flex items-center justify-center">
                  <MaterialIcons name="sms" size={20} className="font-body text-on-success-container text-title-md" />
                </View>
                <View>
                  <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"WhatsApp Instant OTP"}</Text>
                  <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Receive a 6-digit login code on WhatsApp"}</Text>
                </View>
              </View>
              <View className="flex flex-col gap-gutter-xs">
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"MOBILE NUMBER"}</Text>
                <View className="flex-row flex items-center gap-gutter-sm">
                  <Text className="px-gutter-md py-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-md text-light-on-surface dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface">{"+234"}</Text>
                  <TextInput placeholder={"803 412 8890"} defaultValue={"803 412 8890"} className="w-full px-gutter-lg py-gutter-md rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-mono-md tabular-nums dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:text-dark-on-surface" />
                </View>
              </View>
              <Pressable onPress={() => router.push('/auth-whatsapp-otp')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Send WhatsApp Code"}</Text>
                <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
              </Pressable>
            </View>
            <View className="flex-row flex items-center gap-gutter-md">
              <View className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
              <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"OR CONTINUE WITH"}</Text>
              <View className="h-px flex-1 bg-light-outline-variant dark:bg-dark-outline-variant" />
            </View>
            <View className="flex-row flex-wrap grid-cols-2 gap-gutter-md">
              <Pressable onPress={() => router.push('/dashboard')} className="flex-row flex items-center justify-center gap-gutter-sm py-gutter-md px-gutter-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                {/* TODO: port SVG with react-native-svg (see source HTML) */}
                <Text className="text-light-on-surface font-label text-label-lg dark:text-dark-on-surface">{"Google"}</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/dashboard')} className="flex-row flex items-center justify-center gap-gutter-sm py-gutter-md px-gutter-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                {/* TODO: port SVG with react-native-svg (see source HTML) */}
                <Text className="text-light-on-surface font-label text-label-lg dark:text-dark-on-surface">{"Facebook"}</Text>
              </Pressable>
            </View>
          </View>
          <View className="pt-gutter-lg">
            <View>
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"New to KoraPay?"}</Text>
              <Pressable onPress={() => router.push('/auth-signup')}>
                <Text className="text-center font-label text-label-lg text-light-primary dark:text-dark-primary">{"Create Account"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
