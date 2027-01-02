import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { 
  createRouter, 
  createRoute, 
  createRootRouteWithContext, 
  Outlet, 
  redirect 
} from '@tanstack/react-router'
import { useRouterState, type ErrorComponentProps } from '@tanstack/react-router'
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { safeAuthRedirect } from './authRedirect';
import { toast, Toaster } from 'sonner';
import { ProtectedRoute } from './components/protectedRoute';
import AppNavigation from './components/AppNavigation';
import { useTheme } from './contexts/ThemeContext';
import GlobalErrorScreen from './components/GlobalErrorScreen';
import LoadingIndicator from './components/ui/LoadingIndicator';
import { RouteLoadingContext, useRouteLoading } from './contexts/RouteLoadingContext';

const AuthPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const QuizFlowPage = lazy(() => import('./pages/QuizFlowPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const SubscriptionPage = lazy(() => import('./pages/SubscriptionPage'));
const PaymentCallbackPage = lazy(() => import('./pages/PaymentCallbackPage'));
const PaymentDetailsPage = lazy(() => import('./pages/PaymentDetailsPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const AITutorPage = lazy(() => import('./pages/AITutorPage'));

const LandingPageRoute = () => (
  <Suspense fallback={<main className="route-loading-shell" role="status" aria-live="polite" aria-label="Loading"><LoadingIndicator /></main>}>
    <LandingPage />
  </Suspense>
);

const RootRouteError = ({ error, info }: ErrorComponentProps) => {
  useEffect(() => {
    console.error('A page failed to render:', error, info?.componentStack);
  }, [error, info?.componentStack]);

  return (
    <GlobalErrorScreen
      title="We couldn’t load this page"
      message="A problem stopped this page from opening. Reload to try again. If you were taking a quiz, your saved progress may be restored."
      primaryActionLabel="Reload page"
      onPrimaryAction={() => window.location.reload()}
      secondaryActionLabel="Go to iWanPass home"
      secondaryActionHref="/"
    />
  );
};

const RoutePageReady = ({ onReady }: { onReady: () => void }) => {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
};

const withRouteLoading = (Page: ComponentType) => function LazyRoutePage() {
  const { clearRouteLoaderSkip } = useRouteLoading();

  return (
    <Suspense fallback={<main className="route-loading-shell" role="status" aria-live="polite" aria-label="Loading"><LoadingIndicator /></main>}>
      <Page />
      <RoutePageReady onReady={clearRouteLoaderSkip} />
    </Suspense>
  );
};

const AuthRoutePage = () => {
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading || !user) return;

    const requested = new URLSearchParams(window.location.search).get('redirect');
    window.location.replace(safeAuthRedirect(requested, window.location.origin));
  }, [loading, user]);

  if (loading || user) {
    return <main className="route-loading-shell" role="status" aria-live="polite" aria-label="Loading"><LoadingIndicator /></main>;
  }

  return <AuthPage />;
};

const RoutedContent = () => {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const { user, loading } = useAuth();
  const { theme } = useTheme();
  const accessNoticeShownFor = useRef<string | null>(null);
  const [shouldSkipRouteLoader, setShouldSkipRouteLoader] = useState(false);
  const skipNextRouteLoader = useCallback(() => setShouldSkipRouteLoader(true), []);
  const clearRouteLoaderSkip = useCallback(() => setShouldSkipRouteLoader(false), []);

  useLayoutEffect(() => {
    const authenticated = !loading && Boolean(user);
    document.documentElement.dataset.theme = loading || !authenticated ? 'light' : theme;
  }, [loading, pathname, theme, user]);

  useEffect(() => {
    if (pathname === '/') clearRouteLoaderSkip();
  }, [clearRouteLoaderSkip, pathname]);

  useEffect(() => {
    if (loading || !user || user.user_metadata?.onboarding_completed !== false || pathname === '/auth') return;
    if (accessNoticeShownFor.current === user.id) return;

    const storageKey = `iw-new-user-access-notice:${user.id}`;
    try {
      if (window.localStorage.getItem(storageKey)) {
        accessNoticeShownFor.current = user.id;
        return;
      }
      window.localStorage.setItem(storageKey, 'shown');
    } catch {
      // Still show the notice when browser storage is unavailable.
    }

    accessNoticeShownFor.current = user.id;
    toast.info('Your three-day trial includes AI-generated and PDF quizzes. AI Tutor and past questions require a paid exam plan.', { duration: 5000 });
  }, [loading, pathname, user]);

  return (
    <RouteLoadingContext.Provider value={{ shouldSkipRouteLoader, skipNextRouteLoader, clearRouteLoaderSkip }}>
      <>
        {pathname !== '/' && pathname !== '/auth' && pathname !== '/payment' && <AppNavigation pathname={pathname} />}
        <Outlet />
      </>
    </RouteLoadingContext.Provider>
  );
};


// 1. Define the Context Interface
// This tells the router what to expect in the context
interface MyRouterContext {
  auth: {
    isAuthenticated: boolean;
    user: any; // Replace 'any' with your User type
    isLoading: boolean;
  };
}

// 2. Define root route with Context
// We use createRootRouteWithContext so child routes know about 'auth'
const rootRoute = createRootRouteWithContext<MyRouterContext>()({
  errorComponent: RootRouteError,
  component: () => (
    <AuthProvider>
      <RoutedContent />
      <Toaster />
    </AuthProvider>
  ),
});

// 3. Protected route
const protectedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'protected',
  component: ProtectedRoute, // component now handles auth logic
});


// 4. Define normal routes
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPageRoute,
});

const dashboardRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/dashboard',
  component: withRouteLoading(DashboardPage),
});

export const quizRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/quiz',
  validateSearch: (search) => ({
    quizId: typeof search.quizId === 'string' ? search.quizId : undefined,
  }),
  component: withRouteLoading(QuizFlowPage),
});

const settingsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/settings',
  component: withRouteLoading(SettingsPage),
});

const aiTutorRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/ai-tutor',
  validateSearch: (search) => ({
    prompt: typeof search.prompt === 'string' ? search.prompt : undefined,
  }),
  component: withRouteLoading(AITutorPage),
});

const adminRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/uzorisadmin',
  component: withRouteLoading(AdminPage),
});

const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth',
  validateSearch: (search) => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
    mode: search.mode === 'signup' || search.mode === 'forgot' ? search.mode : undefined,
  }),
  component: withRouteLoading(AuthRoutePage),
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: withRouteLoading(ResetPasswordPage),
});

const subscriptionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/subscription',
  component: withRouteLoading(SubscriptionPage),
});

const paymentDetailsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment',
  validateSearch: (search) => ({
    plan: typeof search.plan === 'string' ? search.plan : undefined,
    period: typeof search.period === 'string' ? search.period : undefined,
  }),
  component: withRouteLoading(PaymentDetailsPage),
});

const paymentCallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/payment/callback',
  component: withRouteLoading(PaymentCallbackPage),
});

// 5. Build route tree
const routeTree = rootRoute.addChildren([
  indexRoute,
  protectedRoute.addChildren([dashboardRoute, quizRoute, aiTutorRoute, settingsRoute, adminRoute]),
  authRoute,
  resetPasswordRoute,
  subscriptionRoute,
  paymentDetailsRoute,
  paymentCallbackRoute,
]);

// 6. Create router
// We provide a default context here (it will be overridden in your main.tsx/App.tsx)
export const router = createRouter({
  routeTree,
});

// 7. Type safety registration
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
