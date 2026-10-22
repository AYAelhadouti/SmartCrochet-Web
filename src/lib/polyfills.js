import 'react-native-url-polyfill/auto';
import { polyfillWebCrypto } from 'expo-standard-web-crypto';
import { randomUUID } from 'expo-crypto';

polyfillWebCrypto();

if (!global.crypto.randomUUID) {
  global.crypto.randomUUID = randomUUID;
}

import { Buffer } from 'buffer';
global.Buffer = Buffer;