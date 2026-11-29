import React from 'react';
import { Link } from 'react-router-dom';
import { Microphone, ShieldCheck, Heart } from '@phosphor-icons/react';
import type { UiLanguage } from '../i18n/translations';

interface Props {
  lang: UiLanguage;
}

export const Footer: React.FC<Props> = ({ lang }) => {
  return (
    <footer className="border-t border-[#E9D3DD] dark:border-[#47293D] bg-[#F7E9EF]/60 dark:bg-[#1B1019] text-[#7A6371] dark:text-[#BCA3B1] py-12 px-4 transition-colors duration-300 font-['Geist',sans-serif]">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] flex items-center justify-center shadow-xs">
                <Microphone weight="bold" className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold tracking-tight text-[#2A1622] dark:text-[#FBF1F6]">
                General-ly
              </span>
            </div>
            <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] [text-wrap:pretty]">
              {lang === 'hi'
                ? 'बोलकर राशन मंगाएं और पड़ोस की किराना दुकान से सीधे पाएं।'
                : 'Speak your grocery list. Order directly from your neighbourhood Kirana stores.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-semibold">
            <Link to="/scribe" className="hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors">Scribe</Link>
            <a href="/#features" className="hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors">
              {lang === 'hi' ? 'विशेषताएं' : 'Features'}
            </a>
            <a href="/#portals" className="hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors">
              {lang === 'hi' ? 'पोर्टल' : 'Portals'}
            </a>
            <a href="/#faq" className="hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors">
              {lang === 'hi' ? 'सामान्य प्रश्न' : 'FAQ'}
            </a>
            <Link to="/admin" className="hover:text-[#A23B66] dark:hover:text-[#E58AAE] transition-colors flex items-center gap-1">
              <ShieldCheck weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
              <span>{lang === 'hi' ? 'एडमिन' : 'Admin'}</span>
            </Link>
          </div>
        </div>

        <div className="pt-6 border-t border-[#E9D3DD] dark:border-[#47293D] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#7A6371] dark:text-[#A58E9C]">
          <p>© 2026 General-ly. All rights reserved.</p>

          <div className="flex items-center gap-4">
            <span className="hover:underline cursor-pointer">
              {lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy policy'}
            </span>
            <span>·</span>
            <span className="hover:underline cursor-pointer">
              {lang === 'hi' ? 'सेवा की शर्तें' : 'Terms of service'}
            </span>
            <span>·</span>
            <span className="hover:underline cursor-pointer">
              {lang === 'hi' ? 'मर्चेंट अनुबंध' : 'Merchant agreement'}
            </span>
          </div>

          <div className="flex items-center gap-1 text-[11px]">
            <span>Crafted for Bharat with</span>
            <Heart weight="fill" className="w-3 h-3 text-[#A23B66] dark:text-[#E58AAE]" />
          </div>
        </div>
      </div>
    </footer>
  );
};
