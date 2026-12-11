/* eslint-disable react-native/no-inline-styles */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { BackHandler, View, ViewStyle } from 'react-native';
import { isEqual } from 'lodash';

import { ContextAppLoaded } from '@app/context';
import { useOptionsPanel } from '@app/context/optionsPanel';
import { expandTabBar } from '@app/navigation/tabBarScroll';
import { duration } from '@app/theme/motion';
import { getVersion } from 'react-native-device-info';
import {
  readTourSeen,
  TourKind,
  writeTourSeen,
} from '@app/services/TourSeenImpl';
import {
  readWhatsNewSeen,
  writeWhatsNewSeen,
} from '@app/services/WhatsNewSeenImpl';
import { showsWhatsNew } from '@app/releases/whatsNew';

export type TourTargetId =
  | 'balance'
  | 'sync'
  | 'receive'
  | 'send'
  | 'swap'
  | 'menu'
  | 'seed'
  | 'seedCard'
  | 'transparent';

export type TourRect = { x: number; y: number; width: number; height: number };

type Spot =
  { kind: 'measuring' } | { kind: 'shown'; of: TourTargetId; rect: TourRect };

export type TourRun =
  | { kind: 'idle' }
  | { kind: 'whatsNew' }
  | {
      kind: 'running';
      tour: TourKind;
      steps: ReadonlyArray<TourTargetId>;
      index: number;
      spot: Spot;
    };

type Home = { focused: boolean; transparent: boolean };

/** What can open over History on arrival, in this order. */
type Arrival = TourKind | 'whatsNew';

const INITIAL: ReadonlyArray<TourTargetId> = [
  'balance',
  'sync',
  'receive',
  'send',
  'swap',
  'menu',
];

/** The first step waits for History's notices to drop in. */
const START_WAIT = duration.base + duration.sheet;
/** The seed step waits for the options panel to fade in. */
const PANEL_WAIT = duration.medium + duration.fast;
const STEP_WAIT = 40;

/** The steps of a tour among the mounted targets: the seed's card, else its tile in the menu, and no seed step in a view-only wallet. */
export function tourSteps(
  tour: TourKind,
  mounted: ReadonlySet<TourTargetId>,
  readOnly: boolean,
): ReadonlyArray<TourTargetId> {
  if (tour === 'transparent') {
    return mounted.has('transparent') ? ['transparent'] : [];
  }
  const steps = INITIAL.filter(id => mounted.has(id));
  if (mounted.has('seedCard')) {
    return [...steps, 'seedCard'];
  }
  return readOnly ? steps : [...steps, 'seed'];
}

/** A running tour's steps after a target mounted or left, on the same step. */
export function restep(
  run: TourRun,
  mounted: ReadonlySet<TourTargetId>,
  readOnly: boolean,
): TourRun {
  if (run.kind !== 'running') {
    return run;
  }
  const steps = tourSteps(run.tour, mounted, readOnly);
  const index = steps.indexOf(run.steps[run.index]);
  return index < 0 || isEqual(steps, run.steps)
    ? run
    : { ...run, steps, index };
}

/** How this launch came: unknown until the settings are read. */
type Install = 'unknown' | 'fresh' | 'update';

const installListeners = new Set<() => void>();
let install: Install = 'unknown';

/** Tells History's arrivals whether the app was just installed: the tour then, the news after an update. */
export function markInstall(fresh: boolean): void {
  install = fresh ? 'fresh' : 'update';
  installListeners.forEach(listener => listener());
}

const subscribeInstall = (listener: () => void) => {
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
};
const readInstall = () => install;

type TourApi = {
  register: (
    id: TourTargetId,
    node: React.RefObject<View | null>,
  ) => () => void;
  startInitial: () => void;
  reportHome: (home: Home) => void;
};

type TourStage = {
  run: TourRun;
  width: number;
  height: number;
  next: () => void;
  back: () => void;
  finish: () => void;
};

const TourApiContext = createContext<TourApi | null>(null);
const TourStageContext = createContext<TourStage>({
  run: { kind: 'idle' },
  width: 0,
  height: 0,
  next: () => {},
  back: () => {},
  finish: () => {},
});

