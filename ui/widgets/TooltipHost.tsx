/* eslint-disable react-native/no-inline-styles */
import React, {
  createContext,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  GestureResponderEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

/** What a tooltip asks its host to draw, and how to tell it the bubble closed. */
export type TooltipSpec = {
  /** The tooltip showing it; the same owner showing again just redraws. */
  owner: object;
  node: React.ReactNode;
  onClose: () => void;
};

type TooltipHostValue = {
  /** The host's view, which icons measure themselves against. */
  hostRef: React.RefObject<View | null>;
  hostWidth: number;
  hostHeight: number;
  show: (spec: TooltipSpec) => void;
  /** Takes the bubble of `owner` away, if it is the one showing. */
  hide: (owner: object) => void;
};

/** How far a finger travels before the touch counts as a drag. */
const DRAG_SLOP = 10;

export const TooltipHostContext = createContext<TooltipHostValue | null>(null);

/**
 * The layer a screen's tooltips open in: over everything else in the
 * screen, closed by a tap or a drag anywhere. The bubble is placed once, so
 * a scroll would leave it beside the wrong row. It sits inside the panel or sheet it
 * serves, so it moves with it: an icon measured against it keeps its true
 * place even while the sheet slides, since Reanimated's transforms, which
 * the layout tree does not see, move the host and the icon alike.
 */
export default function TooltipHost({
  children,
  center = false,
}: {
  children: React.ReactNode;
  /** Centres the content vertically in the room the host fills. */
  center?: boolean;
}) {
  const hostRef = useRef<View>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [spec, setSpec] = useState<TooltipSpec | null>(null);
  /**
   * The bubble showing, read outside the state updaters: closing one sets the
   * tooltip's own state, which must not happen while the host renders.
   */
  const specRef = useRef<TooltipSpec | null>(null);
  const apply = useCallback((next: TooltipSpec | null) => {
    specRef.current = next;
    setSpec(next);
  }, []);

  const dismiss = useCallback(() => {
    const current = specRef.current;
    apply(null);
    current?.onClose();
  }, [apply]);

  const touchAt = useRef({ x: 0, y: 0 });
  const touchStarted = (e: GestureResponderEvent) => {
    touchAt.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  };
  const touchMoved = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - touchAt.current.x;
    const dy = e.nativeEvent.pageY - touchAt.current.y;
    if (Math.hypot(dx, dy) > DRAG_SLOP) {
      dismiss();
    }
  };

  const value = useMemo<TooltipHostValue>(
    () => ({
      hostRef,
      hostWidth: size.width,
      hostHeight: size.height,
      show: next => {
        const current = specRef.current;
        apply(next);
        if (current && current.owner !== next.owner) {
          current.onClose();
        }
      },
      hide: owner => {
        if (specRef.current?.owner === owner) {
          apply(null);
        }
      },
    }),
    [size, apply],
  );

  return (
    <TooltipHostContext.Provider value={value}>
      <View
        ref={hostRef}
        collapsable={false}
        style={
          center ? { flexGrow: 1, justifyContent: 'center' } : { flexGrow: 1 }
        }
        onTouchStart={spec ? touchStarted : undefined}
        onTouchMove={spec ? touchMoved : undefined}
        onLayout={e =>
          setSize({
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          })
        }
      >
        {children}
        {!!spec && (
          <Pressable
            testID="tooltip.backdrop"
            accessibilityRole="button"
            onPress={dismiss}
            style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 100 }]}
          >
            {spec.node}
          </Pressable>
        )}
      </View>
    </TooltipHostContext.Provider>
  );
}
