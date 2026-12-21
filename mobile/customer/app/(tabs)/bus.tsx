import { Redirect } from 'expo-router';

export default function BusTabRedirect() {
  // The standalone /bus route owns the live trips → seats → checkout → ticket
  // journey. Never expose the former demo seat map from the tab route.
  return <Redirect href="/bus" />;
}
