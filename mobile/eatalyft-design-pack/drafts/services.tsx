// DRAFT converted from services/code.html. Match reference/services.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function ServicesScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-md">
            <View className="flex-row flex items-center gap-gutter-sm">
              <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Back to dashboard"} className="flex-row w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center shrink-0 dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-headline-md dark:text-dark-on-surface" />
              </Pressable>
              <View>
                <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Services"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"All KoraPay offerings in one place"}</Text>
              </View>
            </View>
          </View>
          <View className="px-page-margin flex flex-col gap-section">
            <View className="flex-row flex items-center gap-gutter-xs overflow-x-auto pb-gutter-xs">
              <Pressable className="svc-chip px-gutter-md py-gutter-xs rounded-full bg-light-primary shrink-0 dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"All"}</Text>
              </Pressable>
              <Pressable className="svc-chip px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant shrink-0 dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Digital & Bills"}</Text>
              </Pressable>
              <Pressable className="svc-chip px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant shrink-0 dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Travel & Stays"}</Text>
              </Pressable>
              <Pressable className="svc-chip px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant shrink-0 dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Home & Care"}</Text>
              </Pressable>
            </View>
            <View className="svc-group flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Digital & Payments"}</Text>
                <Text className="font-label text-label-sm text-light-primary dark:text-dark-primary">{"Instant"}</Text>
              </View>
              <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm items-stretch">
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-primary flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-primary">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"eSIMs Global 5G data"}</Text>
                </Pressable>
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-secondary-container flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-secondary-container">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Bill Payments Power & internet"}</Text>
                </Pressable>
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-tertiary flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-tertiary">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Gift Cards Top brands"}</Text>
                </Pressable>
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-warning flex items-center justify-center shrink-0 shadow-sm">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Games Instant top-up"}</Text>
                </Pressable>
              </View>
            </View>
            <View className="svc-group flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Travel & Stays"}</Text>
                <Text className="font-label text-label-sm text-light-primary dark:text-dark-primary">{"Book Now"}</Text>
              </View>
              <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm items-stretch">
                <Pressable onPress={() => router.push('/bus-seat-selection')} className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-primary-container flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-primary-container">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Bus Tickets VIP & Coastal"}</Text>
                </Pressable>
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-secondary flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-secondary">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Property Listings Apartments"}</Text>
                </Pressable>
              </View>
            </View>
            <View className="svc-group flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Home & Care"}</Text>
                <Text className="font-label text-label-sm text-light-primary dark:text-dark-primary">{"Verified Pros"}</Text>
              </View>
              <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm items-stretch">
                <Pressable onPress={() => router.push('/nanny-service')} className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-success flex items-center justify-center shrink-0 shadow-sm">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Nanny Services Verified care"}</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/handyman-service')} className="flex-row h-full rounded-xl bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-inverse-surface flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-inverse-surface">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface font-body text-left dark:text-dark-on-surface">{"Handyman Home repairs"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
