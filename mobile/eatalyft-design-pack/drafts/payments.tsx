// DRAFT converted from payments/code.html. Match reference/payments.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function PaymentsScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-sm">
            <View className="flex-row flex items-center gap-gutter-sm">
              <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Back to dashboard"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-headline-md dark:text-dark-on-surface" />
              </Pressable>
              <View className="flex flex-col">
                <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Payments"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Order confirmation"}</Text>
              </View>
            </View>
            <View className="flex-row items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-success-container">
              <MaterialIcons name="verified" size={20} className="text-on-success-container font-label text-body-md" />
              <Text className="text-on-success-container font-label text-label-sm">{"Confirmed"}</Text>
            </View>
          </View>
          <View className="px-page-margin flex-1 flex flex-col justify-center gap-gutter-lg">
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-sm flex flex-col items-center gap-gutter-lg dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="flex-row w-16 h-16 rounded-full bg-success-container flex items-center justify-center">
                <MaterialIcons name="check-circle" size={20} className="font-body text-center text-on-success-container text-display-lg-mobile" />
              </View>
              <View className="flex flex-col gap-gutter-xs">
                <Text className="text-center font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Payment successful!"}</Text>
                <Text className="text-center font-body text-body-md text-light-on-surface-variant text-pretty dark:text-dark-on-surface-variant">{"Your subscription has been placed. We'll send you an email with your order details."}</Text>
              </View>
              <View className="w-full rounded-lg bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm dark:bg-dark-surface-container-low">
                <Text className="flex-row flex items-center justify-between gap-gutter-sm text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Plan KoraPay Pro · Monthly"}</Text>
                <Text className="flex-row flex items-center justify-between gap-gutter-sm text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Reference #KP-499510"}</Text>
                <Text className="flex-row pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm text-light-on-surface font-body text-left dark:border-dark-outline-variant dark:text-dark-on-surface">{"Total Paid $49.95"}</Text>
              </View>
              <Pressable onPress={() => router.push('/dashboard')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-center text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Done"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
