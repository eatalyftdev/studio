// DRAFT converted from face_recognition_biometrics/code.html. Match reference/face_recognition_biometrics.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function FaceRecognitionBiometricsScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col justify-between p-page-margin pt-gutter-xl pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row flex items-center justify-between">
            <Pressable onPress={() => router.push('/security-settings')} accessibilityLabel={"Back to security settings"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
            </Pressable>
            <View className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container">
              <MaterialIcons name="verified-user" size={20} className="text-on-success-container font-label text-body-sm" />
              <Text className="text-on-success-container font-label text-label-sm">{"Hardware Enclave"}</Text>
            </View>
          </View>
          <View className="flex flex-col gap-section my-auto py-gutter-md">
            <View className="flex flex-col gap-gutter-xs">
              <Text className="text-center font-headline text-headline-lg-mobile text-light-on-surface text-balance dark:text-dark-on-surface">{"Face Recognition & Biometrics"}</Text>
              <Text className="text-center font-body text-body-md text-light-on-surface-variant text-pretty dark:text-dark-on-surface-variant">{"Center your face inside the frame for instant, encrypted transfer approvals."}</Text>
            </View>
            <View className="flex flex-col items-center gap-gutter-md">
              <View className="flex-row relative w-48 h-48 rounded-full bg-light-surface-container-lowest border-2 border-light-primary flex items-center justify-center overflow-hidden shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-primary">
                <View className="absolute inset-x-6 h-0.5 bg-light-primary dark:bg-dark-primary" />
                <View className="flex flex-col items-center gap-gutter-xs">
                  <MaterialIcons name="face" size={20} className="font-body text-display-lg text-light-primary dark:text-dark-primary" />
                  <Text className="tabular-nums font-mono text-label-sm text-light-primary dark:text-dark-primary">{"Liveness 99.4%"}</Text>
                </View>
              </View>
              <Pressable className="flex-row px-gutter-lg py-gutter-sm rounded-full bg-light-secondary-container items-center gap-gutter-xs dark:bg-dark-secondary-container">
                <MaterialIcons name="center-focus-strong" size={20} className="text-light-on-secondary-container font-label text-title-md dark:text-dark-on-secondary-container" />
                <Text className="text-light-on-secondary-container font-label text-label-sm dark:text-dark-on-secondary-container">{"Test Face Scan"}</Text>
              </Pressable>
            </View>
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="flex-row p-gutter-md flex items-center justify-between gap-gutter-md">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                    <MaterialIcons name="face" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                  </View>
                  <View>
                    <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"3D Face Recognition"}</Text>
                    <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Anti-spoof depth check enabled"}</Text>
                  </View>
                </View>
                <Text className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">{"Active"}</Text>
              </View>
              <View className="flex-row p-gutter-md flex items-center justify-between gap-gutter-md">
                <View className="flex-row flex items-center gap-gutter-md">
                  <View className="flex-row w-10 h-10 rounded-full bg-light-secondary-container flex items-center justify-center dark:bg-dark-secondary-container">
                    <MaterialIcons name="fingerprint" size={20} className="font-body text-light-on-secondary-container text-title-md dark:text-dark-on-secondary-container" />
                  </View>
                  <View>
                    <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Fingerprint Fallback"}</Text>
                    <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Use Touch ID when masked"}</Text>
                  </View>
                </View>
                <Pressable className="flex-row w-12 h-7 rounded-full bg-light-primary p-1 flex items-center justify-end dark:bg-dark-primary">
                  <View className="w-5 h-5 rounded-full bg-light-surface-container-lowest shadow-sm dark:bg-dark-surface-container-lowest" />
                </Pressable>
              </View>
            </View>
          </View>
          <View className="flex flex-col gap-gutter-sm">
            <Pressable onPress={() => router.push('/dashboard')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
              <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Confirm Biometric Profile"}</Text>
              <MaterialIcons name="check-circle" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
