// DRAFT converted from otp_verified_success/code.html. Match reference/otp_verified_success.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function OtpVerifiedSuccessScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row flex items-center justify-between">
            <Pressable onPress={() => router.push('/auth-whatsapp-otp')} accessibilityLabel={"Back to OTP entry"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
            </Pressable>
            <View className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container">
              <MaterialIcons name="verified" size={20} className="text-on-success-container font-label text-body-sm" />
              <Text className="text-on-success-container font-label text-label-sm">{"WhatsApp Verified"}</Text>
            </View>
          </View>
          <View className="flex flex-col items-center gap-section my-auto py-gutter-lg">
            <View className="flex flex-col items-center gap-gutter-sm">
              <View className="flex-row w-16 h-16 rounded-full bg-success-container flex items-center justify-center shadow-sm">
                <MaterialIcons name="check-circle" size={20} className="font-body text-center text-on-success-container text-display-lg-mobile" />
              </View>
              <Text className="text-center font-headline text-headline-lg-mobile text-light-on-surface text-balance dark:text-dark-on-surface">{"Phone Number Verified"}</Text>
              <Text className="text-center font-body text-body-md text-light-on-surface-variant text-pretty dark:text-dark-on-surface-variant">{"Your 6-digit WhatsApp code for +234 803 412 8890 has been confirmed."}</Text>
            </View>
            <View className="w-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="flex-row flex-wrap grid-cols-6 gap-gutter-sm justify-items-center">
                <View className="flex-row w-11 h-11 rounded-full bg-success-container flex items-center justify-center">
                  <MaterialIcons name="check" size={20} className="font-body text-center text-on-success-container text-title-md" />
                </View>
                <View className="flex-row w-11 h-11 rounded-full bg-success-container flex items-center justify-center">
                  <MaterialIcons name="check" size={20} className="font-body text-center text-on-success-container text-title-md" />
                </View>
                <View className="flex-row w-11 h-11 rounded-full bg-success-container flex items-center justify-center">
                  <MaterialIcons name="check" size={20} className="font-body text-center text-on-success-container text-title-md" />
                </View>
                <View className="flex-row w-11 h-11 rounded-full bg-success-container flex items-center justify-center">
                  <MaterialIcons name="check" size={20} className="font-body text-center text-on-success-container text-title-md" />
                </View>
                <View className="flex-row w-11 h-11 rounded-full bg-success-container flex items-center justify-center">
                  <MaterialIcons name="check" size={20} className="font-body text-center text-on-success-container text-title-md" />
                </View>
                <View className="flex-row w-11 h-11 rounded-full bg-success-container flex items-center justify-center">
                  <MaterialIcons name="check" size={20} className="font-body text-center text-on-success-container text-title-md" />
                </View>
              </View>
              <View className="flex-row flex items-center justify-center gap-gutter-xs pt-gutter-xs">
                <MaterialIcons name="lock" size={20} className="font-body text-center text-title-md text-success" />
                <Text className="text-center font-label text-label-sm text-success">{"All 6 digits matched · Session secured"}</Text>
              </View>
            </View>
          </View>
          <View className="flex flex-col gap-gutter-sm">
            <Pressable onPress={() => router.push('/dashboard')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
              <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Access Your Account"}</Text>
              <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
