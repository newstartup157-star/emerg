import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Storefront,
  Globe,
  SignOut,
  User as UserIcon,
  Sun,
  Moon,
} from '@phosphor-icons/react';
import { ShopkeeperApp } from './ShopkeeperApp';
import { logoutSession, type User } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  onToggleLang: () => void;
  user: User;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export const ShopkeeperDashboardPage: React.FC<Props> = ({
  lang,
  onToggleLang,
  user,
  onLogout,
  onToast,
}) => {
  const t = TRANSLATIONS[lang];
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logoutSession();
    onLogout();
    window.location.replace('/');
  };

  return (
    <div className="min-h-screen bg-transparent dark:bg-transparent text-[#2A1622] dark:text-[#FBF1F6] pb-16 font-['Geist',sans-serif] transition-colors duration-150">
      {/* Shopkeeper Navigation Bar (General-ly Partner Brown Theme) */}
      <header className="sticky top-0 z-30 bg-[#FFFBFD]/90 dark:bg-[#231520]/90 backdrop-blur border-b border-[#E9D3DD] dark:border-[#47293D]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] flex items-center justify-center shadow-sm">
              <Storefront weight="fill" className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-[#2A1622] dark:text-[#FBF1F6]">
                  General-ly Partner
                </h1>
                <span className="rounded-full bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] text-[11px] font-semibold px-2 py-0.5 border border-[#E9D3DD] dark:border-[#5A2F47]">
                  {lang === 'hi' ? 'दुकानदार पोर्टल' : 'Shopkeeper portal'}
                </span>
              </div>
              <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] hidden sm:block">
                {lang === 'hi' ? 'दुकान का डिजिटल डैशबोर्ड' : 'Digital Kirana store control panel'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switcher */}
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] px-2.5 py-1.5 text-xs font-medium text-[#2A1622] dark:text-[#FBF1F6] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] cursor-pointer transition-colors"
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
                <Sun weight="bold" className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon weight="bold" className="w-4 h-4 text-[#2A1622]" />
              )}
            </button>

            {/* User Chip */}
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5E6ED] dark:bg-[#1B0F18] border border-[#E9D3DD] dark:border-[#47293D] px-3 py-1.5 text-xs font-medium text-[#2A1622] dark:text-[#FBF1F6]">
              <UserIcon weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
              <span>{user.name.split(' ')[0]}</span>
            </div>

            {/* Logout button */}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] px-3 py-1.5 text-xs font-medium cursor-pointer text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-white transition-colors"
              title="Logout"
            >
              <SignOut weight="bold" className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.logoutBtn}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Shopkeeper App */}
      <main className="max-w-5xl mx-auto px-4 pt-6">
        <ShopkeeperApp lang={lang} userId={user.id} onToast={onToast} />
      </main>
    </div>
  );
};
