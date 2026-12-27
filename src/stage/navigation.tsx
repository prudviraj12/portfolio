'use client';

import Link, { type LinkProps } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type AnchorHTMLAttributes,
  type ReactNode,
} from 'react';
import { stage, TIMING } from './runtime/stage';
import { loadScene } from './scenes';
import { setStage, stageState } from './store';
import { PROJECT_KEYS, ROUTE_KEYS, routeKeyFromPath, STAGE_THEMES, type RouteKey } from './themes';

interface StageNavigation {
  /** Travel to a page through the metal. Safe to call repeatedly; the last call wins. */
  navigate: (href: string) => void;
  /** Fetch the page, its scene and its form before they are needed. */
  prepare: (href: string) => void;
}

const NavigationContext = createContext<StageNavigation | null>(null);

const pathOf = (href: string): string => href.split(/[?#]/)[0] || '/';

const isProject = (key: RouteKey): boolean => (PROJECT_KEYS as readonly string[]).includes(key);
const pathFor = (key: RouteKey): string =>
  key === 'home' ? '/' : (isProject(key) ? '/projects/' : '/') + key;

/** Whether this visitor can spare a few hundred kilobytes for pages that may never be opened. */
function hasRoom(): boolean {
  const line = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (line?.saveData || /2g|3g/.test(line?.effectiveType ?? '')) return false;
  return window.matchMedia('(pointer: fine)').matches;
}

function setPhase(phase: 'departing' | 'arriving' | null): void {
  if (phase) document.documentElement.dataset.phase = phase;
  else delete document.documentElement.dataset.phase;
}

export function StageNavigationProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const token = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const previous = useRef<string | null>(null);
  const viaHistory = useRef(false);
  /** A page has been requested from the router and has not arrived yet. */
  const inFlight = useRef(false);
  const prepared = useRef(new Set<string>());

  const prepare = useCallback(
    (href: string) => {
      const path = pathOf(href);
      const key = routeKeyFromPath(path);
      void loadScene(key);
      stage.director?.baker.request(STAGE_THEMES[key].shape).catch(() => {});
      if (prepared.current.has(path)) return;
      prepared.current.add(path);
      router.prefetch(href);
    },
    [router],
  );

  /*
   * When this page has been quiet for a while, the pages behind the dock are fetched one after the other, and the six
   * projects as soon as somebody looks at the selection. A click then only has to change the metal.
   */
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !hasRoom()) return;
    let timer = 0;
    const keys = ROUTE_KEYS.filter(
      (key) => key !== 'lost' && (!isProject(key) || pathname.startsWith('/projects')),
    );
    const next = (): void => {
      const key = keys.shift();
      if (!key) return;
      const path = pathFor(key);
      if (path !== pathname && !prepared.current.has(path)) {
        prepared.current.add(path);
        router.prefetch(path);
        if (stageState().mode === 'webgl') void loadScene(key)?.catch(() => {});
      }
      timer = window.setTimeout(next, 260);
    };
    timer = window.setTimeout(next, 4200);
    return () => window.clearTimeout(timer);
  }, [pathname, router]);

  const navigate = useCallback(
    (href: string) => {
      const path = pathOf(href);
      if (path === window.location.pathname) {
        /* Asked to stay: drop whatever was under way. */
        token.current++;
        window.clearTimeout(timer.current);
        if (stageState().phase === 'departing') stage.cancel();
        setPhase(null);
        if (inFlight.current) {
          /* The router keeps only the latest request, so asking for this page withdraws the other one. */
          inFlight.current = false;
          startTransition(() => router.replace(href));
        } else if (href.includes('#')) router.push(href);
        else window.scrollTo({ top: 0, behavior: stageState().motion === 'reduced' ? 'auto' : 'smooth' });
        return;
      }
      const mine = ++token.current;
      window.clearTimeout(timer.current);
      prepare(href);
      stage.depart(routeKeyFromPath(path));
      setPhase('departing');
      const wait =
        stageState().motion === 'reduced' || stageState().mode !== 'webgl' ? 90 : TIMING.depart * 1000;
      timer.current = window.setTimeout(() => {
        if (mine !== token.current) return;
        inFlight.current = true;
        startTransition(() => router.push(href));
      }, wait);
    },
    [prepare, router],
  );

  useEffect(() => {
    const onPop = (): void => {
      viaHistory.current = true;
      inFlight.current = false;
      /* Back during a departure cancels the pending push instead of racing it. */
      token.current++;
      window.clearTimeout(timer.current);
      if (stageState().phase === 'departing') stage.cancel();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  /* The new page is in the document. */
  useEffect(() => {
    const from = previous.current;
    previous.current = pathname;
    inFlight.current = false;
    if (from === null) {
      setStage({ route: routeKeyFromPath(pathname) });
      return;
    }
    if (from === pathname) return;
    stage.arrive(routeKeyFromPath(pathname));
    setPhase('arriving');
    const done = window.setTimeout(() => setPhase(null), 700);

    /* Focus follows the visitor: back returns to the link they left through, forward goes to the title. */
    const back = viaHistory.current;
    viaHistory.current = false;
    const frame = requestAnimationFrame(() => {
      if (document.querySelector('dialog[open]')) return;
      const origin = back
        ? document.querySelector<HTMLElement>(`main a[href="${CSS.escape(from).replace(/\\\//g, '/')}"]`)
        : null;
      const target = origin ?? document.querySelector<HTMLElement>('main h1');
      if (!target) return;
      if (!target.matches('a,button') && !target.hasAttribute('tabindex'))
        target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
    return () => {
      window.clearTimeout(done);
      cancelAnimationFrame(frame);
    };
  }, [pathname]);

  const value = useMemo(() => ({ navigate, prepare }), [navigate, prepare]);
  return <NavigationContext value={value}>{children}</NavigationContext>;
}

export function useStageNavigation(): StageNavigation {
  const value = useContext(NavigationContext);
  if (!value) throw new Error('useStageNavigation needs StageNavigationProvider');
  return value;
}

type StageLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> &
  Pick<LinkProps, 'replace' | 'scroll'> & {
    href: string;
    /** Show the destination's form while the link is hovered or focused. */
    preview?: boolean;
    children: ReactNode;
  };

/** A real link that also drives the metal. Works as a plain link when scripts are unavailable. */
export function StageLink({
  href,
  preview = false,
  children,
  onPointerEnter,
  onFocus,
  onBlur,
  onPointerLeave,
  onPointerMove,
  onPointerDown,
  ...rest
}: StageLinkProps) {
  const { navigate, prepare } = useStageNavigation();
  /* The link slid under a pointer that rests. Nobody pointed at it, so the metal waits for a real movement. */
  const arrived = useRef(false);
  const key = routeKeyFromPath(href);
  return (
    <Link
      href={href}
      prefetch={false}
      onNavigate={(event) => {
        event.preventDefault();
        navigate(href);
      }}
      onPointerEnter={(event) => {
        arrived.current = event.movementX === 0 && event.movementY === 0;
        if (!arrived.current) {
          prepare(href);
          if (preview && event.pointerType !== 'touch') stage.preview(key);
        }
        onPointerEnter?.(event);
      }}
      onPointerMove={(event) => {
        if (arrived.current && (event.movementX !== 0 || event.movementY !== 0)) {
          arrived.current = false;
          prepare(href);
          if (preview && event.pointerType !== 'touch') stage.preview(key);
        }
        onPointerMove?.(event);
      }}
      onPointerLeave={(event) => {
        if (preview && event.pointerType !== 'touch' && stageState().preview === key) stage.preview(null);
        onPointerLeave?.(event);
      }}
      onPointerDown={(event) => {
        prepare(href);
        stage.press();
        onPointerDown?.(event);
      }}
      onFocus={(event) => {
        prepare(href);
        if (preview && event.currentTarget.matches(':focus-visible')) stage.preview(key);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        if (preview && stageState().preview === key) stage.preview(null);
        onBlur?.(event);
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
