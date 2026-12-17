import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';

export type NemoExpression =
  | 'happy'
  | 'thinking'
  | 'excited'
  | 'concerned'
  | 'listening'
  | 'sleeping';

interface NemoMascotProps {
  expression: NemoExpression;
  size?: number;
}

const expressionLabels: Record<NemoExpression, string> = {
  happy: 'Nemo is happy',
  thinking: 'Nemo is thinking',
  excited: 'Nemo is excited',
  concerned: 'Nemo is concerned',
  listening: 'Nemo is listening',
  sleeping: 'Nemo is sleeping',
};

const expressionMarks: Partial<Record<NemoExpression, string>> = {
  thinking: '···',
  excited: '✦',
  listening: '♪',
  sleeping: 'z z',
};

export function NemoMascot({ expression, size = 112 }: NemoMascotProps) {
  const { colors } = useTheme();
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const duration = expression === 'sleeping' ? 2200 : 1500;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: expression === 'excited' ? -6 : -4,
          duration,
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [bob, expression]);

  const isSleeping = expression === 'sleeping';
  const isConcerned = expression === 'concerned';
  const isExcited = expression === 'excited';
  const bodyWidth = size * 0.78;
  const bodyHeight = size * 0.58;
  const eyeSize = Math.max(5, size * 0.085);
  const pupilSize = Math.max(2, eyeSize * 0.42);

  return (
    <View
      accessible
      accessibilityLabel={expressionLabels[expression]}
      accessibilityRole="image"
      style={{ width: size, height: size * 0.78 }}
    >
      {expressionMarks[expression] ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={[
            styles.markBubble,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              right: size * 0.03,
              top: 0,
              minWidth: size * 0.24,
            },
          ]}
        >
          <Text style={[styles.markText, { color: colors.primary }]}>
            {expressionMarks[expression]}
          </Text>
        </View>
      ) : null}
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[
          styles.fish,
          {
            width: size,
            height: size * 0.72,
            transform: [
              { translateY: bob },
              { rotate: isSleeping ? '-7deg' : isExcited ? '-4deg' : '0deg' },
            ],
          },
        ]}
      >
        <View
          style={[
            styles.tail,
            {
              left: size * 0.69,
              top: size * 0.3,
              borderTopWidth: size * 0.16,
              borderBottomWidth: size * 0.16,
              borderLeftWidth: size * 0.24,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: colors.accent,
            },
          ]}
        />
        <View
          style={[
            styles.body,
            {
              left: size * 0.04,
              top: size * 0.12,
              width: bodyWidth,
              height: bodyHeight,
              borderRadius: size * 0.36,
              backgroundColor: colors.primary,
            },
          ]}
        >
          <View
            style={[
              styles.belly,
              {
                right: size * 0.08,
                width: size * 0.22,
                height: size * 0.37,
                borderRadius: size * 0.12,
                backgroundColor: colors.card,
              },
            ]}
          />
          <View style={[styles.eyes, { gap: size * 0.12, left: size * 0.17 }]}>
            {[0, 1].map((eye) => (
              <View
                key={eye}
                style={[
                  styles.eye,
                  {
                    width: eyeSize,
                    height: isSleeping ? Math.max(2, eyeSize * 0.25) : eyeSize,
                    borderRadius: eyeSize,
                    borderColor: colors.onPrimary,
                    backgroundColor: isSleeping ? 'transparent' : '#FFFFFF',
                    borderBottomColor: isSleeping ? colors.onPrimary : 'transparent',
                    borderBottomWidth: isSleeping ? 2 : 0,
                  },
                ]}
              >
                {!isSleeping ? (
                  <View
                    style={[
                      styles.pupil,
                      {
                        width: pupilSize,
                        height: pupilSize,
                        borderRadius: pupilSize,
                        backgroundColor: colors.onPrimary,
                      },
                    ]}
                  />
                ) : null}
              </View>
            ))}
          </View>
          {isConcerned ? (
            <View
              style={[
                styles.concernedMouth,
                {
                  left: size * 0.27,
                  top: size * 0.4,
                  width: size * 0.16,
                  borderColor: colors.onPrimary,
                },
              ]}
            />
          ) : isExcited ? (
            <View
              style={[
                styles.openMouth,
                {
                  left: size * 0.27,
                  top: size * 0.37,
                  width: size * 0.1,
                  height: size * 0.11,
                  backgroundColor: colors.onPrimary,
                },
              ]}
            />
          ) : isSleeping ? null : (
            <View
              style={[
                styles.smile,
                {
                  left: size * 0.27,
                  top: size * 0.37,
                  width: size * 0.15,
                  height: size * 0.08,
                  borderColor: colors.onPrimary,
                },
              ]}
            />
          )}
          {expression === 'listening' ? (
            <View
              style={[
                styles.listeningFin,
                {
                  right: -size * 0.02,
                  top: size * 0.08,
                  borderBottomColor: colors.accent,
                  borderBottomWidth: size * 0.18,
                  borderLeftWidth: size * 0.09,
                  borderRightWidth: size * 0.09,
                },
              ]}
            />
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fish: {
    position: 'absolute',
    left: 0,
    bottom: 0,
  },
  tail: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  body: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  belly: {
    position: 'absolute',
    top: '18%',
    opacity: 0.78,
  },
  eyes: {
    position: 'absolute',
    top: '30%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  eye: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  pupil: {},
  smile: {
    position: 'absolute',
    borderBottomWidth: 2,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  concernedMouth: {
    position: 'absolute',
    height: 4,
    borderTopWidth: 2,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  openMouth: {
    position: 'absolute',
    borderRadius: 999,
  },
  listeningFin: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  markBubble: {
    position: 'absolute',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 26,
    paddingHorizontal: 7,
    borderWidth: 1,
    borderRadius: 14,
  },
  markText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
