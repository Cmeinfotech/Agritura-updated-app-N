import {NativeModules, Platform} from 'react-native';

function resolveDevHost() {
  const scriptURL = NativeModules.SourceCode?.scriptURL as string | undefined;
  const match = scriptURL?.match(/^https?:\/\/([^/:]+)/i);
  const host = match?.[1];
  if (host) {
    return host;
  }
  return Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
}

const host = resolveDevHost();

export const APP_CONTROL_CONFIG = {
  // Default admin-server port is 4000 (see admin-server/index.js)
  baseUrl: `http://${host}:4000`
};
