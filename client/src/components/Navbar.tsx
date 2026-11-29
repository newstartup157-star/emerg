import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Microphone,
  Globe,
  Sun,
  Moon,
  List,
  X,
  User as UserIcon,
  SignOut,
  Sparkle,
} from '@phosphor-icons/react';
import { useTheme } from '../lib/theme';
import { logoutSession, type User } from '../lib/api';
import type { UiLanguage } from '../i18n/translations';

interface Props {
  lang: UiLanguage;
  onToggleLang: () => void;
  user: User | null;
  onUserChange?: (u: User | null) => void;
}

export const Navbar: React.FC<Props> = ({
  lang,
  onToggleLang,
  user,
  onUserChange,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logoutSession();
    if (onUserChange) onUserChange(null);
    window.location.replace('/');
  };

  const navLinks = [
    { label: lang === 'hi' ? 'विशेषताएं' : 'Features', href: '#features' },
    { label: lang === 'hi' ? 'पोर्टल' : 'Portals', href: '#portals' },
    { label: lang === 'hi' ? 'कैसे काम करता है' : 'How it works', href: '#how-it-works' },
    { label: lang === 'hi' ? 'सामान्य प्रश्न' : 'FAQ', href: '#faq' },
    { label: 'Scribe', href: '/scribe' },
  ];

  return (
    <>
      {/* Floating Header Bar */}
      <header className="fixed top-4 inset-x-0 z-40 px-4 pointer-events-none">
        <div className="max-w-4xl mx-auto flex items-center justify-between pointer-events-auto bg-[#FFFBFD]/90 dark:bg-[#231520]/90 backdrop-blur-md border border-[#E9D3DD] dark:border-[#47293D] rounded-2xl px-4 py-2.5 shadow-[0_8px_30px_rgba(162,59,102,0.08)] transition-all duration-300">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-xl bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] flex items-center justify-center shadow-[0_2px_10px_rgba(162,59,102,0.35)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105">
              <Microphone weight="bold" className="w-4 h-4 animate-pulse" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold tracking-tight text-[#2A1622] dark:text-[#FBF1F6] leading-none">
                General-ly
              </span>
              <span className="text-[10px] font-medium text-[#7A6371] dark:text-[#BCA3B1] leading-none mt-1">
                {lang === 'hi' ? 'बोलो और मंगाओ' : 'Bolo Aur Mangao'}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#7A6371] dark:text-[#BCA3B1]">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href.startsWith('#') ? `/${link.href}` : link.href}
                className="hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors duration-200"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold border border-[#E9D3DD] dark:border-[#47293D] hover:bg-[#F7E9EF] dark:hover:bg-[#32202E] text-[#2A1622] dark:text-[#FBF1F6] transition-colors duration-200 cursor-pointer"
              title="Switch language"
            >
              <Globe weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
              <span>{lang === 'en' ? 'हिंदी' : 'EN'}</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="w-8 h-8 rounded-xl flex items-center justify-center border border-[#E9D3DD] dark:border-[#47293D] hover:bg-[#F7E9EF] dark:hover:bg-[#32202E] text-[#2A1622] dark:text-[#FBF1F6] transition-colors duration-200 cursor-pointer"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun weight="bold" className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon weight="bold" className="w-4 h-4 text-[#7A6371]" />
              )}
            </button>

            {/* Authenticated user pill or sign in */}
            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    navigate(user.role === 'shopkeeper' ? '/shopkeeper/dashboard' : '/buyer/dashboard')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] dark:bg-[#E58AAE] hover:bg-[#83274F] text-white dark:text-[#130A12] px-3 py-1.5 text-xs font-semibold shadow-xs cursor-pointer transition-colors duration-200"
                >
                  <UserIcon weight="bold" className="w-3.5 h-3.5" />
                  <span>{user.name.split(' ')[0]}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-8 h-8 rounded-xl flex items-center justify-center border border-[#E9D3DD] dark:border-[#47293D] hover:bg-[#F7E9EF] dark:hover:bg-[#32202E] text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-white transition-colors duration-200 cursor-pointer"
                  title="Sign out"
                >
                  <SignOut weight="bold" className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Link
                to="/buyer/login"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] text-white dark:text-[#130A12] px-3.5 py-1.5 text-xs font-semibold shadow-[0_2px_12px_rgba(162,59,102,0.3)] transition-colors duration-200"
              >
                <Sparkle weight="bold" className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'लॉगिन' : 'Sign in'}</span>
              </Link>
            )}

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden w-8 h-8 rounded-xl flex items-center justify-center border border-[#E9D3DD] dark:border-[#47293D] hover:bg-[#F7E9EF] dark:hover:bg-[#32202E] text-[#2A1622] dark:text-[#FBF1F6] transition-colors duration-200 cursor-pointer"
              aria-label="Open menu"
            >
              {mobileMenuOpen ? (
                <X weight="bold" className="w-4 h-4" />
              ) : (
                <List weight="bold" className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Full-height Mobile Drawer (B7) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-30 bg-[#FDF4F7]/95 dark:bg-[#130A12]/95 backdrop-blur-xl md:hidden pt-24 px-6 pb-8 flex flex-col justify-between font-['Geist',sans-serif]">
          <div className="space-y-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[#A23B66] dark:text-[#E58AAE]">
              {lang === 'hi' ? 'मेन्यू' : 'Menu'}
            </p>
            <nav className="flex flex-col gap-4 text-xl font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
              {navLinks.map((link, idx) => (
                <a
                  key={link.href}
                  href={link.href.startsWith('#') ? `/${link.href}` : link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ animationDelay: `${idx * 60}ms` }}
                  className="py-1 hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="pt-6 border-t border-[#E9D3DD] dark:border-[#47293D] space-y-3">
              <Link
                to="/buyer/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] text-white font-semibold py-3 text-sm shadow-[0_4px_16px_rgba(162,59,102,0.3)]"
              >
                <span>{lang === 'hi' ? 'खरीदार पोर्टल (ग्राहक)' : 'Buyer portal (customer)'}</span>
              </Link>
              <Link
                to="/shopkeeper/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] font-semibold py-3 text-sm hover:bg-[#F7E9EF] dark:hover:bg-[#32202E]"
              >
                <span>{lang === 'hi' ? 'दुकानदार पार्टनर पोर्टल' : 'Shopkeeper partner portal'}</span>
              </Link>
            </div>
          </div>

          <div className="text-center text-xs text-[#7A6371] dark:text-[#BCA3B1]">
            General-ly · Bolo Aur Mangao
          </div>
        </div>
      )}
    </>
  );
};
