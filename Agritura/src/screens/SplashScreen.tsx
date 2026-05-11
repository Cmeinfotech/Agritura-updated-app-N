import React, {useEffect, useRef} from 'react';
import {Animated, Easing, Image, StyleSheet, View} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export function SplashScreen() {
  const logoScale = useRef(new Animated.Value(0.84)).current;
  const logoFade = useRef(new Animated.Value(0)).current;
  const logoLift = useRef(new Animated.Value(10)).current;
  const subtitleFade = useRef(new Animated.Value(0)).current;
  const subtitleLift = useRef(new Animated.Value(12)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const glowDrift = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(-140)).current;
  const dotPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(logoFade, {
        toValue: 1,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 5.5,
        tension: 65,
        useNativeDriver: true
      }),
      Animated.timing(logoLift, {
        toValue: 0,
        duration: 620,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.timing(subtitleFade, {
        toValue: 1,
        duration: 760,
        delay: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.timing(subtitleLift, {
        toValue: 0,
        duration: 760,
        delay: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      })
    ]).start();

    const orbitLoop = Animated.loop(
      Animated.timing(orbit, {
        toValue: 1,
        duration: 5400,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );
    orbitLoop.start();

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowDrift, {toValue: 1, duration: 1600, useNativeDriver: true}),
        Animated.timing(glowDrift, {toValue: 0, duration: 1600, useNativeDriver: true})
      ])
    );
    glowLoop.start();

    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(180),
        Animated.timing(shimmer, {
          toValue: 140,
          duration: 1050,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(shimmer, {
          toValue: -140,
          duration: 0,
          useNativeDriver: true
        })
      ])
    );
    shimmerLoop.start();

    const dotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(dotPulse, {toValue: 1, duration: 480, useNativeDriver: true}),
        Animated.timing(dotPulse, {toValue: 0, duration: 480, useNativeDriver: true})
      ])
    );
    dotLoop.start();

    return () => {
      orbitLoop.stop();
      glowLoop.stop();
      shimmerLoop.stop();
      dotLoop.stop();
    };
  }, [dotPulse, glowDrift, logoFade, logoLift, logoScale, orbit, shimmer, subtitleFade, subtitleLift]);

  const orbitRotate = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });
  const reverseRotate = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg']
  });
  const glowYOffset = glowDrift.interpolate({
    inputRange: [0, 1],
    outputRange: [-8, 8]
  });
  const dot1Opacity = dotPulse.interpolate({inputRange: [0, 1], outputRange: [0.3, 1]});
  const dot2Opacity = dotPulse.interpolate({inputRange: [0, 0.5, 1], outputRange: [0.55, 1, 0.55]});
  const dot3Opacity = dotPulse.interpolate({inputRange: [0, 1], outputRange: [1, 0.3]});

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.bgGlowA, {transform: [{translateY: glowYOffset}]}]} />
      <Animated.View style={[styles.bgGlowB, {transform: [{translateY: Animated.multiply(glowYOffset, -1)}]}]} />
      <Animated.View style={[styles.bgGlowC, {transform: [{translateX: glowYOffset}]}]} />

      <Animated.View style={[styles.orbitRing, {transform: [{rotate: orbitRotate}]}]}>
        <View style={styles.orbitDotA} />
        <View style={styles.orbitDotB} />
      </Animated.View>
      <Animated.View style={[styles.orbitRingInner, {transform: [{rotate: reverseRotate}]}]} />

      <Animated.View style={{opacity: logoFade, transform: [{scale: logoScale}, {translateY: logoLift}]}}>
        <View style={styles.logoShell}>
          <MaterialCommunityIcons name="leaf-circle-outline" size={20} color="#1D7A43" style={styles.logoBadge} />
          <Image source={require('../../assets/agritura_logo.png')} style={styles.logo} resizeMode="contain" />
          <View style={styles.shimmerMask}>
            <Animated.View style={[styles.shimmerBand, {transform: [{translateX: shimmer}, {rotate: '-18deg'}]}]} />
          </View>
        </View>
      </Animated.View>

      <Animated.View style={{opacity: subtitleFade, transform: [{translateY: subtitleLift}]}}>
        <Animated.Text style={styles.subtitle}>Fresh picks from farm to home</Animated.Text>
        <View style={styles.dotsRow}>
          <Animated.View style={[styles.dot, {opacity: dot1Opacity}]} />
          <Animated.View style={[styles.dot, {opacity: dot2Opacity}]} />
          <Animated.View style={[styles.dot, {opacity: dot3Opacity}]} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F8F3',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  bgGlowA: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: '#D8EEE0',
    top: -110,
    right: -80
  },
  bgGlowB: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: '#CBE6D6',
    bottom: -90,
    left: -70
  },
  bgGlowC: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#E4F2EA',
    top: 120,
    left: 28
  },
  orbitRing: {
    position: 'absolute',
    width: 230,
    height: 230,
    borderRadius: 115,
    borderWidth: 1.5,
    borderColor: '#A9CEB8'
  },
  orbitRingInner: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: '#BEDDCB'
  },
  orbitDotA: {
    position: 'absolute',
    top: -4,
    left: 111,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#1D7A43'
  },
  orbitDotB: {
    position: 'absolute',
    bottom: -3,
    left: 108,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#6EAF8A'
  },
  logoShell: {
    width: 258,
    height: 118,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  logoBadge: {
    position: 'absolute',
    top: 10,
    right: 10
  },
  logo: {
    width: 224,
    height: 82
  },
  shimmerMask: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden'
  },
  shimmerBand: {
    position: 'absolute',
    top: -26,
    width: 42,
    height: 180,
    backgroundColor: 'rgba(255,255,255,0.34)'
  },
  subtitle: {
    marginTop: 18,
    color: '#355748',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.25,
    textAlign: 'center'
  },
  dotsRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'center'
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2C7C4B',
    marginHorizontal: 3
  }
});
