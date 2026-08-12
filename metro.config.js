const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const stubPath = path.resolve(__dirname, 'src/shims/reanimated-stub.js');

const upstreamResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName === 'react-native-reanimated' ||
    moduleName === 'react-native-worklets' ||
    moduleName.startsWith('react-native-reanimated/') ||
    moduleName.startsWith('react-native-worklets/')
  ) {
    return {
      type: 'sourceFile',
      filePath: stubPath,
    };
  }

  if (typeof upstreamResolveRequest === 'function') {
    return upstreamResolveRequest(context, moduleName, platform);
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
