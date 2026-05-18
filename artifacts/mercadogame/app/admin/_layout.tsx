import { Stack } from "expo-router";

export default function AdminLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="verifications" />
      <Stack.Screen name="users" />
      <Stack.Screen name="disputes" />
      <Stack.Screen name="garagem" />
      <Stack.Screen name="reports" />
    </Stack>
  );
}
