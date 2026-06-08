import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import PageTransition from './components/page-transition';
import { NotificationProvider } from './contexts/notifications';
import { NotificationToasts } from './components/notification-toasts';

const Landing     = lazy(() => import('./pages/landing/Landing'));
const Login       = lazy(() => import('./pages/auth/Login'));
const Signup      = lazy(() => import('./pages/auth/Signup'));
const Verify      = lazy(() => import('./pages/auth/Verify'));
const CheckEmail  = lazy(() => import('./pages/auth/CheckEmail'));
const GooglePopupCallback = lazy(() => import('./pages/auth/GooglePopupCallback'));
const Test        = lazy(() => import('./pages/test/Test'));
const Dashboard   = lazy(() => import('./pages/dashboard/Dashboard'));
const History     = lazy(() => import('./pages/history/History'));
const Themes      = lazy(() => import('./pages/themes/Themes'));
const ThemeEditor = lazy(() => import('./pages/themes/ThemeEditor'));
const SharedTheme = lazy(() => import('./pages/themes/SharedTheme'));
const Duel        = lazy(() => import('./pages/duel/Duel'));
const Ghost       = lazy(() => import('./pages/ghost/Ghost'));
const Privacy     = lazy(() => import('./pages/legal/Privacy'));
const Terms       = lazy(() => import('./pages/legal/Terms'));
const NotFound    = lazy(() => import('./pages/not-found/NotFound'));
const Friends     = lazy(() => import('./pages/friends/Friends'));
const FriendsAdd  = lazy(() => import('./pages/friends/FriendsAdd'));
const Race        = lazy(() => import('./pages/ghost/Race'));

function PageLoader() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        color: 'var(--tr-color-fg-dim)',
        background: 'var(--tr-color-bg)',
        font: 'var(--tr-font-caption)',
      }}
    >
      Loading...
    </div>
  );
}

function RouteView({ children }: { children: ReactNode }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageLoader />}>
        {children}
      </Suspense>
    </PageTransition>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <NotificationProvider>
      <NotificationToasts />
      <Routes>
        <Route path="/" element={<RouteView><Landing /></RouteView>} />
        <Route path="/login" element={<RouteView><Login /></RouteView>} />
        <Route path="/signup" element={<RouteView><Signup /></RouteView>} />
        <Route path="/auth/check-email" element={<RouteView><CheckEmail /></RouteView>} />
        <Route path="/auth/verify" element={<RouteView><Verify /></RouteView>} />
        <Route path="/auth/google-popup-callback" element={<RouteView><GooglePopupCallback /></RouteView>} />
        <Route path="/test" element={<RouteView><Test /></RouteView>} />
        <Route path="/duel" element={<RouteView><Duel /></RouteView>} />
        <Route path="/duel/:roomCode" element={<RouteView><Duel /></RouteView>} />
        <Route path="/ghost" element={<RouteView><Ghost /></RouteView>} />
        <Route path="/dashboard" element={<RouteView><Dashboard /></RouteView>} />
        <Route path="/history" element={<RouteView><History /></RouteView>} />
        <Route path="/themes" element={<RouteView><Themes /></RouteView>} />
        <Route path="/themes/editor" element={<RouteView><ThemeEditor /></RouteView>} />
        <Route path="/themes/shared/:themeId" element={<RouteView><SharedTheme /></RouteView>} />
        <Route path="/privacy" element={<RouteView><Privacy /></RouteView>} />
        <Route path="/terms" element={<RouteView><Terms /></RouteView>} />
        <Route path="/friends" element={<RouteView><Friends /></RouteView>} />
        <Route path="/friends/add/:code" element={<RouteView><FriendsAdd /></RouteView>} />
        <Route path="/race/:friendId" element={<RouteView><Race /></RouteView>} />
        <Route path="*" element={<RouteView><NotFound /></RouteView>} />
      </Routes>
      </NotificationProvider>
    </BrowserRouter>
  );
}
