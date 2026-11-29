import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Storefront,
  ArrowRight,
  ArrowLeft,
  Globe,
  User,
  Phone,
  MapPin,
  Clock,
  Truck,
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
  onLoginSuccess: (user: ApiUser) => void;
  onToast: (msg: string) => void;
}

export const ShopkeeperSignupPage: React.FC<Props> = ({
  lang,
  onToggleLang,
  onLoginSuccess,
  onToast,
}) => {
  const t = TRANSLATIONS[lang];
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Shop & Owner info
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [email, setEmail] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [lat, setLat] = useState(28.5677);
  const [lng, setLng] = useState(77.2433);
  const [openingHours, setOpeningHours] = useState('07:00 to 22:30');
  const [deliveryAvailable, setDeliveryAvailable] = useState(true);
  const [pickupAvailable, setPickupAvailable] = useState(true);
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState(3.5);
  const [deliveryFee, setDeliveryFee] = useState(15);
  const [languages, setLanguages] = useState<string[]>(['hi', 'en', 'hi-en']);
  const [gstNumber, setGstNumber] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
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
    if (!ownerName.trim()) {
      setError({ en: 'Please enter the store owner name', hi: 'कृपया दुकानदार या मालिक का नाम लिखें' });
      return;
    }
    if (!phone || phone.trim().length < 10) {
      setError({
        en: 'Please enter a valid 10 digit mobile number',
        hi: 'कृपया मान्य 10 अंकों का मोबाइल नंबर दर्ज करें',
      });
      return;
    }
    if (!storeName.trim()) {
      setError({ en: 'Please enter the Kirana store name', hi: 'कृपया दुकान का नाम लिखें' });
      return;
    }
    if (!storeAddress.trim()) {
      setError({ en: 'Please enter the store address', hi: 'कृपया दुकान का पूरा पता लिखें' });
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; dev_otp?: string }>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: phone.trim(),
          role: 'shopkeeper',
          mode: 'signup',
          preferred_language: lang,
        }),
      });
      setStep('otp');
      setCountdown(30);
      if (res.dev_otp) {
        setDevOtpHint(res.dev_otp);
        setOtp(res.dev_otp);
      }
      onToast(lang === 'hi' ? 'दुकानदार OTP भेज दिया गया है' : 'Shopkeeper OTP sent to phone');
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
        shopkeeper_profile?: { verification_status?: string };
        stores?: Array<{ id: string; name: string }>;
      }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: phone.trim(),
          otp: otp.trim(),
          role: 'shopkeeper',
          name: ownerName.trim(),
          email: email.trim() || undefined,
          preferred_language: lang,
          remember_me: rememberMe,
          shopkeeper_profile: {
            store_name: storeName.trim(),
            store_address: storeAddress.trim(),
            lat,
            lng,
            opening_hours: openingHours.trim(),
            delivery_available: deliveryAvailable,
            pickup_available: pickupAvailable,
            delivery_radius_km: deliveryRadiusKm,
            delivery_fee: deliveryFee,
            languages,
            gst_number: gstNumber.trim() || undefined,
            photo_url: photoUrl.trim() || undefined,
          },
        }),
      });

      setAuthToken(res.token);
      onLoginSuccess(res.user);
      onToast(
        lang === 'hi'
          ? 'किराना स्टोर सफलतापूर्वक पंजीकृत हो गया!'
          : 'Kirana store registered successfully'
      );
      navigate('/shopkeeper/dashboard', { replace: true });
    } catch (err: any) {
      setError({
        en: err.message || 'Registration failed',
        hi: err.errorHi || err.message,
        code: err.code,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent dark:bg-transparent text-[#2A1622] dark:text-[#FBF1F6] flex flex-col justify-between font-['Geist',sans-serif] selection:bg-[#A23B66] dark:selection:bg-[#E58AAE] selection:text-white dark:selection:text-[#130A12] transition-colors duration-150">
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
              {lang === 'hi' ? 'दुकानदार पार्टनर' : 'Shopkeeper partner'}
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
            <Storefront weight="fill" className="w-6 h-6 text-white dark:text-[#130A12]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#2A1622] dark:text-[#FBF1F6] [text-wrap:balance]">
            {lang === 'hi' ? 'किराना पार्टनर रजिस्ट्रेशन' : 'Register Kirana store'}
          </h1>
          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] max-w-sm mx-auto [text-wrap:pretty]">
            {lang === 'hi'
              ? 'आस पड़ोस के ग्राहकों से डिजिटल ऑर्डर पाने के लिए स्टोर जोड़ें'
              : 'Join General-ly network to receive voice orders from nearby residents'}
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
                  to="/shopkeeper/login"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] text-white dark:text-[#130A12] font-medium text-xs px-3 py-2 transition-colors"
                >
                  <span>{lang === 'hi' ? 'लॉगिन करें' : 'Login instead'}</span>
                  <ArrowRight weight="bold" className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
            {error.code === 'WRONG_PORTAL' && (
              <div className="pt-2">
                <Link
                  to="/buyer/login"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] text-white font-medium text-xs px-3 py-2 transition-colors"
                >
                  <span>{lang === 'hi' ? 'खरीदार लॉगिन पर जाएं' : 'Switch to buyer login'}</span>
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
                <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                  {lang === 'hi' ? 'मालिक का पूरा नाम *' : 'Owner full name *'}
                </label>
                <div className="relative">
                  <User weight="bold" className="w-4 h-4 text-[#806A78] dark:text-[#A8929F] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Ramesh Gupta"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] dark:focus:ring-[#E58AAE] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                  {lang === 'hi' ? 'मोबाइल नंबर (WhatsApp और SMS) *' : 'Mobile phone number *'}
                </label>
                <div className="relative">
                  <Phone weight="bold" className="w-4 h-4 text-[#806A78] dark:text-[#A8929F] absolute left-3.5 top-3" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98111 11111"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] dark:focus:ring-[#E58AAE] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                  {lang === 'hi' ? 'किराना दुकान का नाम *' : 'Kirana store name *'}
                </label>
                <div className="relative">
                  <Storefront weight="bold" className="w-4 h-4 text-[#806A78] dark:text-[#A8929F] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="e.g. Gupta Kirana & General Store"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] dark:focus:ring-[#E58AAE] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                  {lang === 'hi' ? 'दुकान का पूरा पता *' : 'Store physical address *'}
                </label>
                <div className="relative">
                  <MapPin weight="bold" className="w-4 h-4 text-[#806A78] dark:text-[#A8929F] absolute left-3.5 top-3" />
                  <textarea
                    required
                    rows={2}
                    value={storeAddress}
                    onChange={(e) => setStoreAddress(e.target.value)}
                    placeholder="Shop 14, Block C Market, Lajpat Nagar II, New Delhi"
                    className="w-full pl-10 pr-3.5 py-2 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] placeholder:text-[#A8929F] text-sm font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:ring-1 focus:ring-[#A23B66] dark:focus:ring-[#E58AAE] transition-colors"
                  />
                </div>
              </div>

              {/* Location Pin Picker */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block">
                  {lang === 'hi' ? 'स्टोर मैप लोकेशन पिन' : 'Store location pin (for radius calculation)'}
                </label>
                <LocationPinPicker
                  lang={lang}
                  lat={lat}
                  lng={lng}
                  onChange={(nLat, nLng) => {
                    setLat(nLat);
                    setLng(nLng);
                  }}
                  accent="shopkeeper"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                    {lang === 'hi' ? 'दुकान के समय' : 'Store hours'}
                  </label>
                  <div className="relative">
                    <Clock weight="bold" className="w-4 h-4 text-[#806A78] dark:text-[#A8929F] absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={openingHours}
                      onChange={(e) => setOpeningHours(e.target.value)}
                      placeholder="07:00 to 22:30"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] placeholder:text-[#A8929F] text-xs font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] transition-colors"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                    {lang === 'hi' ? 'डिलीवरी दायरा (KM)' : 'Delivery radius'}
                  </label>
                  <div className="relative">
                    <Truck weight="bold" className="w-4 h-4 text-[#806A78] dark:text-[#A8929F] absolute left-3.5 top-3" />
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="15"
                      value={deliveryRadiusKm}
                      onChange={(e) => setDeliveryRadiusKm(Number(e.target.value))}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] text-xs font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] transition-colors font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Fulfillment Options */}
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#806A78] dark:text-[#A8929F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deliveryAvailable}
                    onChange={(e) => setDeliveryAvailable(e.target.checked)}
                    className="w-4 h-4 rounded text-[#A23B66] focus:ring-[#A23B66] accent-[#A23B66] dark:accent-[#E58AAE] border-[#F1DCE5] dark:border-[#3B2E37]"
                  />
                  <span>{lang === 'hi' ? 'होम डिलीवरी उपलब्ध है' : 'Home delivery available'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#806A78] dark:text-[#A8929F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pickupAvailable}
                    onChange={(e) => setPickupAvailable(e.target.checked)}
                    className="w-4 h-4 rounded text-[#A23B66] focus:ring-[#A23B66] accent-[#A23B66] dark:accent-[#E58AAE] border-[#F1DCE5] dark:border-[#3B2E37]"
                  />
                  <span>{lang === 'hi' ? 'स्टोर पिकअप उपलब्ध है' : 'Store pickup available'}</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                    {lang === 'hi' ? 'GST नंबर (वैकल्पिक)' : 'GSTIN (optional)'}
                  </label>
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    placeholder="07AABCU9603R1Z2"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] placeholder:text-[#A8929F] text-xs font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] transition-colors font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9] block mb-1">
                    {lang === 'hi' ? 'दुकानदार ईमेल' : 'Email (optional)'}
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="store@kirana.in"
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-[#F1DCE5] dark:border-[#3B2E37] bg-[#FBF1F6] dark:bg-[#161017] text-[#1D141C] dark:text-[#FFF6F9] placeholder:text-[#A8929F] text-xs font-medium focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] transition-colors"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="shopSignupRemember"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-[#A23B66] focus:ring-[#A23B66] accent-[#A23B66] dark:accent-[#E58AAE] border-[#F1DCE5] dark:border-[#3B2E37]"
                />
                <label htmlFor="shopSignupRemember" className="text-xs font-medium text-[#806A78] dark:text-[#A8929F] cursor-pointer">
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
                    : 'Send OTP to verify partner'}
                </span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpAndSignup} className="space-y-4">
              <div className="rounded-2xl bg-[#F9E4EC] dark:bg-[#3C2237] border border-[#E9D3DD] dark:border-[#5A2F47] p-3.5 text-xs text-[#83274F] dark:text-[#F2B5CC] font-medium flex items-center justify-between">
                <span>
                  {lang === 'hi'
                    ? `किराना पार्टनर OTP ${phone} पर भेजा गया है`
                    : `Partner OTP code was sent to ${phone}`}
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
                  <label className="text-xs font-semibold text-[#1D141C] dark:text-[#FFF6F9]">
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
                  className="w-full text-center tracking-widest text-lg font-bold py-3 rounded-2xl border border-[#E9D3DD] dark:border-[#5A2F47] bg-[#F9E4EC]/20 dark:bg-[#3C2237]/20 text-[#1D141C] dark:text-white focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE] font-mono"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-[#806A78] dark:text-[#A8929F]">
                  {countdown > 0 ? `Resend in ${countdown}s` : 'Did not receive code?'}
                </span>
                <button
                  type="button"
                  disabled={countdown > 0 || loading}
                  onClick={(e) => handleSendOtp(e)}
                  className="font-semibold text-[#A23B66] dark:text-[#E58AAE] hover:underline disabled:opacity-50 cursor-pointer transition-colors"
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
                    ? 'पंजीकरण पूरा करें'
                    : 'Complete partner registration'}
                </span>
                <ArrowRight weight="bold" className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="text-center space-y-3 pt-2">
          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
            {lang === 'hi' ? 'पहले से पार्टनर खाता है? ' : 'Already registered your store? '}
            <Link
              to="/shopkeeper/login"
              className="font-semibold text-[#A23B66] dark:text-[#E58AAE] hover:underline transition-colors"
            >
              {lang === 'hi' ? 'दुकानदार लॉगिन' : 'Shopkeeper login'}
            </Link>
          </p>
          <div>
            <Link
              to="/buyer/signup"
              className="text-xs font-medium text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>
                {lang === 'hi'
                  ? 'ग्राहक हैं? खरीदार साइन अप करें'
                  : 'Are you a customer? Register as buyer'}
              </span>
              <ArrowRight weight="bold" className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </main>

      <footer className="text-center py-6 text-xs text-[#7A6371] dark:text-[#BCA3B1] border-t border-[#E9D3DD] dark:border-[#47293D]">
        General-ly Partner Network · डिजिटल किराना क्रांति
      </footer>
    </div>
  );
};
