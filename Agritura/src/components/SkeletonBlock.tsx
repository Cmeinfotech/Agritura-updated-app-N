import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, StyleSheet, ViewStyle} from 'react-native';

type Props = {
  width?: number | string;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
};

export function SkeletonBlock({width = '100%', height, borderRadius = 10, style}: Props) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {toValue: 1, duration: 700, useNativeDriver: true}),
        Animated.timing(pulse, {toValue: 0, duration: 700, useNativeDriver: true})
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const opacity = useMemo(
    () =>
      pulse.interpolate({
        inputRange: [0, 1],
        outputRange: [0.45, 1]
      }),
    [pulse]
  );

  return (
    <Animated.View
      style={[
        styles.base,
        {
          width,
          height,
          borderRadius,
          opacity
        },
        style
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: '#D8E4DC'
  }
});
