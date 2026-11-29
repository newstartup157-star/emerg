import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { User, UserRole } from '../lib/api';

interface Props {
  user: User | null;
  loading: boolean;
  requiredRole: UserRole;
  onToast: (msg: string) => void;
  children: React.ReactElement;
}

export const ProtectedRoute: React.FC<Props> = ({
  user,
  loading,
  requiredRole,
  onToast,
  children,
}) => {
  const location = useLocation();

  useEffect(() => {
    if (!loading && user && user.role !== requiredRole && user.role !== 'admin') {
      onToast(
        user.role === 'buyer'
          ? 'Access denied: You are logged in as a Buyer. Redirecting to Buyer dashboard.'
          : 'अनुमति नहीं: आप दुकानदार के रूप में लॉगिन हैं। दुकानदार डैशबोर्ड पर भेजा जा रहा है।'
      );
    }
  }, [loading, user, requiredRole, onToast]);

  if (loading) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-[#7A6371] dark:text-[#BCA3B1]">
          <div className="w-10 h-10 border-4 border-[#A23B66] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold">Loading General-ly...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const redirectLogin = requiredRole === 'shopkeeper' ? '/shopkeeper/login' : '/buyer/login';
    return <Navigate to={redirectLogin} state={{ from: location }} replace />;
  }

  if (user.role !== requiredRole && user.role !== 'admin') {
    const targetDashboard = user.role === 'buyer' ? '/buyer/dashboard' : '/shopkeeper/dashboard';
    return <Navigate to={targetDashboard} replace />;
  }

  return children;
};
