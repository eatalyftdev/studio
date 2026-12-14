// DRAFT converted from nanny_housekeeping/code.html. Match reference/nanny_housekeeping.png.
import { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function NannyHousekeepingScreen() {
  return (
    <ScrollView contentContainerClassName="grow">
      <View className="bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <View className="min-h-[884px] w-full max-w-[390px] mx-auto bg-light-surface flex flex-col relative pb-gutter-xl dark:bg-dark-surface">
          <View className="flex-row px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant bg-light-surface-container-lowest dark:border-dark-outline-variant dark:bg-dark-surface-container-lowest">
            <View className="flex-row flex items-center gap-gutter-sm min-w-0">
              <Pressable onPress={() => router.push('/dashboard')} accessibilityLabel={"Back to dashboard"} className="flex-row w-10 h-10 shrink-0 rounded-full bg-light-surface-container-low items-center justify-center dark:bg-dark-surface-container-low">
                <MaterialIcons name="arrow-back" size={20} className="font-body text-light-on-surface text-title-md dark:text-dark-on-surface" />
              </Pressable>
              <View className="min-w-0">
                <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Nanny & Care"}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"Childcare & housekeeping"}</Text>
              </View>
            </View>
            <View className="flex-row shrink-0 items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container">
              <MaterialIcons name="verified-user" size={20} className="text-on-success-container font-label text-body-sm" />
              <Text className="text-on-success-container font-label text-label-sm">{"ID Vetted"}</Text>
            </View>
          </View>
          <View className="px-page-margin pt-gutter-lg flex flex-col gap-section">
            <View className="flex-row flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs">
              <Pressable className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary whitespace-nowrap dark:bg-dark-primary">
                <Text className="text-light-on-primary font-label text-label-sm dark:text-dark-on-primary">{"All Caregivers"}</Text>
              </Pressable>
              <Pressable className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant whitespace-nowrap dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Childcare"}</Text>
              </Pressable>
              <Pressable className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant whitespace-nowrap dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <Text className="text-light-on-surface-variant font-label text-label-sm dark:text-dark-on-surface-variant">{"Housekeeping"}</Text>
              </Pressable>
            </View>
            <View className="flex flex-col gap-gutter-lg">
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm overflow-hidden flex flex-col dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="relative">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrD8CnGQQJqbXfomkrXbq_Ngan8ikrbQObwLOKBry8HI_ez5veZfNjYv6VctzD-xA-7gzZqmr5WeFR4S1OTIh4oE9IKJUdwTd0ESwoeCNfLSl612BP16XxJDMlob17k8j2_XsW8rqrmafwHFuNtvkB-TWnveio0wGo38xe9viE0OAx3zUApBb6s6YoNlVqSVp_2EeSfbDaTDanjIZZp6XXywYLux7ol8N0KiHhRIsLUTJZuXuadK" }} accessibilityLabel={"Warm sunlit family home childcare and housekeeping"} className="w-full h-36 object-cover" />
                  <View className="flex-row absolute top-3 left-3 items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container">
                    <View className="w-2 h-2 rounded-full bg-success" />
                    <Text className="text-on-success-container font-label text-label-sm">{"Available Today"}</Text>
                  </View>
                  <Text className="absolute top-3 right-3 px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest tabular-nums text-light-on-surface font-mono text-label-sm dark:bg-dark-surface-container-lowest dark:text-dark-on-surface">{"$18/hr"}</Text>
                </View>
                <View className="p-gutter-lg flex flex-col gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrCMF-618Z_Qgkv7GKNsY6VqZOSpTnwM9oSDjECdqqWNScNTe49KhhPpBSf9TZzZd40R29CUz8EigH-gqIvG8ms3GqsYQvOg0IjifqvVVjrot9ikkDLcMJcOqwr4xW_8P8g0A7vBuXF1ABbNUm3zLaPthzFfVpzt5J1_yBijVn2JQJwKHFgqGVy9aC0Xk65N88DN45MB3aFj6JtZmPPVp0wDdxnuJgW3dMZlIlCtppiNwMSsCKMGuvrZ" }} accessibilityLabel={"Grace Adeyemi"} className="w-12 h-12 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant" />
                    <View>
                      <View className="flex-row flex items-center gap-gutter-xs">
                        <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Grace Adeyemi"}</Text>
                        <MaterialIcons name="verified" size={20} className="font-body text-body-md text-success" />
                      </View>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"5.0 ★ (84 families) · Pediatric First Aid"}</Text>
                    </View>
                  </View>
                  <Text className="flex-row flex flex-wrap gap-gutter-xs text-light-on-surface font-body dark:text-dark-on-surface">{"Infant & Toddler Care Meal Prep Light Laundry"}</Text>
                  <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row w-full items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-lg rounded-lg bg-light-primary dark:bg-dark-primary">
                    <Text className="text-light-on-primary font-label text-label-lg dark:text-dark-on-primary">{"Book Grace · $18/hr"}</Text>
                    <MaterialIcons name="arrow-forward" size={20} className="text-light-on-primary font-label text-title-md dark:text-dark-on-primary" />
                  </Pressable>
                </View>
              </View>
              <View className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm overflow-hidden flex flex-col dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant">
                <View className="relative">
                  <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrDVLkyHx3yWpeEXTt0lG1dj36CDYbbeehxdxFJ_zssTQKnUffFU6xMsfCaJ03LpctQjPxnDfo6ifyd3EdpPgUUlNxAnmtfPh3mfZBmBJcPISJ8wq1YRuUdCr9B7CWLZO8rsAxpKj3yjaeO367pg2vTzY9iWt6B-ricPVyFnFDfc-CPyg-UJ2ven89ZoQ-AAlfsyoTMMO9TUkImInA8r89EkyTcYwFqB9WDdP669aZfCUQBuUJG6pOBATg" }} accessibilityLabel={"Tidy contemporary home interior"} className="w-full h-36 object-cover" />
                  <View className="flex-row absolute top-3 left-3 items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container">
                    <MaterialIcons name="schedule" size={20} className="text-on-warning-container font-label text-body-sm" />
                    <Text className="text-on-warning-container font-label text-label-sm">{"Tomorrow 8:00 AM"}</Text>
                  </View>
                  <Text className="absolute top-3 right-3 px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-lowest tabular-nums text-light-on-surface font-mono text-label-sm dark:bg-dark-surface-container-lowest dark:text-dark-on-surface">{"$15/hr"}</Text>
                </View>
                <View className="p-gutter-lg flex flex-col gap-gutter-md">
                  <View className="flex-row flex items-center gap-gutter-md">
                    <Image source={{ uri: "https://lh3.googleusercontent.com/aida/ALJJyrBnkhnOED9WMQy_Efvg7ALbAD5_E2yQ8XPRqv50tt3cItBLZ9647z4wVmE6AI1roUD0lAexUbSVlUfFrbmzqDf0p-4OXVp9krWtJ-l1OL7z54Yz25BTQH3DpFc_rWlwYBT9mkk04fqCoQfuNasvkRPv7aBjYcH0siGkFUfVN-0ZEUE-idGjbxRtXqGWXykX6hziqb5mpyXv_wlqEqxAIwrT7GUtxLNpdpVjEMg67g5PHNBq2c1wYAl7" }} accessibilityLabel={"Chidinma Eze"} className="w-12 h-12 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant" />
                    <View>
                      <View className="flex-row flex items-center gap-gutter-xs">
                        <Text className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">{"Chidinma Eze"}</Text>
                        <MaterialIcons name="verified" size={20} className="font-body text-body-md text-success" />
                      </View>
                      <Text className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{"4.9 ★ (118 homes) · Deep Clean Certified"}</Text>
                    </View>
                  </View>
                  <Text className="flex-row flex flex-wrap gap-gutter-xs text-light-on-surface font-body dark:text-dark-on-surface">{"Housekeeping After-School Care Ironing"}</Text>
                  <Pressable onPress={() => router.push('/payment-confirmation')} className="flex-row w-full items-center justify-center gap-gutter-xs py-gutter-sm px-gutter-lg rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container">
                    <Text className="text-light-on-secondary-container font-label text-label-lg dark:text-dark-on-secondary-container">{"Schedule Chidinma · $15/hr"}</Text>
                    <MaterialIcons name="arrow-forward" size={20} className="text-light-on-secondary-container font-label text-title-md dark:text-dark-on-secondary-container" />
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
