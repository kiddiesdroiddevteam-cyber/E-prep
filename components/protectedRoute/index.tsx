import { Outlet, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import LoadingIndicator from '../ui/LoadingIndicator';

export const ProtectedRoute: React.FC = () => {
  const { user, loading, signingOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      if (signingOut) {
        navigate({ to: '/', replace: true });
      } else {
        const authUrl = new URL('/auth', window.location.origin);
        authUrl.searchParams.set('redirect', `${window.location.pathname}${window.location.search}`);
        window.location.replace(authUrl.href);
      }
    }
  }, [loading, navigate, signingOut, user]);

  // Optional: show spinner while auth state is loading
  if (loading) {
    return <main className="route-loading-shell" role="status" aria-live="polite" aria-label="Loading"><LoadingIndicator /></main>;
  }

  return user ? <Outlet /> : null;
};
