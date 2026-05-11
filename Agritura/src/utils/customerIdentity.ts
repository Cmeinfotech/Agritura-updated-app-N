import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'app_control_customer_id';

function makeId() {
  return `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function getOrCreateCustomerIdentity() {
  const existing = await AsyncStorage.getItem(KEY);
  if (existing) {
    return existing;
  }
  const created = makeId();
  await AsyncStorage.setItem(KEY, created);
  return created;
}
