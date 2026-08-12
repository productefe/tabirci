/**
 * Temporary Expo Go safety shim.
 *
 * Expo Go 57.0.6 on this simulator SIGSEGVs inside
 * worklets::JSIWorkletsModuleProxy::toOptimizedObject during native init.
 * Alias react-native-reanimated / react-native-worklets here so the JS bundle
 * never loads the native worklets module. Motion becomes static; app boots.
 */
const React = require('react');
const {
  View,
  Text,
  Image,
  ScrollView,
  FlatList,
  Easing: RNEasing,
} = require('react-native');

function passthrough(Component) {
  return Component;
}

const Animated = {
  View,
  Text,
  Image,
  ScrollView,
  FlatList,
  createAnimatedComponent: passthrough,
};

function useSharedValue(initial) {
  const [box] = React.useState(() => ({ value: initial }));
  return box;
}

function useAnimatedStyle(updater) {
  try {
    return typeof updater === 'function' ? updater() : {};
  } catch {
    return {};
  }
}

function durationMs(config) {
  if (!config || typeof config !== 'object') return 0;
  return typeof config.duration === 'number' ? config.duration : 0;
}

function invokeFinished(callback, delay) {
  if (typeof callback !== 'function') return;
  setTimeout(() => {
    try {
      callback(true);
    } catch {
      // ignore
    }
  }, Math.max(0, delay || 0));
}

function withTiming(value, config, callback) {
  invokeFinished(callback, durationMs(config));
  return value;
}

function withSpring(value, _config, callback) {
  invokeFinished(callback, 0);
  return value;
}

function withSequence(...values) {
  const last = values.length ? values[values.length - 1] : undefined;
  // Sequence APIs sometimes append a callback as last arg in real Reanimated;
  // our callers pass shared values only. No-op completion for sequences.
  return last;
}

function withRepeat(value) {
  return value;
}

function withDelay(delay, value) {
  return value;
}

function cancelAnimation() {}

function runOnJS(fn) {
  return fn;
}

function scheduleOnRN(fn, ...args) {
  fn(...args);
}

function interpolateColor(_value, _input, output) {
  return output[output.length - 1];
}

function interpolate(_value, _input, output) {
  return output[output.length - 1];
}

class Keyframe {
  duration() {
    return this;
  }
  withCallback() {
    return this;
  }
}

function makeLayoutAnim() {
  return {
    duration() {
      return this;
    },
    delay() {
      return this;
    },
    springify() {
      return this;
    },
    damping() {
      return this;
    },
    stiffness() {
      return this;
    },
    mass() {
      return this;
    },
    overshootClamping() {
      return this;
    },
    restDisplacementThreshold() {
      return this;
    },
    restSpeedThreshold() {
      return this;
    },
    withCallback() {
      return this;
    },
    withInitialValues() {
      return this;
    },
    build() {
      return () => {};
    },
  };
}

const FadeIn = makeLayoutAnim();
const FadeInDown = makeLayoutAnim();
const FadeInUp = makeLayoutAnim();
const FadeInLeft = makeLayoutAnim();
const FadeInRight = makeLayoutAnim();
const FadeOut = makeLayoutAnim();

const Easing = RNEasing;

module.exports = {
  __esModule: true,
  default: Animated,
  ...Animated,
  Animated,
  Easing,
  Keyframe,
  useSharedValue,
  useAnimatedStyle,
  useDerivedValue: useSharedValue,
  useAnimatedRef: () => React.useRef(null),
  useAnimatedScrollHandler: () => ({}),
  withTiming,
  withSpring,
  withSequence,
  withRepeat,
  withDelay,
  cancelAnimation,
  runOnJS,
  scheduleOnRN,
  interpolate,
  interpolateColor,
  Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeInLeft,
  FadeInRight,
  FadeOut,
  // worklets surface (also used when aliased)
  createWorkletRuntime: () => ({}),
};
