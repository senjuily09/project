import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from './LoadingSpinner';

export const ProtectedRoute = ({ allowedRoles }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner fullScreen label="Verifying session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-slate-900">Access Restricted</h2>
        <p className="mt-1 max-w-md text-sm text-slate-500">
          Your account role ({user?.role}) does not have permission to access this section.
        </p>
      </div>
    );
  }

  return <Outlet />;
};

export const GuestRoute = () => {
  const { isAuthenticated, isSecurity, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading StockFlow..." />;
  }

  if (isAuthenticated) {
    return <Navigate to={isSecurity ? '/inbound' : '/dashboard'} replace />;
  }

  return <Outlet />;
};
