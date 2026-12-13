// DRAFT converted from splash/code.html. Match reference/splash.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function SplashScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col items-center justify-between px-page-margin py-gutter-xl dark:bg-dark-surface">
          <View className="h-8" />
          <Pressable onPress={() => router.push('/onboarding-bus')} accessibilityLabel={"KoraPay — Continue to onboarding"} className="flex flex-col items-center gap-gutter-lg rounded-xl p-gutter-lg">
            {/* TODO: port SVG with react-native-svg (see source HTML) */}
            <View className="flex flex-col items-center gap-gutter-xs">
              <Text className="text-center font-headline text-display-lg-mobile text-light-on-surface tracking-tight dark:text-dark-on-surface">{"KoraPay"}</Text>
              <Text className="text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Money, travel & everyday services"}</Text>
            </View>
          </Pressable>
          <View className="flex flex-col items-center gap-gutter-md pb-gutter-md">
            <View className="flex-row flex items-center gap-gutter-xs">
              <View className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
              <View className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
              <View className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
            </View>
            <Text className="font-label text-label-sm text-light-on-surface-variant tracking-wider uppercase dark:text-dark-on-surface-variant">{"Secured Multi-Currency Super App"}</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
