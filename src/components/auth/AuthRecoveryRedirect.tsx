import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// This component ensures any Supabase recovery link (which includes
// an access token in the URL hash) routes the user to /reset-password
// instead of landing on another page or the homepage.
const AuthRecoveryRedirect = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const hasRecoveryInHash = typeof location.hash === 'string' && (
      location.hash.includes('type=recovery') ||
      location.hash.includes('access_token')
    );

    const params = new URLSearchParams(location.search);
    const hasRecoveryInQuery = params.has('type') && params.get('type') === 'recovery' || params.has('access_token');

    const onResetPage = location.pathname === '/reset-password';

    if ((hasRecoveryInHash || hasRecoveryInQuery) && !onResetPage) {
      // Preserve the hash and search to allow Supabase to parse the token
      const target = `/reset-password${location.search || ''}${location.hash || ''}`;
      navigate(target, { replace: true });
    }
  }, [location, navigate]);

  return null;
};

export default AuthRecoveryRedirect;


