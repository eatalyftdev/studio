// DRAFT converted from transfer_contact/code.html. Match reference/transfer_contact.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function TransferContactScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col relative pb-24 dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-md">
            <View>
              <Text className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">{"Send Money"}</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Mobile money & bank payouts"}</Text>
            </View>
            <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{"0% Fee Today"}</Text>
          </View>
          <View className="px-page-margin flex flex-col gap-section">
            <View className="flex flex-col gap-gutter-sm">
              <Text className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{"Payout Network"}</Text>
              <View className="flex-row flex-wrap grid-cols-3 gap-gutter-sm">
                <Pressable className="p-gutter-sm rounded-lg bg-light-primary flex flex-col items-center gap-gutter-xs shadow-sm dark:bg-dark-primary">
                  <MaterialIcons name="cell-tower" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
                  <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"MTN MoMo"}</Text>
                </Pressable>
                <Pressable className="p-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex flex-col items-center gap-gutter-xs dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <MaterialIcons name="cell-tower" size={20} className="font-label text-title-md text-light-tertiary dark:text-dark-tertiary" />
                  <Text className="text-light-on-surface font-label text-label-sm dark:text-dark-on-surface">{"Orange"}</Text>
                </Pressable>
                <Pressable className="p-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex flex-col items-center gap-gutter-xs dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <MaterialIcons name="account-balance" size={20} className="font-label text-title-md text-light-primary dark:text-dark-primary" />
                  <Text className="text-light-on-surface font-label text-label-sm dark:text-dark-on-surface">{"Bank / Wire"}</Text>
                </Pressable>
              </View>
            </View>
            <View className="flex flex-col gap-gutter-sm">
              <Text className="flex-row flex items-center justify-between text-light-on-surface font-body dark:text-dark-on-surface">{"Quick-Select Contact Recent"}</Text>
              <View className="flex-row flex-wrap grid-cols-3 gap-gutter-sm">
                <Pressable className="p-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-primary flex flex-col items-center gap-gutter-xs dark:bg-dark-surface-container-lowest dark:border-dark-primary">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrBFKgVTQnYiKiQ5G34eHmExL2FIrvjFjaZa4F0FZnHjKg68jTmKdXHofAy62nVKOHy13TPDzzlOFa1bzHrccqjOsitsQZ3z9kmUY3nO96-pNXrpKDtwIC4phScCCPiSJ2WXluY3ZBmVMck6VcdT07VITGTBWNpwMZFC8rcU5Khjd6HqvuYdZqp2RnvVN4pUKdjohnpPlf_jZJebCYVZbFjGGMbRAU76tl9AnqFseUBdcVxmBe4g_E0xtmda" }} accessibilityLabel={"Kofi Mensah"} className="w-11 h-11 rounded-full object-cover" />
                  <Text className="font-label text-label-sm text-light-on-surface text-center dark:text-dark-on-surface">{"Kofi M."}</Text>
                </Pressable>
                <Pressable className="p-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex flex-col items-center gap-gutter-xs dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrARyQeakSsONpniri2EHFVkpGgWrMK39b3camofLethQ8VWmzJ0tOPOWHaX0k9ox8tLz3UXLv-UxY4uya8wbBmETgazqCCCTJCkXSCA7RJJxGqVK2F5eoVU9QwZ2_zYs0RW8Qwn5MFyTcuzraZnFR6dFZLUvdlouQFki0jz8N-Dv_Fuwtj6OBQk6ucjE_zNO5o-AYzO_hGuekw-YE9wChsIkqGUZwNriYSncpWZzHrLvuX5Z9XvSEUIM7G_" }} accessibilityLabel={"Nadia Diallo"} className="w-11 h-11 rounded-full object-cover" />
                  <Text className="font-label text-label-sm text-light-on-surface text-center dark:text-dark-on-surface">{"Nadia D."}</Text>
                </Pressable>
                <Pressable className="p-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex flex-col items-center gap-gutter-xs dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrAUpCGeUdsCuqKlvc6L1HZNdNrhdB0g3pYeoQIAdXU17PqbKkBKHT1zhEqUudU3fW-7GtQ48MR8FFtE7vOJNNHhnQTw8zwgjyuE3UTC7TXiVZDoAz4H1zR_VFR-JWoVVBQR7mbH3xJ5kGGIbG03TN2qzfDEVS1Ed4PlFlCUKjBmzExy9z0ppmxxCNR8zDt4j09nLcsb7xxmgQ-AlTMIsPBkqCW2hfqf8DByUxkOK-mk5bgJFXkwDSQzN04" }} accessibilityLabel={"Marcus Chen"} className="w-11 h-11 rounded-full object-cover" />
                  <Text className="font-label text-label-sm text-light-on-surface text-center dark:text-dark-on-surface">{"Marcus C."}</Text>
                </Pressable>
              </View>
            </View>
            <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-lg shadow-sm dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
              <View className="flex-row flex items-center justify-between border-b border-light-outline-variant pb-gutter-md dark:border-dark-outline-variant">
                <View>
                  <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Sending to"}</Text>
                  <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Kofi Mensah · +233 24 881 0198"}</Text>
                </View>
                <Text className="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{"MTN MoMo"}</Text>
              </View>
              <View className="flex flex-col gap-gutter-xs">
                <Text className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"AMOUNT (USD)"}</Text>
                <View className="flex-row flex items-baseline gap-gutter-xs">
                  <Text className="font-display text-display-lg-mobile text-light-on-surface-variant dark:text-dark-on-surface-variant">{"$"}</Text>
                  <TextInput placeholder={""} defaultValue={"250.00"} className="w-full border-0 p-0 bg-transparent font-mono text-display-lg-mobile text-light-on-surface tabular-nums dark:text-dark-on-surface" />
                </View>
              </View>
              <View className="flex-row flex-wrap grid-cols-4 gap-gutter-sm">
                <Pressable className="py-gutter-sm rounded-full bg-light-surface-container-low tabular-nums dark:bg-dark-surface-container-low">
                  <Text className="text-light-on-surface font-mono text-mono-md dark:text-dark-on-surface">{"$50"}</Text>
                </Pressable>
                <Pressable className="py-gutter-sm rounded-full bg-light-surface-container-low tabular-nums dark:bg-dark-surface-container-low">
                  <Text className="text-light-on-surface font-mono text-mono-md dark:text-dark-on-surface">{"$100"}</Text>
                </Pressable>
                <Pressable className="py-gutter-sm rounded-full bg-light-secondary-container tabular-nums dark:bg-dark-secondary-container">
                  <Text className="text-light-on-secondary-container font-mono text-mono-md dark:text-dark-on-secondary-container">{"$250"}</Text>
                </Pressable>
                <Pressable className="py-gutter-sm rounded-full bg-light-surface-container-low tabular-nums dark:bg-dark-surface-container-low">
                  <Text className="text-light-on-surface font-mono text-mono-md dark:text-dark-on-surface">{"$500"}</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row w-full items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-light-primary shadow-sm dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Send $250.00 Now"}</Text>
              </Pressable>
            </View>
          </View>
          <View className="flex-row fixed bottom-4 left-1/2 -translate-x-1/2 z-30 items-center gap-gutter-xs rounded-full bg-light-inverse-surface border border-light-outline-variant/20 shadow-lg px-gutter-sm py-1 dark:bg-dark-inverse-surface dark:border-dark-outline-variant/20">
            <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Home"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="home" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Home"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/wallet')} accessibilityLabel={"Wallet"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="account-balance-wallet" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Wallet"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/activity')} accessibilityLabel={"Activity"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="receipt-long" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Activity"}</Text>
              )}
            </Pressable>
            <Pressable onPress={() => router.push('/profile')} accessibilityLabel={"Profile"} className="flex-row nav-tab items-center justify-center w-10 h-9 rounded-full">
              <MaterialIcons name="person" size={20} className="font-body text-light-inverse-on-surface/80 text-title-md dark:text-dark-inverse-on-surface/80" />
              {false && ( // hidden state in the design: wire to real state
              <Text className="nav-label ml-1.5 text-light-inverse-on-surface/80 font-label text-label-sm dark:text-dark-inverse-on-surface/80">{"Profile"}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
