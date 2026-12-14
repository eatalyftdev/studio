// DRAFT converted from digital_bus_ticket/code.html. Match reference/digital_bus_ticket.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function DigitalBusTicketScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between gap-gutter-sm">
            <View className="flex-row flex items-center gap-gutter-sm">
              <Pressable onPress={() => router.push('/bus-seat-selection')} accessibilityLabel={"Back to seat selection"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-headline-md dark:text-dark-on-surface" />
              </Pressable>
              <View className="flex flex-col">
                <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Digital Bus Ticket"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"E-Service Boarding Pass"}</Text>
              </View>
            </View>
            <View className="flex-row items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-success-container">
              <MaterialIcons name="verified" size={20} className="text-on-success-container font-label text-body-md" />
              <Text className="text-on-success-container font-label text-label-sm">{"Confirmed"}</Text>
            </View>
          </View>
          <View className="px-page-margin flex-1 flex flex-col gap-gutter-lg">
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm overflow-hidden flex flex-col dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="p-gutter-lg flex flex-col gap-gutter-md">
                <View className="flex-row flex items-start justify-between gap-gutter-sm">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <View className="flex-row w-11 h-11 rounded-lg bg-light-primary flex items-center justify-center shrink-0 dark:bg-dark-primary">
                      <MaterialIcons name="directions-bus" size={20} className="font-body text-light-on-primary text-headline-md dark:text-dark-on-primary" />
                    </View>
                    <View className="flex flex-col">
                      <Text className="font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider dark:text-dark-on-surface-variant">{"Agency"}</Text>
                      <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Vatican Express"}</Text>
                      <View className="flex-row flex items-center gap-gutter-xs">
                        <MaterialIcons name="location-on" size={20} className="font-body text-light-primary text-body-md dark:text-dark-primary" />
                        <Text className="text-light-primary font-label text-label-sm dark:text-dark-primary">{"Mile 4 Station, Limbe"}</Text>
                      </View>
                    </View>
                  </View>
                  <Text className="px-gutter-md py-gutter-xs rounded-full bg-light-tertiary shrink-0 text-light-on-tertiary font-label text-label-sm dark:bg-dark-tertiary dark:text-dark-on-tertiary">{"VIP"}</Text>
                </View>
                <View className="flex-row flex-wrap rounded-lg bg-light-surface-container-low p-gutter-md grid-cols-[1fr_auto_1fr] items-center gap-gutter-sm dark:bg-dark-surface-container-low">
                  <Text className="flex flex-col text-light-on-surface font-body dark:text-dark-on-surface">{"From Mile 4 Limbe Park"}</Text>
                  <View className="flex-row flex items-center gap-gutter-xs">
                    <View className="w-4 h-px bg-light-outline-variant dark:bg-dark-outline-variant" />
                    <MaterialIcons name="directions-bus" size={20} className="font-body text-light-primary text-headline-md dark:text-dark-primary" />
                    <View className="w-4 h-px bg-light-outline-variant dark:bg-dark-outline-variant" />
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-right dark:text-dark-on-surface">{"To Mvan Park Yaoundé"}</Text>
                </View>
              </View>
              <View className="px-gutter-lg pb-gutter-lg flex flex-col items-center gap-gutter-sm">
                <View className="w-full rounded-xl bg-light-surface-container-low p-gutter-lg flex flex-col items-center gap-gutter-sm dark:bg-dark-surface-container-low">
                  <View className="p-gutter-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col items-center gap-gutter-xs text-light-on-surface font-body text-center dark:text-dark-on-surface">{"KRP-VTC-849201 Present QR code at Mile 4 boarding gate"}</Text>
                </View>
              </View>
              <View className="flex-row relative flex items-center">
                <View className="w-4 h-8 rounded-r-full bg-light-surface border-y border-r border-light-outline-variant -ml-px shrink-0 dark:bg-dark-surface dark:border-dark-outline-variant" />
                <View className="flex-1 border-t border-dashed border-light-outline-variant mx-gutter-sm dark:border-dark-outline-variant" />
                <View className="w-4 h-8 rounded-l-full bg-light-surface border-y border-l border-light-outline-variant -mr-px shrink-0 dark:bg-dark-surface dark:border-dark-outline-variant" />
              </View>
              <View className="p-gutter-lg flex flex-col gap-gutter-md">
                <View className="flex-row flex items-start justify-between gap-gutter-sm">
                  <Text className="flex flex-col gap-gutter-xs text-light-on-surface font-body dark:text-dark-on-surface">{"Passenger Name Chidi Nwachukwu Booked by Amara Okafor"}</Text>
                  <View className="flex-row items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container shrink-0">
                    <MaterialIcons name="person-add" size={20} className="text-on-warning-container font-label text-body-md" />
                    <Text className="text-on-warning-container font-label text-label-sm">{"Booked for Another"}</Text>
                  </View>
                </View>
                <View className="flex-row flex-wrap grid-cols-3 gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <Text className="flex flex-col gap-gutter-xs text-light-on-surface font-body dark:text-dark-on-surface">{"Trip Type VIP"}</Text>
                  <Text className="flex flex-col gap-gutter-xs text-light-on-surface font-body dark:text-dark-on-surface">{"Bus No. VTC-408"}</Text>
                  <Text className="flex flex-col gap-gutter-xs text-light-on-surface font-body text-right dark:text-dark-on-surface">{"Seat No. 2B"}</Text>
                </View>
                <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
                  <View className="flex-row flex items-center gap-gutter-sm">
                    <MaterialIcons name="calendar-today" size={20} className="font-body text-title-md text-light-primary dark:text-dark-primary" />
                    <Text className="flex flex-col text-light-on-surface font-body dark:text-dark-on-surface">{"Travel Date Mon, Dec 14, 2026"}</Text>
                  </View>
                  <View className="flex-row flex items-center justify-end gap-gutter-sm">
                    <Text className="flex flex-col text-light-on-surface font-body text-right dark:text-dark-on-surface">{"Departure 07:30 AM"}</Text>
                    <MaterialIcons name="schedule" size={20} className="font-body text-right text-title-md text-light-primary dark:text-dark-primary" />
                  </View>
                </View>
              </View>
              <View className="bg-light-primary p-gutter-lg flex flex-col gap-gutter-sm dark:bg-dark-primary">
                <Text className="font-label text-label-sm text-light-on-primary-container uppercase tracking-wider dark:text-dark-on-primary-container">{"Fare Breakdown"}</Text>
                <Text className="flex-row flex items-center justify-between gap-gutter-sm font-body text-light-on-primary dark:text-dark-on-primary">{"Base Ticket Fare (VIP) FCFA 7,500"}</Text>
                <Text className="flex-row flex items-center justify-between gap-gutter-sm font-body text-light-on-primary dark:text-dark-on-primary">{"Service Platform Fee FCFA 200"}</Text>
                <Text className="flex-row pt-gutter-sm mt-gutter-xs border-t border-light-on-primary/25 flex items-center justify-between gap-gutter-sm font-body text-light-on-primary dark:border-dark-on-primary/25 dark:text-dark-on-primary">{"Total Amount Paid FCFA 7,700"}</Text>
              </View>
            </View>
            <View className="flex-row flex items-center gap-gutter-sm">
              <Pressable onPress={() => router.push('/dashboard')} className="flex-row flex-1 items-center justify-center gap-gutter-xs py-gutter-md px-gutter-md rounded-full bg-light-surface-container-lowest border border-light-outline-variant whitespace-nowrap dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="home" size={20} className="font-label text-title-md text-light-primary dark:text-dark-primary" />
                <Text className="text-light-on-surface font-label text-label-lg dark:text-dark-on-surface">{"Back to Dashboard"}</Text>
              </Pressable>
              <Pressable accessibilityLabel={"Share digital bus ticket"} className="flex-row shrink-0 items-center justify-center gap-gutter-xs py-gutter-md px-gutter-xl rounded-full bg-light-primary shadow-sm whitespace-nowrap dark:bg-dark-primary">
                <MaterialIcons name="share" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Share"}</Text>
              </Pressable>
            </View>
            {false && ( // hidden state in the design: wire to real state
            <Text className="rounded-full bg-light-inverse-surface px-gutter-lg py-gutter-sm self-center shadow-sm text-light-inverse-on-surface font-label text-label-sm text-center dark:bg-dark-inverse-surface dark:text-dark-inverse-on-surface">{"Ticket details copied for sharing"}</Text>
            )}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
