
import React from 'react';
import { AuthProvider } from '@/hooks/useAuth';
import AuthPage from '@/components/auth/AuthPage';
import SEO from '@/components/seo/SEO';

const AuthPageWrapper = () => {
  return (
    <AuthProvider>
      <SEO title="Sign in or sign up" description="Access your Plan a Tour account." path="/auth" noIndex />
      <AuthPage />
    </AuthProvider>
  );
};

export default AuthPageWrapper;
