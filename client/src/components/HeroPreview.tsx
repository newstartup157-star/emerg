import React, { useState, useEffect } from 'react';
import {
  Microphone,
  Storefront,
  CheckCircle,
  Clock,
  Sparkle,
  ArrowRight,
  Receipt,
  ShoppingCart,
  TrendDown,
  Waveform,
} from '@phosphor-icons/react';
import type { UiLanguage } from '../i18n/translations';

interface Props {
  lang: UiLanguage;
}

const DEMO_CLIPS = [
  {
    id: 'daily',
    labelEn: 'Daily Ration',
    labelHi: 'दैनिक राशन',
    speech: '2 kilo aata, 1 litre mustard oil, 500 gram cheeni aur 6 ande',
    items: [
      { name: 'Fortune Chakki Atta', qty: '2 kg', price: '₹90.00' },
      { name: 'Dhara Mustard Oil', qty: '1 litre', price: '₹140.00' },
      { name: 'Madhur Pure Sugar', qty: '500 g', price: '₹22.00' },
      { name: 'Farm Fresh White Eggs', qty: '6 pcs', price: '₹42.00' },
    ],
    total: '₹294.00',
    storeBest: { name: 'Gupta Kirana Store', price: '₹294.00', time: '12 mins', savings: '₹36' },
  },
  {
    id: 'breakfast',
    labelEn: 'Chai & Breakfast',
    labelHi: 'चाय-नाश्ता',
    speech: '1 litre Amul doodh, 1 packet bread, 250 gram Tata tea aur butter',
    items: [
      { name: 'Amul Taaza Milk', qty: '1 litre', price: '₹54.00' },
      { name: 'Harvest Gold White Bread', qty: '1 loaf', price: '₹45.00' },
      { name: 'Tata Tea Gold Leaf', qty: '250 g', price: '₹148.00' },
      { name: 'Amul Salted Butter', qty: '100 g', price: '₹58.00' },
    ],
    total: '₹305.00',
    storeBest: { name: 'Bansal Super Kirana', price: '₹298.00', time: '15 mins', savings: '₹42' },
  },
  {
    id: 'quick',
    labelEn: 'Instant Cooking',
    labelHi: 'क्विक कुकिंग',
    speech: 'Ek packet Tata namak, 2 packet Maggi noodles aur 1 kilo toor dal',
    items: [
      { name: 'Tata Iodized Salt', qty: '1 kg', price: '₹28.00' },
      { name: 'Maggi 2-Minute Masala Noodles', qty: '2 packs', price: '₹28.00' },
      { name: 'Tata Sampann Unpolished Toor Dal', qty: '1 kg', price: '₹165.00' },
    ],
    total: '₹221.00',
    storeBest: { name: 'Azad Provision Store', price: '₹215.00', time: '10 mins', savings: '₹28' },
  },
];

