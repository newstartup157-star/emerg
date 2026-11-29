import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Microphone,
  ArrowRight,
  ArrowLeft,
  Globe,
  User,
  Phone,
  MapPin,
  EnvelopeSimple,
  WarningCircle,
  Sun,
  Moon,
} from '@phosphor-icons/react';
import { apiFetch, setAuthToken, type User as ApiUser } from '../../lib/api';
import { LocationPinPicker } from '../../components/LocationPinPicker';
import { useTheme } from '../../lib/theme';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  onToggleLang: () => void;
  onLoginSuccess: (user: ApiUser, defaultAddress?: string) => void;
  onToast: (msg: string) => void;
}

export const BuyerSignupPage: React.FC<Props> = ({
  lang,
  onToggleLang,
  onLoginSuccess,
  onToast,
}) => {
  const t = TRANSLATIONS[lang];
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Form states
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [email, setEmail] = useState('');
  const [prefLang, setPrefLang] = useState('hi-en');
  const [addressLine, setAddressLine] = useState('');
  const [landmark, setLandmark] = useState('');
  const [lat, setLat] = useState(28.5677);
  const [lng, setLng] = useState(77.2433);
  const [rememberMe, setRememberMe] = useState(true);

  // OTP step
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ en: string; hi?: string; code?: string } | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError({ en: 'Please enter your full name', hi: 'कृपया अपना पूरा नाम लिखें' });
      return;
    }
    if (!phone || phone.trim().length < 10) {
      setError({
        en: 'Please enter a valid 10 digit mobile number',
        hi: 'कृपया मान्य 10 अंकों का मोबाइल नंबर दर्ज करें',
      });
      return;
    }
    if (!addressLine.trim()) {
      setError({ en: 'Please enter your delivery address', hi: 'कृपया अपना डिलीवरी पता लिखें' });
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
          mode: 'signup',
          preferred_language: prefLang,
        }),
      });
      setStep('otp');
      setCountdown(30);
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setOtp(res.dev_otp);
      }
      onToast(lang === 'hi' ? 'OTP भेज दिया गया है' : 'OTP sent to your phone');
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

  const handleVerifyOtpAndSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.trim().length !== 6) {
      setError({ en: 'Please enter the 6 digit OTP', hi: 'कृपया 6 अंकों का OTP दर्ज करें' });
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        token: string;
        user: ApiUser;
        buyer_profile?: { default_address_line?: string };
        addresses?: Array<{ address_line: string }>;
      }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: phone.trim(),
          otp: otp.trim(),
          role: 'buyer',
          name: name.trim(),
          email: email.trim() || undefined,
          preferred_language: prefLang,
          remember_me: rememberMe,
          buyer_profile: {
            default_address_line: addressLine.trim(),
            landmark: landmark.trim() || undefined,
            lat,
            lng,
          },
        }),
      });

      setAuthToken(res.token);
      onLoginSuccess(res.user, addressLine.trim());
      onToast(lang === 'hi' ? 'खाता सफलतापूर्वक बन गया!' : 'Account created successfully');
      navigate('/buyer/dashboard', { replace: true });
    } catch (err: any) {
      setError({
        en: err.message || 'Signup failed',
        hi: err.errorHi || err.message,
        code: err.code,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent dark:bg-transparent text-[#2A1622] dark:text-[#FBF1F6] flex flex-col justify-between font-['Geist',sans-serif] selection:bg-[#A23B66] selection:text-white transition-colors duration-150">
      {/* Top Header */}
      <header className="border-b border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD]/85 dark:bg-[#231520]/85 backdrop-blur sticky top-0 z-20">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] font-medium text-xs tracking-tight transition-colors"
          >
            <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'वापस' : 'Home'}</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="inline-block rounded-full bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] text-[11px] font-semibold px-2.5 py-0.5 border border-[#E9D3DD] dark:border-[#5A2F47]">
              {lang === 'hi' ? 'खरीदार पोर्टल' : 'Buyer portal'}
            </span>

            {/* Language Switcher */}
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] px-2.5 py-1 text-xs font-medium text-[#2A1622] dark:text-[#FBF1F6] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] cursor-pointer transition-colors"
              title="Toggle language"
            >
              <Globe weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
              <span>{lang === 'en' ? 'हिंदी' : 'EN'}</span>
            </button>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] cursor-pointer transition-colors"
              aria-label="Toggle color theme"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun weight="bold" className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon weight="bold" className="w-3.5 h-3.5 text-[#2A1622]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] mx-auto flex items-center justify-center shadow-md">
            <Microphone weight="fill" className="w-6 h-6 text-white dark:text-[#130A12]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#2A1622] dark:text-[#FBF1F6] [text-wrap:balance]">
            {lang === 'hi' ? 'नया खरीदार खाता बनाएं' : 'Create buyer account'}
          </h1>
          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] max-w-sm mx-auto [text-wrap:pretty]">
            {lang === 'hi'
              ? 'आसानी से बोलकर किराना मंगाने के लिए विवरण भरें'
              : 'Register to start ordering with voice from neighbourhood stores'}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            className={`rounded-2xl p-4 border text-sm font-medium space-y-2 ${
              error.code === 'WRONG_PORTAL'
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <WarningCircle weight="bold" className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">{error.en}</p>
                {error.hi && <p className="text-xs opacity-90">{error.hi}</p>}
              </div>
            </div>
            {error.code === 'ACCOUNT_EXISTS' && (
              <div className="pt-2">
                <Link
                  to="/buyer/login"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] text-white dark:text-[#130A12] font-medium text-xs px-3 py-2 transition-colors"
                >
                  <span>{lang === 'hi' ? 'लॉगिन करें' : 'Login instead'}</span>
                  <ArrowRight weight="bold" className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
            {error.code === 'WRONG_PORTAL' && (
              <div className="pt-2">
                <Link
                  to="/shopkeeper/login"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] text-white dark:text-[#130A12] font-medium text-xs px-3 py-2 transition-colors"
                >
                  <span>{lang === 'hi' ? 'दुकानदार लॉगिन पर जाएं' : 'Switch to shopkeeper login'}</span>
                  <ArrowRight weight="bold" className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Signup Card */}
        <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] shadow-sm p-6 space-y-4">
          {step === 'details' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'पूरा नाम *' : 'Full name *'}
                </label>
                <div className="relative">
                  <User weight="bold" className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Priya Verma"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'मोबाइल नंबर *' : 'Mobile phone number *'}
                </label>
                <div className="relative">
                  <Phone weight="bold" className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3.5 top-3" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'पसंदीदा भाषा' : 'Preferred language'}
                </label>
                <select
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                >
                  <option value="hi-en">Hinglish</option>
                  <option value="hi">Hindi</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'डिफ़ॉल्ट डिलीवरी पता *' : 'Default delivery address *'}
                </label>
                <div className="relative">
                  <MapPin weight="bold" className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3.5 top-3" />
                  <textarea
                    required
                    rows={2}
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                    placeholder="e.g. Flat 402, Block B, Lajpat Nagar II, New Delhi"
                    className="w-full pl-10 pr-3.5 py-2 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'लैंडमार्क (वैकल्पिक)' : 'Nearby landmark (optional)'}
                </label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Near Mother Dairy Booth"
                  className="w-full px-3.5 py-2 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                />
              </div>

              {/* Location Pin Picker */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block">
                  {lang === 'hi' ? 'लोकेशन पिन (दुकान खोज के लिए)' : 'Map location pin (for nearby store discovery)'}
                </label>
                <LocationPinPicker
                  lang={lang}
                  lat={lat}
                  lng={lng}
                  onChange={(nLat, nLng) => {
                    setLat(nLat);
                    setLng(nLng);
                  }}
                  accent="buyer"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] block mb-1">
                  {lang === 'hi' ? 'ईमेल (वैकल्पिक)' : 'Email address (optional)'}
                </label>
                <div className="relative">
                  <EnvelopeSimple weight="bold" className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3.5 top-3" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] transition-colors"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="buyerRemember"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-[#A23B66] focus:ring-[#A23B66] accent-[#A23B66] border-[#E9D3DD] dark:border-[#47293D]"
                />
                <label htmlFor="buyerRemember" className="text-xs font-medium text-[#7A6371] dark:text-[#BCA3B1] cursor-pointer">
                  {t.rememberMe}
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] disabled:opacity-60 text-white dark:text-[#130A12] font-semibold text-sm py-3 px-4 shadow-sm cursor-pointer transition-colors"
              >
                <span>
                  {loading
                    ? 'Sending OTP...'
                    : lang === 'hi'
                    ? 'OTP भेजें और आगे बढ़ें'
                    : 'Send OTP to verify'}
                </span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpAndSignup} className="space-y-4">
              <div className="rounded-2xl bg-[#F9E4EC] dark:bg-[#3C2237] border border-[#E9D3DD] dark:border-[#5A2F47] p-3.5 text-xs text-[#83274F] dark:text-[#F2B5CC] font-medium flex items-center justify-between">
                <span>
                  {lang === 'hi'
                    ? `OTP ${phone} पर भेजा गया है`
                    : `OTP code was sent to ${phone}`}
                </span>
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  className="font-semibold underline cursor-pointer hover:opacity-80 transition-opacity"
                >
                  {lang === 'hi' ? 'बदलें' : 'Change'}
                </button>
              </div>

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
                  className="w-full text-center tracking-widest text-lg font-bold py-3 rounded-2xl border border-[#A23B66]/50 bg-[#F9E4EC]/30 dark:bg-[#3C2237]/30 text-[#2A1622] dark:text-white focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] font-mono transition-colors"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[#7A6371] dark:text-[#BCA3B1]">
                  {countdown > 0 ? `Resend in ${countdown}s` : 'Did not receive code?'}
                </span>
                <button
                  type="button"
                  disabled={countdown > 0 || loading}
                  onClick={(e) => handleSendOtp(e)}
                  className="font-semibold text-[#A23B66] dark:text-[#E58AAE] hover:text-[#83274F] disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {t.resendOtp}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] disabled:opacity-60 text-white dark:text-[#130A12] font-semibold text-sm py-3 px-4 shadow-sm cursor-pointer transition-colors"
              >
                <span>
                  {loading
                    ? 'Verifying...'
                    : lang === 'hi'
                    ? 'खाता बनाएं और शुरू करें'
                    : 'Complete registration'}
                </span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="text-center space-y-3 pt-2">
          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
            {lang === 'hi' ? 'पहले से खाता है? ' : 'Already have an account? '}
            <Link
              to="/buyer/login"
              className="font-semibold text-[#A23B66] dark:text-[#E58AAE] hover:underline transition-colors"
            >
              {lang === 'hi' ? 'खरीदार लॉगिन' : 'Buyer login'}
            </Link>
          </p>
          <div>
            <Link
              to="/shopkeeper/signup"
              className="text-xs font-medium text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>
                {lang === 'hi'
                  ? 'दुकानदार हैं? किराना स्टोर पंजीकृत करें'
                  : 'Are you a shopkeeper? Register Kirana store'}
              </span>
              <ArrowRight weight="bold" className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </main>

      <footer className="text-center py-6 text-xs text-[#7A6371] dark:text-[#BCA3B1] border-t border-[#E9D3DD] dark:border-[#47293D]">
        General-ly · बोलो और मंगाओ
      </footer>
    </div>
  );
};
