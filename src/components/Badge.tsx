import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

interface BadgeProps {
  label: string;
  color?: string;
  variant?: 'solid' | 'soft' | 'outline';
  size?: 'sm' | 'md';
}

export function Badge({
  label,
  color = colors.brand,
  variant = 'solid',
  size = 'sm',
}: BadgeProps) {
  const isSm = size === 'sm';
  const bg =
    variant === 'solid'
      ? color
      : variant === 'soft'
      ? `${color}33`
      : 'transparent';
  const fg =
    variant === 'solid' ? colors.textInverse : color;
  const border =
    variant === 'outline' ? color : 'transparent';

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: bg,
          borderColor: border,
          paddingHorizontal: isSm ? spacing.s : spacing.m,
          paddingVertical: isSm ? 3 : 5,
        },
      ]}
    >
      <Text
        style={[
          styles.label,
          {
            color: fg,
            fontSize: isSm ? sizes.xs : sizes.s,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  label: {
    ...typography.eyebrow,
  },
});