export const HeroPreview: React.FC<Props> = ({ lang }) => {
  const [activeClipId, setActiveClipId] = useState('daily');
  const [activeTab, setActiveTab] = useState<'voice' | 'quotes'>('voice');
  const [isSimulatingSpeech, setIsSimulatingSpeech] = useState(false);

  const clip = DEMO_CLIPS.find((c) => c.id === activeClipId) || DEMO_CLIPS[0];

  const handleSelectClip = (id: string) => {
    setActiveClipId(id);
    setIsSimulatingSpeech(true);
    setTimeout(() => setIsSimulatingSpeech(false), 900);
  };

  return (
    <div className="w-full max-w-2xl mx-auto rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD]/95 dark:bg-[#231520]/95 p-4 sm:p-6 shadow-[0_16px_40px_rgba(162,59,102,0.12)] transition-all duration-300 font-['Geist',sans-serif]">
      {/* Top Preview Bar */}
      <div className="flex flex-wrap items-center justify-between pb-4 border-b border-[#E9D3DD]/70 dark:border-[#47293D]/70 gap-3">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-rose-500/80 animate-ping" />
          <div className="w-3 h-3 rounded-full bg-amber-500/80" />
          <div className="w-3 h-3 rounded-full bg-[#A23B66] dark:bg-[#E58AAE]" />
          <span className="text-xs font-mono font-semibold text-[#7A6371] dark:text-[#BCA3B1] ml-2">
            interactive voice demo
          </span>
        </div>

        {/* Tab switchers */}
        <div className="flex p-0.5 rounded-xl bg-[#F7E9EF] dark:bg-[#2A1B26] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
              activeTab === 'voice'
                ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
                : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
            }`}
          >
            {lang === 'hi' ? '1. आवाज़ से लिस्ट' : '1. Voice to list'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('quotes')}
            className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
              activeTab === 'quotes'
                ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
                : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
            }`}
          >
            {lang === 'hi' ? '2. लाइव स्टोर कोट' : '2. Live store quotes'}
          </button>
        </div>
      </div>

      {/* Preset Prompts Pills */}
      <div className="pt-3 pb-2 flex items-center gap-2 overflow-x-auto text-xs no-scrollbar">
        <span className="text-[11px] font-semibold text-[#7A6371] dark:text-[#BCA3B1] shrink-0">
          {lang === 'hi' ? 'नमूना आवाज़:' : 'Try voice sample:'}
        </span>
        {DEMO_CLIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => handleSelectClip(c.id)}
            className={`shrink-0 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors ${
              activeClipId === c.id
                ? 'bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] border-[#E9D3DD] dark:border-[#5A2F47] font-semibold'
                : 'bg-[#FFFBFD] dark:bg-[#231520] text-[#7A6371] dark:text-[#BCA3B1] border-[#E9D3DD] dark:border-[#47293D] hover:bg-[#F7E9EF] dark:hover:bg-[#32202E]'
            }`}
          >
            🎙️ {lang === 'hi' ? c.labelHi : c.labelEn}
          </button>
        ))}
      </div>

      {activeTab === 'voice' ? (
        <div className="pt-2 space-y-4">
          {/* Simulated Speech Wave & Prompt Card */}
          <div className="rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FBF0F4] dark:bg-[#2B1B27] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              {/* Mic Icon with Ripple & Audio Waves */}
              <div className="relative">
                <div className="w-11 h-11 rounded-2xl bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] flex items-center justify-center shadow-[0_4px_16px_rgba(162,59,102,0.35)] shrink-0">
                  <Microphone weight="fill" className={`w-5 h-5 ${isSimulatingSpeech ? 'scale-110' : ''} transition-transform`} />
                </div>
                {/* Acoustic rings */}
                <div className="absolute inset-0 rounded-2xl border-2 border-[#A23B66] dark:border-[#E58AAE] acoustic-ring-1 pointer-events-none" />
                <div className="absolute inset-0 rounded-2xl border-2 border-[#A23B66] dark:border-[#E58AAE] acoustic-ring-2 pointer-events-none" />
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-[#A23B66] dark:text-[#E58AAE] uppercase tracking-wider flex items-center gap-1">
                    <Waveform weight="bold" className="w-3 h-3" />
                    {lang === 'hi' ? 'लाइव आवाज़ इनपुट' : 'Live speech transcription'}
                  </span>
                  {/* Dynamic Soundwave Bars */}
                  <div className="flex items-end gap-0.5 h-3.5 px-1 py-0.5 bg-[#F9E4EC] dark:bg-[#3C2237] rounded">
                    <div className="w-0.5 bg-[#A23B66] dark:bg-[#E58AAE] rounded-full animate-wave-1" />
                    <div className="w-0.5 bg-[#A23B66] dark:bg-[#E58AAE] rounded-full animate-wave-2" />
                    <div className="w-0.5 bg-[#A23B66] dark:bg-[#E58AAE] rounded-full animate-wave-3" />
                    <div className="w-0.5 bg-[#A23B66] dark:bg-[#E58AAE] rounded-full animate-wave-4" />
                    <div className="w-0.5 bg-[#A23B66] dark:bg-[#E58AAE] rounded-full animate-wave-2" />
                  </div>
                </div>
                <p className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6] italic [text-wrap:pretty]">
                  &ldquo;{clip.speech}&rdquo;
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#83274F] dark:text-[#F2B5CC] bg-[#F9E4EC] dark:bg-[#3C2237] px-2.5 py-1 rounded-xl border border-[#E9D3DD] dark:border-[#5A2F47] shrink-0">
              <Sparkle weight="fill" className="w-3 h-3 text-amber-500" />
              99% accuracy
            </span>
          </div>

          {/* Normalized Basket Table */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#7A6371] dark:text-[#BCA3B1] px-1">
              <span>{lang === 'hi' ? `पहचाने गए सामान (${clip.items.length})` : `Parsed smart basket (${clip.items.length} items)`}</span>
              <span>{lang === 'hi' ? 'अनुमानित दर' : 'Est. rate'}</span>
            </div>

            <div className="divide-y divide-[#E9D3DD]/60 dark:divide-[#47293D]/80 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] overflow-hidden text-xs">
              {clip.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between p-2.5 px-3 hover:bg-[#FBF0F4] dark:hover:bg-[#2B1B27] transition-colors">
                  <div className="flex items-center gap-2">
                    <CheckCircle weight="fill" className="w-4 h-4 text-[#A23B66] dark:text-[#E58AAE]" />
                    <span className="font-semibold text-[#2A1622] dark:text-[#FBF1F6]">{item.name}</span>
                    <span className="text-[#7A6371] dark:text-[#BCA3B1]">· {item.qty}</span>
                  </div>
                  <span className="font-mono font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                    {item.price}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Card Footer with Live Best Store Quote Summary */}
          <div className="flex flex-wrap items-center justify-between pt-1 gap-2">
            <div className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
              Total estimated basket: <strong className="text-[#2A1622] dark:text-[#FBF1F6]">{clip.total}</strong>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('quotes')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A23B66] dark:text-[#E58AAE] hover:text-[#83274F] dark:hover:text-[#D4739A] transition-colors cursor-pointer"
            >
              <span>{lang === 'hi' ? 'दुकानों के लाइव दाम देखें' : 'Compare nearby store quotes'}</span>
              <ArrowRight weight="bold" className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="pt-2 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#7A6371] dark:text-[#BCA3B1] px-1">
            <span>{lang === 'hi' ? 'पास की किराना दुकानों के लाइव दाम' : 'Live real time quotes from nearby stores'}</span>
            <span className="text-[11px] text-[#A23B66] dark:text-[#E58AAE] font-bold">2 stores matched</span>
          </div>

          <div className="space-y-2.5">
            {/* Store 1 */}
            <div className="rounded-2xl border border-[#E9D3DD] dark:border-[#5A2F47] bg-[#FFFBFD] dark:bg-[#2B1B27] p-3.5 space-y-2 relative shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Storefront weight="fill" className="w-4 h-4 text-[#A23B66] dark:text-[#E58AAE]" />
                    <span className="text-sm font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                      {clip.storeBest.name}
                    </span>
                  </div>
                  <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                    Lajpat Nagar II · 0.4 km away · 4.8 ★
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] border border-[#E9D3DD] dark:border-[#5A2F47]">
                  <TrendDown weight="bold" className="w-3 h-3" />
                  Save {clip.storeBest.savings}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-[#E9D3DD]/60 dark:border-[#47293D]/80 text-xs">
                <div className="flex items-center gap-2 text-[#7A6371] dark:text-[#BCA3B1]">
                  <Clock weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
                  <span>Delivery in {clip.storeBest.time}</span>
                  <span>·</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">All items in stock</span>
                </div>

                <span className="font-mono text-base font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                  {clip.storeBest.price}
                </span>
              </div>
            </div>

            {/* Store 2 */}
            <div className="rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD]/60 dark:bg-[#231520]/60 p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Storefront weight="bold" className="w-4 h-4 text-[#7A6371]" />
                    <span className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
                      Amar Colony Super Kirana
                    </span>
                  </div>
                  <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                    Amar Colony · 0.9 km away · 4.6 ★
                  </p>
                </div>

                <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#F7E9EF] dark:bg-[#2A1B26] text-[#7A6371] dark:text-[#BCA3B1]">
                  Standard
                </span>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-[#E9D3DD]/40 dark:border-[#47293D]/40 text-xs">
                <div className="flex items-center gap-2 text-[#7A6371] dark:text-[#BCA3B1]">
                  <Clock weight="bold" className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Delivery in 18 mins</span>
                </div>

                <span className="font-mono text-sm font-semibold text-[#7A6371] dark:text-[#BCA3B1]">
                  ₹312.00
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#90798A] dark:text-[#A58E9C] text-center pt-1">
            {lang === 'hi'
              ? 'दुकानदार उपलब्धता की जांच कर पक्का बिल भेजता है।'
              : 'Merchant reviews stock and confirms final bill before delivery.'}
          </p>
        </div>
      )}
    </div>
  );
};