/** Holds the tour's targets and steps over the wallet section, the layer its spotlight is measured against. */
export function SpotlightTourProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { readOnly } = useContext(ContextAppLoaded);
  const readOnlyRef = useRef(readOnly);
  useEffect(() => {
    readOnlyRef.current = readOnly;
  }, [readOnly]);
  const panel = useOptionsPanel();
  const hostRef = useRef<View>(null);
  const targets = useRef(new Map<TourTargetId, React.RefObject<View | null>>());
  const installed = useSyncExternalStore(subscribeInstall, readInstall);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [run, setRun] = useState<TourRun>({ kind: 'idle' });
  const [home, setHome] = useState<Home>({
    focused: false,
    transparent: false,
  });
  const [want, setWant] = useState<Record<Arrival, boolean>>({
    initial: false,
    whatsNew: false,
    transparent: false,
  });
  const [arrivals, setArrivals] = useState<'unread' | 'reading' | 'read'>(
    'unread',
  );
  const [transparentChecked, setTransparentChecked] = useState(false);

  const finish = useCallback(() => setRun({ kind: 'idle' }), []);
  const next = useCallback(
    () =>
      setRun(r =>
        r.kind !== 'running'
          ? r
          : r.index + 1 < r.steps.length
            ? { ...r, index: r.index + 1 }
            : { kind: 'idle' },
      ),
    [],
  );
  const back = useCallback(
    () =>
      setRun(r =>
        r.kind === 'running' && r.index > 0 ? { ...r, index: r.index - 1 } : r,
      ),
    [],
  );

  useEffect(() => {
    if (installed === 'unknown' || arrivals !== 'unread') {
      return;
    }
    setArrivals('reading');
    (async () => {
      const current = getVersion();
      if (installed === 'fresh') {
        await writeWhatsNewSeen(current);
        if (!(await readTourSeen('initial'))) {
          setWant(w => ({ ...w, initial: true }));
        }
      } else if (showsWhatsNew(current, await readWhatsNewSeen())) {
        setWant(w => ({ ...w, whatsNew: true }));
      }
      setArrivals('read');
    })();
  }, [installed, arrivals]);

  useEffect(() => {
    if (!home.transparent || transparentChecked || arrivals !== 'read') {
      return;
    }
    setTransparentChecked(true);
    readTourSeen('transparent').then(seen => {
      if (!seen) {
        setWant(w => ({ ...w, transparent: true }));
      }
    });
  }, [home.transparent, transparentChecked, arrivals]);

  useEffect(() => {
    if (run.kind !== 'idle' || !home.focused) {
      return;
    }
    const arrival: Arrival | 'none' = want.initial
      ? 'initial'
      : want.whatsNew
        ? 'whatsNew'
        : want.transparent && home.transparent
          ? 'transparent'
          : 'none';
    if (arrival === 'none') {
      return;
    }
    setWant(w => ({ ...w, [arrival]: false }));
    if (arrival === 'whatsNew') {
      setRun({ kind: 'whatsNew' });
      return;
    }
    const tour = arrival;
    const steps = tourSteps(tour, new Set(targets.current.keys()), readOnly);
    if (steps.length === 0) {
      return;
    }
    writeTourSeen(tour);
    expandTabBar();
    setRun({
      kind: 'running',
      tour,
      steps,
      index: 0,
      spot: { kind: 'measuring' },
    });
  }, [run.kind, home.focused, home.transparent, want, readOnly]);

  const tourKind = run.kind === 'running' ? run.tour : 'none';
  useEffect(() => {
    if (
      tourKind !== 'none' &&
      (!home.focused || (tourKind === 'transparent' && !home.transparent))
    ) {
      finish();
    }
  }, [tourKind, home.focused, home.transparent, finish]);

  const step: TourTargetId | 'none' =
    run.kind === 'running' ? run.steps[run.index] : 'none';
  const spotless = run.kind === 'running' && run.spot.kind === 'measuring';
  const spotlessRef = useRef(spotless);
  useEffect(() => {
    spotlessRef.current = spotless;
  }, [spotless]);
  const { open: openPanel, close: closePanel } = panel;

  useEffect(() => {
    if (step === 'none') {
      return;
    }
    if (step === 'seed') {
      openPanel();
    }
    const wait =
      step === 'seed'
        ? PANEL_WAIT
        : spotlessRef.current
          ? START_WAIT
          : STEP_WAIT;
    const timer = setTimeout(() => {
      const node = targets.current.get(step)?.current;
      const host = hostRef.current;
      if (!node || !host) {
        next();
        return;
      }
      node.measureLayout(
        host,
        (x, y, width, height) =>
          setRun(r =>
            r.kind === 'running' && r.steps[r.index] === step
              ? {
                  ...r,
                  spot: {
                    kind: 'shown',
                    of: step,
                    rect: { x, y, width, height },
                  },
                }
              : r,
          ),
        next,
      );
    }, wait);
    return () => {
      clearTimeout(timer);
      if (step === 'seed') {
        closePanel();
      }
    };
  }, [step, next, openPanel, closePanel]);

  const panelLeft =
    run.kind === 'running' &&
    run.spot.kind === 'shown' &&
    run.spot.of === 'seed' &&
    step === 'seed' &&
    panel.kind !== 'open';
  useEffect(() => {
    if (panelLeft) {
      finish();
    }
  }, [panelLeft, finish]);

  const running = run.kind === 'running';
  useEffect(() => {
    if (!running) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      finish();
      return true;
    });
    return () => sub.remove();
  }, [running, finish]);

  const api = useMemo<TourApi>(() => {
    const remount = () =>
      setRun(r =>
        restep(r, new Set(targets.current.keys()), readOnlyRef.current),
      );
    return {
      register: (id, node) => {
        targets.current.set(id, node);
        remount();
        return () => {
          if (targets.current.get(id) === node) {
            targets.current.delete(id);
            remount();
          }
        };
      },
      startInitial: () => setWant(w => ({ ...w, initial: true })),
      reportHome: reported =>
        setHome(h =>
          h.focused === reported.focused &&
          h.transparent === reported.transparent
            ? h
            : reported,
        ),
    };
  }, []);

  const stage = useMemo<TourStage>(
    () => ({ run, width: size.width, height: size.height, next, back, finish }),
    [run, size, next, back, finish],
  );

  return (
    <TourApiContext.Provider value={api}>
      <TourStageContext.Provider value={stage}>
        <View
          ref={hostRef}
          collapsable={false}
          style={{ flex: 1 }}
          onLayout={e =>
            setSize({
              width: e.nativeEvent.layout.width,
              height: e.nativeEvent.layout.height,
            })
          }
        >
          {children}
        </View>
      </TourStageContext.Provider>
    </TourApiContext.Provider>
  );
}

/** Starts the initial tour the next time History is in front. */
export function useStartInitialTour(): () => void {
  const api = useContext(TourApiContext);
  return api ? api.startInitial : () => {};
}

/** The running tour and its controls, for the overlay that draws it. */
export function useTourStage(): TourStage {
  return useContext(TourStageContext);
}

/** Tells the tour whether History is in front and holds transparent funds. */
export function useTourHome(focused: boolean, transparent: boolean): void {
  const api = useContext(TourApiContext);
  useEffect(() => {
    api?.reportHome({ focused, transparent });
  }, [api, focused, transparent]);
  useEffect(
    () => () => api?.reportHome({ focused: false, transparent: false }),
    [api],
  );
}

/** Marks its children as a step of the tour while `active`. */
export function TourTarget({
  id,
  active = true,
  style,
  children,
}: {
  id: TourTargetId;
  active?: boolean;
  style?: ViewStyle;
  children: React.ReactNode;
}) {
  const api = useContext(TourApiContext);
  const ref = useRef<View>(null);
  useEffect(() => {
    if (!api || !active) {
      return;
    }
    return api.register(id, ref);
  }, [api, active, id]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
