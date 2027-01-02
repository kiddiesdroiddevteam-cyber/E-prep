import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useAuth } from '@/contexts/AuthContext';
import BrandLogo from '@/components/BrandLogo';
import { useRouteLoading } from '@/contexts/RouteLoadingContext';

type AppNavigationProps = { pathname: string };

const learnerLinks = [
  { to: '/dashboard' as const, label: 'Dashboard' },
  { to: '/quiz' as const, label: 'Quizzes' },
  { to: '/ai-tutor' as const, label: 'AI tutor' },
  { to: '/settings' as const, label: 'Settings' },
];

const publicLinks = [
  { to: '/' as const, label: 'Home' },
  { to: '/subscription' as const, label: 'Exam access' },
  { to: '/auth' as const, label: 'Log in' },
];

const guestLandingLinks = [publicLinks[2]];

const AppNavigation = ({ pathname }: AppNavigationProps) => {
  const { user, loading } = useAuth();
  const isAuthenticated = !loading && Boolean(user);
  const { skipNextRouteLoader } = useRouteLoading();
  const [isOpen, setIsOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const links = isAuthenticated
    ? learnerLinks
    : pathname === '/'
      ? loading ? [] : guestLandingLinks
      : loading ? publicLinks.slice(0, 2) : publicLinks;

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) menuButtonRef.current?.focus();
      wasOpenRef.current = false;
      return;
    }

    wasOpenRef.current = true;
    const drawer = drawerRef.current;
    const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = drawer?.querySelectorAll<HTMLElement>(focusableSelector);
    focusable?.[0]?.focus();
    const backgroundMains = Array.from(document.querySelectorAll<HTMLElement>('main'));
    const previousInertValues = backgroundMains.map(main => main.inert);
    backgroundMains.forEach(main => { main.inert = true; });

    const manageKeyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !drawer) return;
      const items = Array.from(drawer.querySelectorAll<HTMLElement>(focusableSelector));
      if (!items.length) {
        event.preventDefault();
        drawer.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === drawer)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', manageKeyboard);
    return () => {
      document.removeEventListener('keydown', manageKeyboard);
      backgroundMains.forEach((main, index) => { main.inert = previousInertValues[index]; });
    };
  }, [isOpen]);

  useEffect(() => setIsOpen(false), [pathname]);

  useEffect(() => {
    if (!isAuthenticated || pathname === '/') return;
    const closeOnDesktop = () => {
      if (window.matchMedia('(min-width: 960px)').matches) setIsOpen(false);
    };
    closeOnDesktop();
    window.addEventListener('resize', closeOnDesktop);
    return () => window.removeEventListener('resize', closeOnDesktop);
  }, [pathname, isAuthenticated]);

  return (
    <>
      <header className={`learning-header app-navigation-header${isAuthenticated && pathname !== '/' ? ' app-navigation-header--signed-in' : ''}`}>
        <div className="learning-header-inner app-navigation-inner">
          <Link
            to="/"
            aria-label="iWanPass home"
            onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) skipNextRouteLoader(); }}
            className="app-navigation-brand"
          >
            <BrandLogo />
          </Link>
          <div className="learning-nav app-navigation-actions">
            <nav className="app-navigation-desktop-links" aria-label={isAuthenticated ? 'Study pages' : 'Main navigation'}>
              {!loading && pathname === '/' && !isAuthenticated && (
                <Link
                  to="/auth"
                  search={{ mode: 'signup' }}
                  onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) skipNextRouteLoader(); }}
                  className="app-navigation-desktop-link app-navigation-desktop-link--signup"
                >
                  Sign up
                </Link>
              )}
              {links.map(item => {
                const active = pathname === item.to;
                const isLandingPrimary = pathname === '/' && !isAuthenticated && item.to === '/auth';
                return (
                  <Link key={item.to} to={item.to} onClick={event => { if (!active && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) skipNextRouteLoader(); }} aria-current={active ? 'page' : undefined} className={`app-navigation-desktop-link${isLandingPrimary ? ' app-navigation-desktop-link--primary' : ''}`}>
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            {!loading && pathname === '/' && !isAuthenticated && (
              <Link
                to="/auth"
                search={{ mode: 'signup' }}
                onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) skipNextRouteLoader(); }}
                className="app-navigation-mobile-signup"
              >
                Sign up
              </Link>
            )}
            {!loading && pathname === '/' && !isAuthenticated && (
              <Link
                to="/auth"
                onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) skipNextRouteLoader(); }}
                className="app-navigation-mobile-shortcut"
              >
                Log in
              </Link>
            )}
            {(pathname !== '/' || isAuthenticated) && (
              <button
                ref={menuButtonRef}
                type="button"
                aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-controls="app-navigation-menu"
                aria-expanded={isOpen}
                onClick={() => setIsOpen(value => !value)}
                className="app-navigation-menu-button"
              >
                {isOpen ? <CloseRoundedIcon /> : <MenuRoundedIcon />}
              </button>
            )}
          </div>
        </div>
      </header>

      {isOpen && (
        <div className="app-navigation-backdrop" onClick={() => setIsOpen(false)}>
          <aside
            ref={drawerRef}
            id="app-navigation-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            className="app-navigation-drawer"
            onClick={event => event.stopPropagation()}
          >
            <div className="app-navigation-drawer-heading">
              <div><h2>{isAuthenticated ? 'Your study space' : 'iWanPass'}</h2></div>
              <button type="button" aria-label="Close navigation menu" onClick={() => setIsOpen(false)}><CloseRoundedIcon /></button>
            </div>
            <nav className="app-navigation-links" aria-label="Pages">
              {!loading && pathname === '/' && !isAuthenticated && (
                <Link
                  to="/auth"
                  search={{ mode: 'signup' }}
                  onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) skipNextRouteLoader(); setIsOpen(false); }}
                  className="app-navigation-link"
                >
                  <span>Sign up</span>
                </Link>
              )}
              {links.map(item => {
                const active = pathname === item.to;
                return (
                  <Link key={item.to} to={item.to} onClick={event => { if (!active && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) skipNextRouteLoader(); setIsOpen(false); }} aria-current={active ? 'page' : undefined} className="app-navigation-link">
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            {!isAuthenticated && <p className="app-navigation-note">Your exam preparation, all in one place.</p>}
          </aside>
        </div>
      )}
    </>
  );
};

export default AppNavigation;
