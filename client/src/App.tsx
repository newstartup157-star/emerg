import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { apiFetch, setAuthToken, type User } from './lib/api';
import { ThemeProvider } from './lib/theme';
import type { UiLanguage } from './i18n/translations';
import { LandingPage } from './pages/LandingPage';
import { BuyerLoginPage } from './pages/customer/BuyerLoginPage';
import { BuyerSignupPage } from './pages/customer/BuyerSignupPage';
import { BuyerDashboardPage } from './pages/customer/BuyerDashboardPage';
import { ShopkeeperLoginPage } from './pages/shopkeeper/ShopkeeperLoginPage';
import { ShopkeeperSignupPage } from './pages/shopkeeper/ShopkeeperSignupPage';
import { ShopkeeperDashboardPage } from './pages/shopkeeper/ShopkeeperDashboardPage';
import { AdminPanel } from './pages/admin/AdminPanel';
import { ScribePage } from './pages/ScribePage';
import { ProtectedRoute } from './components/ProtectedRoute';

export function App() {
  const [lang, setLang] = useState<UiLanguage>('en');
  const [user, setUser] = useState<User | null>(null);
  const [defaultAddress, setDefaultAddress] = useState('B-42, Lajpat Nagar II, New Delhi');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4500);
  }, []);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'en' ? 'hi' : 'en'));
  }, []);

  // Check existing session on boot
  useEffect(() => {
    apiFetch<{
      user: User;
      buyer_profile?: { default_address_line?: string };
      addresses?: Array<{ address_line: string }>;
    }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        const addr = res.buyer_profile?.default_address_line || res.addresses?.[0]?.address_line;
        if (addr) setDefaultAddress(addr);
      })
      .catch(() => {
        // No active session or token invalid; keep user null
        setUser(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleLoginSuccess = useCallback((loggedInUser: User, address?: string) => {
    setUser(loggedInUser);
    if (address) setDefaultAddress(address);
  }, []);

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
        {/* Landing Page */}
        <Route
          path="/"
          element={
            <LandingPage
              lang={lang}
              onToggleLang={toggleLang}
              user={user}
              onUserChange={setUser}
            />
          }
        />

        <Route
          path="/scribe"
          element={
            <ScribePage
              lang={lang}
              onToggleLang={toggleLang}
              user={user}
              onUserChange={setUser}
            />
          }
        />

        {/* Buyer Portal */}
        <Route
          path="/buyer/login"
          element={
            <BuyerLoginPage
              lang={lang}
              onToggleLang={toggleLang}
              onLoginSuccess={handleLoginSuccess}
              onToast={showToast}
            />
          }
        />
        <Route
          path="/buyer/signup"
          element={
            <BuyerSignupPage
              lang={lang}
              onToggleLang={toggleLang}
              onLoginSuccess={handleLoginSuccess}
              onToast={showToast}
            />
          }
        />
        <Route
          path="/buyer/dashboard"
          element={
            <ProtectedRoute
              user={user}
              loading={loading}
              requiredRole="buyer"
              onToast={showToast}
            >
              {user ? (
                <BuyerDashboardPage
                  lang={lang}
                  onToggleLang={toggleLang}
                  user={user}
                  defaultAddress={defaultAddress}
                  onLogout={handleLogout}
                  onToast={showToast}
                />
              ) : (
                <Navigate to="/buyer/login" replace />
              )}
            </ProtectedRoute>
          }
        />

        {/* Shopkeeper Portal */}
        <Route
          path="/shopkeeper/login"
          element={
            <ShopkeeperLoginPage
              lang={lang}
              onToggleLang={toggleLang}
              onLoginSuccess={handleLoginSuccess}
              onToast={showToast}
            />
          }
        />
        <Route
          path="/shopkeeper/signup"
          element={
            <ShopkeeperSignupPage
              lang={lang}
              onToggleLang={toggleLang}
              onLoginSuccess={handleLoginSuccess}
              onToast={showToast}
            />
          }
        />
        <Route
          path="/shopkeeper/dashboard"
          element={
            <ProtectedRoute
              user={user}
              loading={loading}
              requiredRole="shopkeeper"
              onToast={showToast}
            >
              {user ? (
                <ShopkeeperDashboardPage
                  lang={lang}
                  onToggleLang={toggleLang}
                  user={user}
                  onLogout={handleLogout}
                  onToast={showToast}
                />
              ) : (
                <Navigate to="/shopkeeper/login" replace />
              )}
            </ProtectedRoute>
          }
        />

        {/* Admin Portal */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute
              user={user}
              loading={loading}
              requiredRole="admin"
              onToast={showToast}
            >
              <div className="min-h-screen bg-transparent p-4">
                <div className="max-w-5xl mx-auto space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-semibold text-[#2A1622] dark:text-[#FBF1F6]">General-ly · Admin Panel</h2>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#A23B66] cursor-pointer"
                    >
                      Logout
                    </button>
                  </div>
                  <AdminPanel onToast={showToast} />
                </div>
              </div>
            </ProtectedRoute>
          }
        />

        {/* Catch-all redirect to Home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Global Toast Banner */}
      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-[#2A1622] dark:bg-[#FBF1F6] text-white dark:text-[#2A1622] px-5 py-3 rounded-2xl shadow-2xl text-sm font-semibold max-w-md text-center animate-fade-in border border-[#A23B66]/40">
          {toast}
        </div>
      )}
    </BrowserRouter>
  </ThemeProvider>
  );
}

export default App;
