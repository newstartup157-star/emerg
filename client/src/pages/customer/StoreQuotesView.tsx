import React, { useState } from 'react';
import {
  MapPin,
  Star,
  Truck,
  ShoppingBag,
  CheckSquare,
  Square,
  ArrowRight,
  ArrowsClockwise,
  WarningCircle,
} from '@phosphor-icons/react';
import type { NearbyStore, QuotationResult } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  stores: NearbyStore[];
  selectedStoreIds: string[];
  onToggleStore: (storeId: string) => void;
  onRequestLocation: () => void;
  locationStatus: string;
  quotations: QuotationResult[];
  onCompareQuotes: () => Promise<void>;
  onSendOrder: (quote: QuotationResult, fulfillmentType: 'delivery' | 'pickup', address: string, note: string) => Promise<void>;
  onSwapAlternative: (requestedName: string, newSkuName: string) => void;
  loading: boolean;
  defaultAddress: string;
}

export const StoreQuotesView: React.FC<Props> = ({
  lang,
  stores,
  selectedStoreIds,
  onToggleStore,
  onRequestLocation,
  locationStatus,
  quotations,
  onCompareQuotes,
  onSendOrder,
  onSwapAlternative,
  loading,
  defaultAddress,
}) => {
  const t = TRANSLATIONS[lang];
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [address, setAddress] = useState(defaultAddress);
  const [note, setNote] = useState('');

  return (
    <div className="space-y-6 font-['Geist',sans-serif]">
      {/* Store Discovery */}
      <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl shadow-[0_12px_36px_rgba(162,59,102,0.08)] border border-[#E9D3DD] dark:border-[#47293D] p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#E9D3DD]/60 dark:border-[#47293D]/70">
          <div>
            <h2 className="text-xl font-bold text-[#2A1622] dark:text-[#FBF1F6]">Nearby Kirana Stores</h2>
            <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] font-medium">{locationStatus}</p>
          </div>
          <button
            type="button"
            onClick={onRequestLocation}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#5A2F48] bg-[#F9E4EC] dark:bg-[#3C2237] px-3.5 py-2 text-xs font-bold text-[#83274F] dark:text-[#F2B5CC] hover:bg-[#EFD8E2] cursor-pointer transition-colors"
          >
            <MapPin weight="fill" className="w-4 h-4 text-[#A23B66] dark:text-[#E58AAE]" />
            <span>Use My GPS Pin</span>
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stores.map((store) => {
            const selected = selectedStoreIds.includes(store.id);
            return (
              <button
                key={store.id}
                type="button"
                onClick={() => onToggleStore(store.id)}
                className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  selected
                    ? 'border-[#A23B66] dark:border-[#E58AAE] bg-[#F9E4EC]/60 dark:bg-[#3C2237]/50 ring-2 ring-[#A23B66]/20 shadow-xs'
                    : 'border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7]/50 dark:bg-[#1B0F18]/50 hover:border-[#A23B66]/50 dark:hover:border-[#E58AAE]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#2A1622] dark:text-[#FBF1F6] text-base">{store.name}</p>
                    <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] mt-0.5">{store.address}</p>
                  </div>
                  {selected ? (
                    <CheckSquare weight="fill" className="w-5 h-5 text-[#A23B66] dark:text-[#E58AAE] shrink-0" />
                  ) : (
                    <Square weight="bold" className="w-5 h-5 text-[#7A6371] shrink-0" />
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                    <Star weight="fill" className="w-3.5 h-3.5 text-amber-500" /> {store.rating}
                  </span>
                  <span className="text-[#7A6371] dark:text-[#BCA3B1]">{store.distance_km} km</span>
                  <span className={store.is_open ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-rose-600 font-semibold'}>
                    {store.is_open ? '● Open' : '● Closed'}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-[#7A6371] dark:text-[#BCA3B1]">
                  {store.delivery_available === 1 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFFBFD] dark:bg-[#231520] border border-[#E9D3DD] dark:border-[#47293D] px-2 py-0.5 font-medium">
                      <Truck weight="bold" className="w-3 h-3 text-[#A23B66] dark:text-[#E58AAE]" /> Delivery ₹{store.delivery_fee}
                    </span>
                  )}
                  {store.pickup_available === 1 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFFBFD] dark:bg-[#231520] border border-[#E9D3DD] dark:border-[#47293D] px-2 py-0.5 font-medium">
                      <ShoppingBag weight="bold" className="w-3 h-3 text-[#A23B66] dark:text-[#E58AAE]" /> Free Pickup
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCompareQuotes}
          disabled={loading || selectedStoreIds.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-6 py-3.5 text-sm sm:text-base font-bold text-white dark:text-[#130A12] shadow-[0_4px_16px_rgba(162,59,102,0.3)] disabled:opacity-50 cursor-pointer transition-all"
        >
          <ArrowsClockwise weight="bold" className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{t.compareQuotes} ({selectedStoreIds.length})</span>
        </button>
      </div>

      {/* Real-Time Side-by-Side Quotation Comparison */}
      {quotations.length > 0 && (
        <div className="space-y-4">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFulfillment('delivery')}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  fulfillment === 'delivery'
                    ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
                    : 'bg-[#F5E6ED] dark:bg-[#1B0F18] text-[#7A6371] dark:text-[#BCA3B1]'
                }`}
              >
                <Truck weight="bold" className="w-4 h-4" /> {t.delivery}
              </button>
              <button
                type="button"
                onClick={() => setFulfillment('pickup')}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  fulfillment === 'pickup'
                    ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
                    : 'bg-[#F5E6ED] dark:bg-[#1B0F18] text-[#7A6371] dark:text-[#BCA3B1]'
                }`}
              >
                <ShoppingBag weight="bold" className="w-4 h-4" /> {t.pickup}
              </button>
            </div>
            {fulfillment === 'delivery' && (
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Delivery address"
                className="flex-1 min-w-[200px] rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3.5 py-2 text-xs sm:text-sm text-[#2A1622] dark:text-[#FBF1F6] focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:outline-none"
              />
            )}
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note for shopkeeper (optional)"
              className="flex-1 min-w-[180px] rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3.5 py-2 text-xs sm:text-sm text-[#2A1622] dark:text-[#FBF1F6] focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {quotations.map((q) => {
              const displayDelivery = fulfillment === 'delivery' ? q.delivery_fee : 0;
              const displayTotal = Number((q.subtotal + q.tax_amount + displayDelivery).toFixed(2));
              return (
                <div
                  key={q.quotation_id}
                  className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl shadow-[0_12px_36px_rgba(162,59,102,0.08)] border border-[#E9D3DD] dark:border-[#47293D] p-5 sm:p-6 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2 border-b border-[#E9D3DD]/60 dark:border-[#47293D]/70 pb-3">
                      <div>
                        <h3 className="text-lg font-bold text-[#2A1622] dark:text-[#FBF1F6]">{q.store.name}</h3>
                        <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                          {q.store.distance_km !== undefined ? `${q.store.distance_km} km away · ` : ''}
                          ★ {q.store.rating}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-black text-[#A23B66] dark:text-[#E58AAE]">₹{displayTotal}</p>
                        <p className="text-[11px] text-[#7A6371] dark:text-[#BCA3B1] font-medium">
                          {q.available_count} avail · {q.partial_count} partial · {q.unavailable_count} OOS
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {q.items.map((item) => (
                        <div key={item.id} className="rounded-xl bg-[#FDF4F7] dark:bg-[#1B0F18] p-3 text-xs sm:text-sm space-y-1.5 border border-[#E9D3DD]/50 dark:border-[#47293D]/60">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
                                {item.matched_name || item.requested_name}
                              </p>
                              <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                                Asked: {item.requested_qty} {item.requested_unit}
                                {item.match_status !== 'unavailable' &&
                                  ` · Matched: ${item.fulfilled_qty} × ₹${item.unit_price}`}
                              </p>
                            </div>
                            <div className="text-right shrink-0 space-y-1">
                              <StatusBadge status={item.match_status} />
                              <p className="font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                                {item.match_status === 'unavailable' ? '—' : `₹${item.line_total}`}
                              </p>
                            </div>
                          </div>

                          {item.alternatives.length > 0 && (
                            <div className="pt-1 border-t border-[#E9D3DD]/60 dark:border-[#47293D]/60">
                              <p className="text-[11px] font-bold text-[#83274F] dark:text-[#F2B5CC] inline-flex items-center gap-1 mb-1">
                                <WarningCircle weight="bold" className="w-3.5 h-3.5" /> Suggested Alternatives (tap to swap):
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {item.alternatives.map((alt) => (
                                  <button
                                    key={alt.inventory_id}
                                    type="button"
                                    onClick={() => onSwapAlternative(item.requested_name, alt.sku_name)}
                                    className="text-xs rounded-lg bg-[#FFFBFD] dark:bg-[#231520] border border-[#E9D3DD] hover:bg-[#F9E4EC] dark:hover:bg-[#3C2237] px-2.5 py-1 font-semibold text-[#2A1622] dark:text-[#FBF1F6] cursor-pointer"
                                  >
                                    Use {alt.sku_name} (₹{alt.price})
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E9D3DD]/60 dark:border-[#47293D]/70 space-y-3">
                    <div className="text-xs text-[#7A6371] dark:text-[#BCA3B1] flex justify-between">
                      <span>Subtotal ₹{q.subtotal} + Tax ₹{q.tax_amount} + {fulfillment === 'delivery' ? `Delivery ₹${displayDelivery}` : 'Free Pickup'}</span>
                      <span className="font-bold text-[#2A1622] dark:text-[#FBF1F6]">Est. ₹{displayTotal}</span>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onSendOrder(q, fulfillment, address, note)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-5 py-3.5 text-base font-bold text-white dark:text-[#130A12] shadow-[0_6px_20px_rgba(162,59,102,0.35)] cursor-pointer disabled:opacity-50 transition-all hover:scale-[1.01]"
                    >
                      <span>{t.sendOrder}</span>
                      <ArrowRight weight="bold" className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
