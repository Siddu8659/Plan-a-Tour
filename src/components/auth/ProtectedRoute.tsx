import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

type Props = { children: React.ReactElement };

const ProtectedRoute: React.FC<Props> = ({ children }) => {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-teal-600" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/auth" replace state={{ from: location, gate: true }} />;
  }

  return children;
};

export default ProtectedRoute;
