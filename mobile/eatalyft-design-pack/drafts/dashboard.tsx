// DRAFT converted from dashboard/code.html. Match reference/dashboard.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function DashboardScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-background">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface dark:bg-dark-surface flex flex-col relative pb-28">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-sm flex items-center justify-end gap-gutter-sm">
            <View className="flex-row flex items-center gap-gutter-sm">
              <Pressable accessibilityLabel={"Toggle light or dark theme"} className="flex-row items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                <MaterialIcons name="dark-mode" size={20} className="font-body text-light-on-surface dark:text-dark-on-surface text-title-md" />
              </Pressable>
              <Pressable accessibilityLabel={"Notifications"} className="flex-row relative items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                <MaterialIcons name="notifications" size={20} className="font-body text-light-on-surface dark:text-dark-on-surface text-title-md" />
                <View className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-light-tertiary dark:bg-dark-tertiary" />
              </Pressable>
              <Pressable onPress={() => router.push('/profile')} accessibilityLabel={"View profile"}>
                <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrB2Nl4OhZlHTbHW0mYZbsezSvDxzC5jHpDF19AQBb2ihpx9t1UyBoOtIihB1vgUMALBHYRoaL4PUdLfVGpzQwbAmM4BfNMeMo1WlTiwrYc6H6jHHwQ4vgBYVmmfUQT6caYWvzYrnwfXMAc95Vck7qVOjij2IZdNrisb6ah5ycyjtMSTcNuMWG9OY9dJ4gSzMxqgDmS77HcLMbqa3LhIKYdXfsxME2aU2ix7ZBUH82tn5sp5YXA" }} accessibilityLabel={"Amara Okafor"} className="w-10 h-10 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant" />
              </Pressable>
            </View>
          </View>
          <View className="px-page-margin flex flex-col gap-section">
            <View className="flex flex-col gap-gutter-xs pt-gutter-xs">
              <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Hello Amara!"}</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Let's manage your multi-currency money."}</Text>
            </View>
            <View className="flex flex-col">
              <View className="flex-row rounded-t-xl bg-warning-container px-gutter-lg pt-gutter-md pb-gutter-lg flex items-center justify-between">
                <MaterialIcons name="contactless" size={20} className="font-body text-on-warning-container text-title-md" />
                <Text className="tabular-nums text-on-warning-container font-mono text-label-sm">{"•••• •••• •••• 7216"}</Text>
              </View>
              <View className="-mt-3 rounded-xl bg-light-primary dark:bg-dark-primary-container p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
                <View className="flex-row flex items-center justify-between">
                  <View className="flex-row items-center gap-gutter-xs">
                    <MaterialIcons name="credit-card" size={20} className="font-label text-light-on-primary-container dark:text-dark-on-primary-container text-title-md" />
                    <Text className="font-label text-label-sm text-light-on-primary-container dark:text-dark-on-primary-container">{"KORAPAY VIRTUAL"}</Text>
                  </View>
                  <Text className="tabular-nums font-mono text-label-sm text-light-on-primary-container dark:text-dark-on-primary-container">{"•••• •••• •••• 4364"}</Text>
                </View>
                <View className="flex-row flex items-end justify-between gap-gutter-sm">
                  <View>
                    <Text className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">{"Balance"}</Text>
                    <Text className="tabular-nums font-display text-display-lg-mobile text-light-on-primary dark:text-dark-on-primary-container">{"$18,940.50"}</Text>
                  </View>
                  <View>
                    <Text className="text-right font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">{"Exp. Date"}</Text>
                    <Text className="tabular-nums text-right font-mono text-label-sm text-light-on-primary dark:text-dark-on-primary-container">{"08/28"}</Text>
                  </View>
                </View>
                <View className="flex-row flex items-center justify-between gap-gutter-sm">
                  <View>
                    <Text className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">{"Name"}</Text>
                    <Text className="font-label text-label-lg text-light-on-primary dark:text-dark-on-primary-container">{"Amara Okafor"}</Text>
                  </View>
                  <Pressable onPress={() => router.push('/wallet')} className="flex-row items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest shadow-sm">
                    <MaterialIcons name="add" size={20} className="text-light-on-surface dark:text-dark-on-surface font-label text-body-md" />
                    <Text className="text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">{"Add Card"}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
            <View className="flex-row flex-wrap rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md grid-cols-4 gap-gutter-sm shadow-sm">
              <Pressable onPress={() => router.push('/wallet')} className="flex flex-col items-center gap-gutter-xs py-gutter-xs">
                <View className="flex-row w-11 h-11 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-center">
                  <MaterialIcons name="add-card" size={20} className="font-body text-light-on-surface dark:text-dark-on-surface text-title-md" />
                </View>
                <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"Top Up"}</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/transfer-contact')} className="flex flex-col items-center gap-gutter-xs py-gutter-xs">
                <View className="flex-row w-11 h-11 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-center">
                  <MaterialIcons name="north-east" size={20} className="font-body text-light-on-surface dark:text-dark-on-surface text-title-md" />
                </View>
                <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"Send"}</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/transfer-contact')} className="flex flex-col items-center gap-gutter-xs py-gutter-xs">
                <View className="flex-row w-11 h-11 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-center">
                  <MaterialIcons name="south-west" size={20} className="font-body text-light-on-surface dark:text-dark-on-surface text-title-md" />
                </View>
                <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"Request"}</Text>
              </Pressable>
              <Pressable className="flex flex-col items-center gap-gutter-xs py-gutter-xs">
                <View className="flex-row w-11 h-11 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high flex items-center justify-center">
                  <MaterialIcons name="more-horiz" size={20} className="font-body text-light-on-surface dark:text-dark-on-surface text-title-md" />
                </View>
                <Text className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{"More"}</Text>
              </Pressable>
            </View>
            <View className="flex flex-col gap-gutter-md">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Services"}</Text>
                <Pressable onPress={() => router.push('/services')}>
                  <Text className="font-label text-label-sm text-light-primary dark:text-dark-primary">{"Explore All"}</Text>
                </Pressable>
              </View>
              <View className="flex-row flex-wrap grid-cols-2 gap-gutter-sm items-stretch">
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:hover:bg-dark-surface-container-high">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-primary flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-primary">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface dark:text-dark-on-surface font-body text-left">{"eSIMs Global 5G data"}</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/bus-seat-selection')} className="flex-row h-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:hover:bg-dark-surface-container-high">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-primary-container flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-primary-container">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface dark:text-dark-on-surface font-body text-left">{"Bus Tickets VIP & Coastal"}</Text>
                </Pressable>
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:hover:bg-dark-surface-container-high">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-tertiary flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-tertiary">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface dark:text-dark-on-surface font-body text-left">{"Gift Cards Top brands"}</Text>
                </Pressable>
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:hover:bg-dark-surface-container-high">
                  <View className="flex-row w-10 h-10 rounded-lg bg-warning flex items-center justify-center shrink-0 shadow-sm">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface dark:text-dark-on-surface font-body text-left">{"Games Instant top-up"}</Text>
                </Pressable>
                <Pressable className="flex-row h-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:hover:bg-dark-surface-container-high">
                  <View className="flex-row w-10 h-10 rounded-lg bg-light-secondary flex items-center justify-center shrink-0 shadow-sm dark:bg-dark-secondary">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface dark:text-dark-on-surface font-body text-left">{"Listings Apartments"}</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/nanny-service')} className="flex-row h-full rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-md flex items-center gap-gutter-sm shadow-sm dark:hover:bg-dark-surface-container-high">
                  <View className="flex-row w-10 h-10 rounded-lg bg-success flex items-center justify-center shrink-0 shadow-sm">
                    {/* TODO: port SVG with react-native-svg (see source HTML) */}
                  </View>
                  <Text className="flex flex-col text-light-on-surface dark:text-dark-on-surface font-body text-left">{"Nanny Services Verified care"}</Text>
                </Pressable>
                <Pressable className="flex-row col-span-2 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-md flex items-center justify-between gap-gutter-sm shadow-sm dark:hover:bg-dark-surface-container-high">
                  <View className="flex-row flex items-center gap-gutter-sm">
                    <View className="flex-row w-10 h-10 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container flex items-center justify-center shrink-0 shadow-sm">
                      {/* TODO: port SVG with react-native-svg (see source HTML) */}
                    </View>
                    <Text className="flex flex-col text-light-on-surface dark:text-dark-on-surface font-body text-left">{"Bill Payments Electricity, water & internet"}</Text>
                  </View>
                  {/* TODO: port SVG with react-native-svg (see source HTML) */}
                </Pressable>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Promotions"}</Text>
                <View className="flex-row flex items-center gap-gutter-xs">
                  <Pressable className="w-5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary" />
                  <Pressable className="w-1.5 h-1.5 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
                  <Pressable className="w-1.5 h-1.5 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
                </View>
              </View>
              <View className="flex-row flex gap-gutter-md overflow-x-auto pb-gutter-xs">
                <View className="min-w-[290px] rounded-xl bg-light-tertiary dark:bg-dark-tertiary-container p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm">
                  <View className="flex-row flex items-center justify-between">
                    <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-tertiary-container dark:bg-dark-tertiary text-light-on-tertiary-container dark:text-dark-on-tertiary font-label text-label-sm">{"LIMITED AD"}</Text>
                    <MaterialIcons name="directions-bus" size={20} className="font-body text-light-on-tertiary dark:text-dark-on-tertiary-container text-headline-md" />
                  </View>
                  <View>
                    <Text className="font-headline text-title-md text-light-on-tertiary dark:text-dark-on-tertiary-container">{"20% Off Intercity Coach"}</Text>
                    <Text className="font-body text-body-sm text-light-on-tertiary-container dark:text-dark-on-tertiary-container">{"Book Lagos → Accra before Dec 20"}</Text>
                  </View>
                </View>
                <View className="min-w-[290px] rounded-xl bg-light-primary dark:bg-dark-primary-container p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm">
                  <View className="flex-row flex items-center justify-between">
                    <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-primary-container dark:bg-dark-primary text-light-on-primary-container dark:text-dark-on-primary font-label text-label-sm">{"SYSTEM PROMO"}</Text>
                    <MaterialIcons name="sim-card" size={20} className="font-body text-light-on-primary dark:text-dark-on-primary-container text-headline-md" />
                  </View>
                  <View>
                    <Text className="font-headline text-title-md text-light-on-primary dark:text-dark-on-primary-container">{"Free 2GB Global eSIM"}</Text>
                    <Text className="font-body text-body-sm text-light-on-primary-container dark:text-dark-on-primary-container">{"On your first $100+ wallet top-up"}</Text>
                  </View>
                </View>
                <View className="min-w-[290px] rounded-xl bg-light-secondary-container dark:bg-dark-secondary-container p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm">
                  <View className="flex-row flex items-center justify-between">
                    <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">{"CASHBACK"}</Text>
                    <MaterialIcons name="hotel" size={20} className="font-body text-light-on-secondary-container dark:text-dark-on-secondary-container text-headline-md" />
                  </View>
                  <View>
                    <Text className="font-headline text-title-md text-light-on-secondary-container dark:text-dark-on-secondary-container">{"8% Back on Boutique Stays"}</Text>
                    <Text className="font-body text-body-sm text-light-on-secondary-container dark:text-dark-on-secondary-container">{"Instant credit after checkout"}</Text>
                  </View>
                </View>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <View className="flex-row flex items-center justify-between">
                <Text className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{"Featured Listings"}</Text>
                <Text className="font-label text-label-sm text-light-primary dark:text-dark-primary">{"Book Now"}</Text>
              </View>
              <View className="flex-row flex gap-gutter-md overflow-x-auto pb-gutter-xs">
                <View className="min-w-[248px] rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-sm flex flex-col">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrAqYfWaEmWFk7R3HtRG2hFylFU-3K9QlQWO3AXsrASD3v59_6hb9-4VTwvjGW7abwjZWv2QdxFaS71HNMvEPxmhRcW5pMyXe-xlst1rmpng07aymSICWCUxbhDY2PCOvpPS6Pd2OVQcQJGaz9v-6rUT_smGiUuajKFCsF-2HLXdzhX3j4O8aUGLOa10zkXr9GoHgCRHH2-eIHgRrsZRYCW48Hd1sIb-9Ra26OtzXTPri97mkRVd7_8" }} accessibilityLabel={"Oceanview Loft apartment in Lekki"} className="w-full h-32 object-cover" />
                  <View className="p-gutter-md flex flex-col gap-gutter-xs">
                    <Text className="flex-row flex items-center justify-between gap-gutter-xs text-light-on-surface dark:text-dark-on-surface font-body">{"Apartment $120/night"}</Text>
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Oceanview Loft"}</Text>
                    <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Lekki Phase 1 · 2 Beds · Wi-Fi"}</Text>
                  </View>
                </View>
                <View className="min-w-[248px] rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-sm flex flex-col">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrDwnoIeczvB4gjjXHnVkqDxoIRz_o74O4b6CJYc_Tvdevne3nD5E_g6090T06LKvlPkGv-B8odNXESjlrgUSQgu8541b0PbTRC4KWmO4a4ut9COma42h7tP_0nqa9SLpuAvJ88iFRFtGFTeSpxYQH9TjXu9CBVKF_RHTkS3uKQGfdb0M0gx8lrfltA1cqczz6SDxxE-2FRzEYLVi2Ft19Vrr0hjoAUv1soe_SlE4IcPfPkyyTYpnKhDwhg" }} accessibilityLabel={"Coastal SUV rental car"} className="w-full h-32 object-cover" />
                  <View className="p-gutter-md flex flex-col gap-gutter-xs">
                    <Text className="flex-row flex items-center justify-between gap-gutter-xs text-light-on-surface dark:text-dark-on-surface font-body">{"Car Rental $65/day"}</Text>
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Coastal Touring SUV"}</Text>
                    <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Self-drive or chauffeur · AC"}</Text>
                  </View>
                </View>
                <Pressable onPress={() => router.push('/nanny-service')} className="min-w-[248px] rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-sm flex flex-col">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrDym4zrI_48lv7q8xLnI_5FiKe8ZlJBraMQJ0E3NK_XtNY9Dh6r3mz61M4HKhjJg0kDamun2qBnSupLjm88kGX3F1ICwstDgDKIpZlsOXbGv5aoCx2tc94zdp8Ifz40FQ6VauXu2U2zC0wzNKtXyNT3hLzh8b21S1CoLqn2XtuSSncQNN-da_ynFUM5U5xeS1y1xTbymAmpcJVqz28SbeNe62Svuz9fi0PsqWvWwOQQ3Wddo82E" }} accessibilityLabel={"Certified nanny care service"} className="w-full h-32 object-cover" />
                  <View className="p-gutter-md flex flex-col gap-gutter-xs">
                    <Text className="flex-row flex items-center justify-between gap-gutter-xs text-light-on-surface dark:text-dark-on-surface font-body">{"Nanny Care $18/hr"}</Text>
                    <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Verified Child Care"}</Text>
                    <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Background-checked · Same-day"}</Text>
                  </View>
                </Pressable>
              </View>
            </View>
          </View>
          <View className="flex-row fixed bottom-4 left-1/2 -translate-x-1/2 z-30 items-center gap-gutter-xs rounded-full bg-light-inverse-surface dark:bg-dark-surface-container-high border border-light-outline-variant/20 dark:border-dark-outline-variant shadow-lg px-gutter-sm py-1">
            <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Home"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full bg-light-surface-container-lowest dark:bg-dark-on-surface">
              <MaterialIcons name="home" size={20} className="font-body text-light-on-surface dark:text-dark-surface text-title-md" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-on-surface dark:text-dark-surface font-label text-label-sm">{"Home"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/wallet')} accessibilityLabel={"Wallet"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full dark:hover:text-dark-on-surface">
              <MaterialIcons name="account-balance-wallet" size={20} className="font-body text-light-inverse-on-surface/80 dark:text-dark-on-surface-variant text-title-md" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 dark:text-dark-on-surface-variant font-label text-label-sm">{"Wallet"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/activity')} accessibilityLabel={"Activity"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full dark:hover:text-dark-on-surface">
              <MaterialIcons name="receipt-long" size={20} className="font-body text-light-inverse-on-surface/80 dark:text-dark-on-surface-variant text-title-md" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 dark:text-dark-on-surface-variant font-label text-label-sm">{"Activity"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/profile')} accessibilityLabel={"Profile"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full dark:hover:text-dark-on-surface">
              <MaterialIcons name="person" size={20} className="font-body text-light-inverse-on-surface/80 dark:text-dark-on-surface-variant text-title-md" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 dark:text-dark-on-surface-variant font-label text-label-sm">{"Profile"}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
