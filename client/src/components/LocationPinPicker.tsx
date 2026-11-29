import React, { useState } from 'react';
import { MapPin, NavigationArrow } from '@phosphor-icons/react';
import type { UiLanguage } from '../i18n/translations';

interface Props {
  lang: UiLanguage;
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
  accent?: 'buyer' | 'shopkeeper';
}

const PRESET_PINS = [
  { label: 'Lajpat Nagar II', lat: 28.5677, lng: 77.2433 },
  { label: 'Amar Colony', lat: 28.5615, lng: 77.2495 },
  { label: 'East of Kailash', lat: 28.5562, lng: 77.2512 },
];

export const LocationPinPicker: React.FC<Props> = ({
  lang,
  lat,
  lng,
  onChange,
  accent = 'buyer',
}) => {
  const [locStatus, setLocStatus] = useState<string | null>(null);

  const detectGps = () => {
    if (!navigator.geolocation) {
      setLocStatus(
        lang === 'hi'
          ? 'GPS उपलब्ध नहीं है, पिन चुनें'
          : 'GPS unavailable, please pick a pin below'
      );
      return;
    }
    setLocStatus(lang === 'hi' ? 'लोकेशन खोजी जा रही है...' : 'Detecting GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(4));
        const nextLng = Number(pos.coords.longitude.toFixed(4));
        onChange(nextLat, nextLng);
        setLocStatus(`Pinned: ${nextLat}, ${nextLng}`);
      },
      () => {
        setLocStatus(
          lang === 'hi'
            ? 'लोकेशन अनुमति नहीं मिली'
            : 'Location permission declined. Please select a preset pin'
        );
      }
    );
  };

  const btnCls =
    accent === 'shopkeeper'
      ? 'border-[#E9D3DD] dark:border-[#5A2F48] bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] hover:bg-[#EFD8E2] dark:hover:bg-[#4D3045]'
      : 'border-[#E9D3DD] dark:border-[#5A2F48] bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] hover:bg-[#EFD8E2] dark:hover:bg-[#4D3045]';

  return (
    <div className="rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] p-3 space-y-2.5 font-['Geist',sans-serif]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#2A1622] dark:text-[#FBF1F6] inline-flex items-center gap-1.5">
          <MapPin weight="fill" className="w-4 h-4 text-[#A23B66] dark:text-[#E58AAE]" />
          {lang === 'hi' ? 'लोकेशन पिन' : 'Location pin'}: {lat.toFixed(4)}, {lng.toFixed(4)}
        </span>
        <button
          type="button"
          onClick={detectGps}
          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${btnCls}`}
        >
          <NavigationArrow weight="bold" className="w-3.5 h-3.5" />
          {lang === 'hi' ? 'मेरी GPS लोकेशन' : 'Use GPS pin'}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESET_PINS.map((pin) => {
          const isSelected =
            Math.abs(lat - pin.lat) < 0.001 && Math.abs(lng - pin.lng) < 0.001;
          return (
            <button
              key={pin.label}
              type="button"
              onClick={() => {
                onChange(pin.lat, pin.lng);
                setLocStatus(`Pinned to ${pin.label}`);
              }}
              className={`text-xs rounded-xl px-2.5 py-1 border font-medium cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-[#A23B66] text-white border-[#A23B66] dark:bg-[#E58AAE] dark:text-[#130A12] dark:border-[#E58AAE] font-semibold'
                  : 'bg-[#FFFBFD] dark:bg-[#231520] text-[#5E4352] dark:text-[#D4BDC9] border-[#E9D3DD] dark:border-[#47293D] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B]'
              }`}
            >
              📍 {pin.label}
            </button>
          );
        })}
      </div>

      {locStatus && (
        <p className="text-[11px] font-medium text-[#7A6371] dark:text-[#BCA3B1]">{locStatus}</p>
      )}
    </div>
  );
};
