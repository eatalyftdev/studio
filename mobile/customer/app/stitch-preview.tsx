import React, { useState } from 'react';
import { View } from 'react-native';
import { useEataTheme } from '../theme/provider';
import { useRouter } from 'expo-router';
import {
  BackButton, BalanceCard, BottomNav, Button, Card, Chip, Header, Input,
  ListRow, OtpBoxes, Screen, ServiceTile, StatusBadge, Toggle,
  type BottomNavItem,
} from '../components/stitch';

export default function StitchComponentsPreview() {
  const router = useRouter();
  const { mode, setMode } = useEataTheme();
  const [otp, setOtp] = useState('24');
  const [email, setEmail] = useState('amara@example.com');
  const [selectedChip, setSelectedChip] = useState('All');
  const [enabled, setEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<BottomNavItem>('Home');

  return (
    <Screen scroll contentStyle={{ gap: 20, paddingBottom: 28 }}>
      <Header title="Shared components" subtitle="EataLyft · Stitch design system" onBack={() => router.back()} />
      <Card variant="outlined">
        <Toggle label="Dark mode preview" description={mode === "dark" ? "Dark token palette active" : "Light token palette active"} value={mode === "dark"} onValueChange={(value) => setMode(value ? "dark" : "light")} />
      </Card>
      <View style={{ gap: 10 }}>
        <StatusBadge label="STEP 1 · COMPONENT REVIEW" tone="success" />
        <BalanceCard label="Available balance" balance="—" currency="XAF" cardholder="Your name" maskedNumber="••••  ••••  4364" actionLabel="Balance card action" />
      </View>

      <Card variant="outlined">
        <Header title="Buttons" subtitle="Primary, secondary, outlined and tonal" />
        <Button onPress={() => {}}>Continue</Button>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Button variant="outlined" size="medium" fullWidth={true} onPress={() => {}}>Cancel</Button></View>
          <View style={{ flex: 1 }}><Button variant="tonal" size="medium" fullWidth={true} onPress={() => {}}>Learn more</Button></View>
        </View>
        <Button variant="text" size="small" fullWidth={false} leadingIcon="plus">Add another</Button>
      </Card>

      <Card variant="outlined">
        <Header title="Inputs" subtitle="Label, helper, error and icon states" />
        <Input label="Email address" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" leadingIcon="email-outline" helperText="We'll use this for account updates." />
        <Input label="Phone number" value="+237 6 70 00 00 00" editable={false} leadingIcon="phone-outline" />
        <Input label="Validation example" value="invalid" editable={false} errorText="Enter a valid value." />
      </Card>

      <Card variant="outlined">
        <Header title="OTP boxes" subtitle="Six-digit one-time code input" />
        <OtpBoxes value={otp} onChangeText={setOtp} />
      </Card>

      <Card variant="outlined">
        <Header title="Chips" subtitle="Filter and selection states" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {['All', 'Bus', 'eSIM', 'Wallet'].map((item) => (
            <Chip key={item} selected={selectedChip === item} onPress={() => setSelectedChip(item)}>{item}</Chip>
          ))}
        </View>
      </Card>

      <Card variant="outlined">
        <Header title="List rows" subtitle="Leading icon, supporting text and navigation affordance" />
        <ListRow title="Personal details" subtitle="Name, email and phone" leadingIcon="account-outline" onPress={() => {}} divider />
        <ListRow title="Security" subtitle="PIN and biometrics" leadingIcon="shield-lock-outline" trailing={<StatusBadge label="Protected" tone="success" />} />
      </Card>

      <Card variant="outlined">
        <Header title="Service tiles" subtitle="Service entry points" />
        <ServiceTile title="Bus tickets" subtitle="Browse routes and schedules" icon="bus" badge="Explore" />
        <ServiceTile title="eSIMs" subtitle="Stay connected while travelling" icon="sim" tint="secondary" />
      </Card>

      <Card variant="outlined">
        <Header title="Toggle" subtitle="Interactive on/off state" />
        <Toggle label="Biometric sign-in" description="Use your device authentication" value={enabled} onValueChange={setEnabled} />
      </Card>

      <Card variant="outlined">
        <Header title="Status badges" subtitle="Semantic status variants" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <StatusBadge label="Successful" tone="success" />
          <StatusBadge label="Pending" tone="warning" />
          <StatusBadge label="Failed" tone="error" />
          <StatusBadge label="Information" tone="info" />
          <StatusBadge label="Neutral" tone="neutral" />
        </View>
      </Card>

      <Card variant="outlined">
        <Header title="Navigation elements" subtitle="Back button and floating bottom navigation" />
        <BackButton onPress={() => router.back()} label="Back" />
        <BottomNav active={activeTab} onChange={setActiveTab} />
      </Card>
      <StatusBadge label={`Preview tab: ${activeTab}`} tone="info" />
    </Screen>
  );
}
