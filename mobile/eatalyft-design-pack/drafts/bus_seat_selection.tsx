// DRAFT converted from bus_seat_selection/code.html. Match reference/bus_seat_selection.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function BusSeatSelectionScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col relative pb-28 overflow-x-hidden dark:bg-dark-surface">
          <View className="relative bg-light-inverse-surface overflow-hidden dark:bg-dark-inverse-surface">
            <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrD00v2VGn6PGK0urM80VTXTcCZgTL9sJdwBBE3n-JnLZ2i43w-h2IDJSXx-tmwxj3XEmxNg9HyGas61WOD_1LyodIqC8iiJwRx_pWZmPzV0_Lqjq2KfR_gZt4zagzQftPGOCf6eQkNHrIHTStDYyn2EoLKhpeCNS-wThaHmvqVJiU0xW9d1_wDLTD2Yva2B-vgZsW_9EEqObzaXjOB8SjC32lZX1ZzSMvwx5Yhwytheoyz1gErj_qo" }} accessibilityLabel={"Express VIP coach on highway"} className="absolute inset-0 w-full h-full object-cover object-right" />
            <View className="absolute inset-0 bg-gradient-to-r from-light-inverse-surface via-light-inverse-surface/85 to-light-inverse-surface/30" />
            <View className="absolute inset-0 bg-gradient-to-t from-light-inverse-surface/95 via-transparent to-light-inverse-surface/65" />
            <View className="relative z-10 px-page-margin pt-gutter-xl pb-gutter-lg flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between gap-gutter-sm">
                <View className="flex-row flex items-center gap-gutter-sm">
                  <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Back to dashboard"} className="flex-row items-center justify-center p-gutter-xs -ml-gutter-xs">
                    <MaterialIcons name="arrow-back" size={20} className="font-body text-light-inverse-on-surface text-headline-md dark:text-dark-inverse-on-surface" />
                  </Pressable>
                  <Text className="font-label text-label-sm text-light-inverse-primary uppercase tracking-wider dark:text-dark-inverse-primary">{"Gate 04 · Express Coach"}</Text>
                </View>
                <Text className="px-gutter-md py-gutter-xs rounded-full bg-light-tertiary tabular-nums shadow-sm text-light-on-tertiary font-mono text-label-sm dark:bg-dark-tertiary dark:text-dark-on-tertiary">{"$24/seat"}</Text>
              </View>
              <View className="flex flex-col gap-gutter-sm">
                <Text className="font-headline text-headline-md text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"Lagos → Accra Express"}</Text>
                <View className="flex-row flex flex-wrap items-center gap-gutter-xs">
                  <View className="flex-row items-center gap-1.5 px-gutter-sm py-1 rounded-md bg-light-inverse-on-surface/15 dark:bg-dark-inverse-on-surface/15">
                    <MaterialIcons name="calendar-today" size={20} className="font-body text-body-md text-light-inverse-primary dark:text-dark-inverse-primary" />
                    <Text className="font-body text-body-sm text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"Mon, Dec 14"}</Text>
                  </View>
                  <View className="flex-row items-center gap-1.5 px-gutter-sm py-1 rounded-md bg-light-inverse-on-surface/15 dark:bg-dark-inverse-on-surface/15">
                    <MaterialIcons name="schedule" size={20} className="font-body text-body-md text-light-inverse-primary dark:text-dark-inverse-primary" />
                    <Text className="font-body text-body-sm text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"07:30 AM"}</Text>
                  </View>
                  <View className="flex-row items-center gap-1.5 px-gutter-sm py-1 rounded-md bg-light-inverse-on-surface/15 dark:bg-dark-inverse-on-surface/15">
                    <MaterialIcons name="airline-seat-recline-normal" size={20} className="font-body text-body-md text-light-inverse-primary dark:text-dark-inverse-primary" />
                    <Text className="font-body text-body-sm text-light-inverse-on-surface dark:text-dark-inverse-on-surface">{"32 Seats"}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
          <View className="px-page-margin pt-gutter-lg flex flex-col gap-gutter-lg">
            <View className="flex-row flex items-center justify-center gap-gutter-lg py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <View className="flex-row flex items-center gap-gutter-xs">
                <View className="w-4 h-4 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant" />
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Available"}</Text>
              </View>
              <View className="flex-row flex items-center gap-gutter-xs">
                <View className="w-4 h-4 rounded-sm bg-light-primary dark:bg-dark-primary" />
                <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"Selected"}</Text>
              </View>
              <View className="flex-row flex items-center gap-gutter-xs">
                <View className="w-4 h-4 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high" />
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Booked"}</Text>
              </View>
            </View>
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="flex-row flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"FRONT CABIN · 32 SEATS"}</Text>
                <View className="flex-row items-center gap-gutter-xs">
                  <MaterialIcons name="directions-bus" size={20} className="font-label text-light-on-surface-variant text-title-md dark:text-dark-on-surface-variant" />
                  <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Driver"}</Text>
                </View>
              </View>
              <View className="flex-row flex-wrap grid-cols-5 gap-gutter-sm items-center">
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"1A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"1B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"1"}</Text>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"1C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"1D"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"2A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-primary shadow-sm dark:bg-dark-primary">
                  <Text className="text-center text-light-on-primary font-mono text-label-sm dark:text-dark-on-primary">{"2B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"2"}</Text>
                <Pressable className="h-10 rounded-md bg-light-primary shadow-sm dark:bg-dark-primary">
                  <Text className="text-center text-light-on-primary font-mono text-label-sm dark:text-dark-on-primary">{"2C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"2D"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"3A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"3B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"3"}</Text>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"3C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"3D"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"4A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"4B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"4"}</Text>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"4C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"4D"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"5A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"5B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"5"}</Text>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"5C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"5D"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"6A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"6B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"6"}</Text>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"6C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"6D"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"7A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"7B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"7"}</Text>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"7C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"7D"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"8A"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"8B"}</Text>
                </Pressable>
                <Text className="text-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"8"}</Text>
                <Pressable className="h-10 rounded-md bg-light-surface-container-lowest border border-light-outline-variant dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Text className="text-center text-light-on-surface font-mono text-label-sm dark:text-dark-on-surface">{"8C"}</Text>
                </Pressable>
                <Pressable className="h-10 rounded-md bg-light-surface-container-high opacity-60 dark:bg-dark-surface-container-high">
                  <Text className="text-center text-light-on-surface-variant font-mono text-label-sm dark:text-dark-on-surface-variant">{"8D"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <View className="flex-row fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[358px] z-30 rounded-full bg-light-surface-container-lowest border border-light-outline-variant shadow-lg pl-gutter-lg pr-gutter-sm py-gutter-sm flex items-center justify-between gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
            <View className="flex flex-col pl-gutter-xs">
              <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Seats: 2B, 2C"}</Text>
              <Text className="tabular-nums font-mono text-title-md text-light-primary dark:text-dark-primary">{"$48.00"}</Text>
            </View>
            <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-md rounded-full bg-light-primary shadow-sm shrink-0 dark:bg-dark-primary">
              <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Confirm and Pay"}</Text>
              <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
