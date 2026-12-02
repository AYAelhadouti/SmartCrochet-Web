import 'react-native-url-polyfill/auto';
import { polyfillWebCrypto } from 'expo-standard-web-crypto';
import { randomUUID } from 'expo-crypto';

// Polyfill WebCrypto for React Native
polyfillWebCrypto();

// Polyfill randomUUID if needed
if (!global.crypto.randomUUID) {
  global.crypto.randomUUID = randomUUID;
}

// Polyfill Buffer
import { Buffer } from 'buffer';
global.Buffer = Buffer;