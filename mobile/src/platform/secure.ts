// The phone's secure storage (Android Keystore), for the staff session only.
import * as SecureStore from "expo-secure-store";

export const secureStore = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
