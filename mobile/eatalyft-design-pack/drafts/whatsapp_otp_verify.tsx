// DRAFT converted from whatsapp_otp_verify/code.html. Match reference/whatsapp_otp_verify.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function WhatsappOtpVerifyScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl dark:bg-dark-surface">
          <View className="flex flex-col gap-section">
            <View className="flex flex-col gap-gutter-md">
              <Pressable onPress={() => router.push('/auth-signup')} accessibilityLabel={"Back to sign up"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              </Pressable>
              <View>
                <View className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container mb-gutter-sm">
                  {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  <Text className="text-on-success-container font-label text-label-sm">{"Sent via WhatsApp"}</Text>
                </View>
                <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Enter 6-Digit Code"}</Text>
                <Text className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{"We sent a verification code to +234 803 412 8890."}</Text>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-lg">
              <View className="flex-row flex-wrap grid-cols-6 gap-gutter-sm">
                <TextInput placeholder={""} defaultValue={"4"} className="otp-box h-14 text-center rounded-md bg-light-surface-container-lowest border border-light-primary font-mono text-headline-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-lowest dark:border-dark-primary dark:text-dark-on-surface" />
                <TextInput placeholder={""} defaultValue={"8"} className="otp-box h-14 text-center rounded-md bg-light-surface-container-lowest border border-light-primary font-mono text-headline-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-lowest dark:border-dark-primary dark:text-dark-on-surface" />
                <TextInput placeholder={""} defaultValue={"2"} className="otp-box h-14 text-center rounded-md bg-light-surface-container-lowest border border-light-primary font-mono text-headline-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-lowest dark:border-dark-primary dark:text-dark-on-surface" />
                <TextInput placeholder={""} defaultValue={"9"} className="otp-box h-14 text-center rounded-md bg-light-surface-container-lowest border border-light-primary font-mono text-headline-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-lowest dark:border-dark-primary dark:text-dark-on-surface" />
                <TextInput placeholder={"•"} defaultValue={""} className="otp-box h-14 text-center rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-headline-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:text-dark-on-surface" />
                <TextInput placeholder={"•"} defaultValue={""} className="otp-box h-14 text-center rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-mono text-headline-md text-light-on-surface tabular-nums dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant dark:text-dark-on-surface" />
              </View>
              <View className="flex-row flex items-center justify-between">
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Code expires in 00:42"}</Text>
                <Pressable>
                  <Text className="font-label text-label-sm text-light-primary dark:text-dark-primary">{"Resend via WhatsApp"}</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => router.push('/auth-otp-verified')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Verify & Continue"}</Text>
                <MaterialIcons name="check-circle" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
              </Pressable>
            </View>
          </View>
          <View>
            <Pressable onPress={() => router.push('/auth-signup')}>
              <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Use a different sign-up method"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
