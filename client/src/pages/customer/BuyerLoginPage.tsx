import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Microphone,
  ArrowRight,
  WarningCircle,
  Sparkle,
  Phone,
  LockKey,
  EnvelopeSimple,
  Globe,
  ArrowLeft,
  Sun,
  Moon,
} from '@phosphor-icons/react';
import { apiFetch, setAuthToken, type User } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  onToggleLang: () => void;
  onLoginSuccess: (user: User, defaultAddress?: string) => void;
  onToast: (msg: string) => void;
}

export const BuyerLoginPage: React.FC<Props> = ({
  lang,
  onToggleLang,
  onLoginSuccess,
  onToast,
}) => {
  const t = TRANSLATIONS[lang];
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [authMode, setAuthMode] = useState<'otp' | 'password'>('otp');
  const [phone, setPhone] = useState('+919876543210');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [rememberMe, setRememberMe] = useState(true);

  // Email + password fallback state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ en: string; hi?: string; code?: string } | null>(null);

  // Resend countdown timer
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!phone || phone.trim().length < 10) {
      setError({
        en: 'Please enter a valid 10 digit mobile number',
        hi: 'कृपया 10 अंकों का मान्य मोबाइल नंबर दर्ज करें',
      });
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; dev_otp?: string }>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: phone.trim(),
          role: 'buyer',
          mode: 'login',
          preferred_language: lang,
        }),
      });
      setOtpSent(true);
      setCountdown(30);
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setOtp(res.dev_otp);
      }
      onToast(lang === 'hi' ? 'OTP भेज दिया गया है' : 'OTP sent successfully');
    } catch (err: any) {
      setError({
        en: err.message || 'Failed to send OTP',
        hi: err.errorHi || err.message,
        code: err.code,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.trim().length !== 6) {
      setError({
        en: 'Please enter the 6 digit OTP',
        hi: 'कृपया 6 अंकों का OTP दर्ज करें',
      });
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        user: User;
        buyer_profile?: { default_address_line?: string };
        addresses?: Array<{ address_line: string }>;
      }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: phone.trim(),
          otp: otp.trim(),
          role: 'buyer',
          remember_me: rememberMe,
        }),
      });
      setAuthToken(res.token);
      const addr = res.buyer_profile?.default_address_line || res.addresses?.[0]?.address_line;
      onLoginSuccess(res.user, addr);
      onToast(lang === 'hi' ? `नमस्ते ${res.user.name}!` : `Welcome back, ${res.user.name}!`);

      const from = (location.state as any)?.from?.pathname || '/buyer/dashboard';
      navigate(from, { replace: true });
    } catch (err: any) {
      setError({
        en: err.message || 'OTP verification failed',
        hi: err.errorHi || err.message,
        code: err.code,
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        user: User;
        buyer_profile?: { default_address_line?: string };
        addresses?: Array<{ address_line: string }>;
      }>('/api/auth/login-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
          role: 'buyer',
          remember_me: rememberMe,
        }),
      });
      setAuthToken(res.token);
      const addr = res.buyer_profile?.default_address_line || res.addresses?.[0]?.address_line;
      onLoginSuccess(res.user, addr);
      onToast(lang === 'hi' ? `नमस्ते ${res.user.name}!` : `Welcome back, ${res.user.name}!`);
      const from = (location.state as any)?.from?.pathname || '/buyer/dashboard';
      navigate(from, { replace: true });
    } catch (err: any) {
      setError({
        en: err.message || 'Login failed',
        hi: err.errorHi || err.message,
        code: err.code,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (demoPhone: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        user: User;
        addresses?: Array<{ address_line: string }>;
      }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role: 'buyer', phone: demoPhone }),
      });
      setAuthToken(res.token);
      onLoginSuccess(res.user, res.addresses?.[0]?.address_line);
      onToast(`Demo login as ${res.user.name}`);
      const from = (location.state as any)?.from?.pathname || '/buyer/dashboard';
      navigate(from, { replace: true });
    } catch (err: any) {
      setError({ en: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent dark:bg-transparent text-[#2A1622] dark:text-[#FBF1F6] flex flex-col justify-between font-['Geist',sans-serif] selection:bg-[#A23B66] selection:text-white transition-colors duration-150">
      {/* Top Header */}
      <header className="border-b border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD]/85 dark:bg-[#231520]/85 backdrop-blur sticky top-0 z-20">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] font-semibold text-sm transition-colors">
            <ArrowLeft weight="bold" className="w-4 h-4" /> {lang === 'hi' ? 'वापस' : 'Home'}
          </Link>
          <div className="flex items-center gap-2">
            <span className="inline-block rounded-full bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] text-[11px] font-semibold px-2.5 py-0.5 border border-[#E9D3DD] dark:border-[#5A2F47]">
              {lang === 'hi' ? 'खरीदार पोर्टल' : 'Buyer portal'}
            </span>
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] px-2.5 py-1 text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] cursor-pointer transition-colors"
            >
              <Globe weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" /> {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-7 h-7 rounded-xl flex items-center justify-center border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#7A6371] dark:text-[#BCA3B1] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] cursor-pointer transition-colors"
            >
              {theme === 'dark' ? <Sun weight="bold" className="w-3.5 h-3.5 text-amber-400" /> : <Moon weight="bold" className="w-3.5 h-3.5 text-[#2A1622]" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 py-6 space-y-6">
        {/* Branding header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] mx-auto flex items-center justify-center shadow-md">
            <Microphone weight="bold" className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#2A1622] dark:text-[#FBF1F6] [text-wrap:balance]">
            {lang === 'hi' ? 'खरीदार लॉगिन' : 'Buyer sign in'}
          </h1>
          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] [text-wrap:pretty]">
            {lang === 'hi'
              ? 'बोलकर राशन मंगाएं और पास की किराना से सीधे पाएं'
              : 'Order grocery from your nearby Kirana stores by voice'}
          </p>
        </div>

        {/* Error / Wrong Portal Alert Banner */}
        {error && (
          <div
            className={`rounded-2xl p-4 border text-sm font-medium space-y-2 ${
              error.code === 'WRONG_PORTAL'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <WarningCircle weight="fill" className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">{error.en}</p>
                {error.hi && <p className="text-xs opacity-90">{error.hi}</p>}
              </div>
            </div>

            {error.code === 'WRONG_PORTAL' && (
              <div className="pt-2">
                <Link
                  to="/shopkeeper/login"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] text-white dark:text-[#130A12] font-semibold text-xs px-3.5 py-2 shadow-xs transition-colors"
                >
                  {lang === 'hi' ? 'दुकानदार लॉगिन पर जाएं' : 'Switch to shopkeeper login'} <ArrowRight weight="bold" className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Login Card */}
        <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] shadow-sm p-6 space-y-5">
          {/* Auth Method Tabs */}
          <div className="grid grid-cols-2 p-1 bg-[#F5E6ED] dark:bg-[#1B0F18] rounded-2xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setAuthMode('otp');
                setError(null);
              }}
              className={`py-2 rounded-xl transition cursor-pointer ${
                authMode === 'otp'
                  ? 'bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] shadow-xs'
                  : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
              }`}
            >
              {lang === 'hi' ? 'फ़ोन और OTP' : 'Phone and OTP'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('password');
                setError(null);
              }}
              className={`py-2 rounded-xl transition cursor-pointer ${
                authMode === 'password'
                  ? 'bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] shadow-xs'
                  : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
              }`}
            >
              {lang === 'hi' ? 'ईमेल पासवर्ड' : 'Email password'}
            </button>
          </div>

          {authMode === 'otp' ? (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1.5">
                  {lang === 'hi' ? 'मोबाइल नंबर' : 'Mobile phone number'}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone weight="bold" className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3 top-3.5" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full pl-9 pr-3 py-2.5 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] text-sm font-medium bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSendOtp()}
                    disabled={loading || countdown > 0}
                    className="rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] disabled:opacity-60 text-white dark:text-[#130A12] font-semibold text-xs px-4 py-2.5 shrink-0 cursor-pointer shadow-xs transition-colors"
                  >
                    {countdown > 0 ? `${countdown}s` : otpSent ? t.resendOtp : t.sendOtp}
                  </button>
                </div>
                <div className="flex items-center gap-2 mt-2.5">
                  <input
                    id="rememberMeBuyer"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded text-[#A23B66] focus:ring-[#A23B66] accent-[#A23B66]"
                  />
                  <label htmlFor="rememberMeBuyer" className="text-xs font-medium text-[#7A6371] dark:text-[#BCA3B1] cursor-pointer">
                    {t.rememberMe}
                  </label>
                </div>
              </div>

              {otpSent && (
                <form onSubmit={handleVerifyOtp} className="space-y-4 pt-1">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
                        {lang === 'hi' ? '6 अंकों का OTP कोड' : '6 digit OTP code'}
                      </label>
                      {devOtpHint && (
                        <span className="text-[11px] font-semibold text-[#83274F] dark:text-[#F2B5CC] bg-[#F9E4EC] dark:bg-[#3C2237] px-2 py-0.5 rounded-lg border border-[#E9D3DD] dark:border-[#5A2F47]">
                          Demo OTP: {devOtpHint}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="123456"
                      className="w-full text-center tracking-widest text-lg font-mono font-semibold py-2.5 rounded-2xl border border-[#A23B66]/50 focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] bg-[#F9E4EC]/30 dark:bg-[#3C2237]/30 text-[#2A1622] dark:text-[#FBF1F6] transition-colors"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] disabled:opacity-60 text-white dark:text-[#130A12] font-semibold text-sm py-3 shadow-xs cursor-pointer transition-colors"
                  >
                    {loading ? 'Verifying...' : t.verifyOtp} <ArrowRight weight="bold" className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'ईमेल' : 'Email address'}
                </label>
                <div className="relative">
                  <EnvelopeSimple weight="bold" className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@general-ly.in"
                    className="w-full pl-9 pr-3 py-2 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] text-sm font-medium bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'पासवर्ड' : 'Password'}
                </label>
                <div className="relative">
                  <LockKey weight="bold" className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] text-sm font-medium bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="rememberMePw"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-[#A23B66] focus:ring-[#A23B66] accent-[#A23B66]"
                />
                <label htmlFor="rememberMePw" className="text-xs font-medium text-[#7A6371] dark:text-[#BCA3B1] cursor-pointer">
                  {t.rememberMe}
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] disabled:opacity-60 text-white dark:text-[#130A12] font-semibold text-sm py-3 shadow-xs cursor-pointer transition-colors"
              >
                {loading ? 'Signing in...' : t.loginBtn} <ArrowRight weight="bold" className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* 1-Click Quick Demo Sign In */}
          <div className="pt-2 border-t border-[#E9D3DD] dark:border-[#47293D] space-y-2">
            <span className="text-[11px] font-semibold text-[#7A6371] dark:text-[#BCA3B1] uppercase tracking-wider block text-center">
              {lang === 'hi' ? '1 क्लिक डेमो लॉगिन' : '1 click quick demo'}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickDemo('+919876543210')}
                className="rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] p-2 text-left cursor-pointer transition-colors"
              >
                <p className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] flex items-center gap-1">
                  <Sparkle weight="bold" className="w-3 h-3 text-[#A23B66] dark:text-[#E58AAE]" /> Priya Verma
                </p>
                <p className="text-[10px] text-[#7A6371] dark:text-[#BCA3B1]">Lajpat Nagar II</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('+919876500002')}
                className="rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] p-2 text-left cursor-pointer transition-colors"
              >
                <p className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] flex items-center gap-1">
                  <Sparkle weight="bold" className="w-3 h-3 text-[#A23B66] dark:text-[#E58AAE]" /> Amit Kulkarni
                </p>
                <p className="text-[10px] text-[#7A6371] dark:text-[#BCA3B1]">Amar Colony</p>
              </button>
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="text-center space-y-3 pt-2">
          <p className="text-sm text-[#7A6371] dark:text-[#BCA3B1]">
            {lang === 'hi' ? 'नया खाता बनाना है? ' : 'Need a new account? '}
            <Link to="/buyer/signup" className="font-semibold text-[#A23B66] dark:text-[#E58AAE] hover:underline">
              {lang === 'hi' ? 'खरीदार साइन अप करें' : 'Sign up as buyer'}
            </Link>
          </p>
          <div className="pt-1">
            <Link
              to="/shopkeeper/login"
              className="text-xs font-semibold text-[#A23B66] dark:text-[#E58AAE] hover:underline inline-flex items-center gap-1"
            >
              {t.wrongPortalBuyer}
            </Link>
          </div>
        </div>
      </main>

      <footer className="text-center py-4 text-[11px] text-[#7A6371] dark:text-[#BCA3B1]">
        General-ly · बोलो और मंगाओ
      </footer>
    </div>
  );
};
