import { ForwardedRef, ReactElement } from 'react';
import { Pressable, PressableProps, StyleProp, StyleSheet, ViewInstance, ViewStyle } from 'react-native';

export interface AppPressableProps extends PressableProps {
  pressedOpacity?: number;
  ref?: ForwardedRef<ViewInstance>;
}

export function AppPressable({
  children,
  style,
  pressedOpacity = 0.4,
  ref,
  ...props
}: AppPressableProps): ReactElement {
  return (
    <Pressable
      ref={ref}
      style={({ pressed }) =>
        StyleSheet.flatten([{ opacity: pressed ? pressedOpacity : 1 }, style as StyleProp<ViewStyle>])
      }
      {...props}>
      {children}
    </Pressable>
  );
}
