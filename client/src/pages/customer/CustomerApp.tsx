import React, { useCallback, useEffect, useState } from 'react';
import {
  Microphone,
  Storefront,
  Package,
  MapPin,
  Sparkle,
  Wallet,
  Clock,
  ArrowRight,
  BookOpen,
  IdentificationCard,
} from '@phosphor-icons/react';
import {
  apiFetch,
  loadOfflineDraft,
  saveOfflineDraft,
  type NearbyStore,
  type Order,
  type ParsedItem,
  type QuotationResult,
  type User,
  type CustomerUdhaarAccount,
} from '../../lib/api';
import { useRealtimeSocket } from '../../lib/ws';
import type { UiLanguage } from '../../i18n/translations';
import { VoiceMicPanel } from './VoiceMicPanel';
import { EditableList } from './EditableList';
import { StoreQuotesView } from './StoreQuotesView';
import { OrderTrackingView } from './OrderTrackingView';
import { GrihaUdyogBuyer } from './GrihaUdyogBuyer';

interface Props {
  lang: UiLanguage;
  user: User;
  defaultAddress: string;
  onToast: (msg: string) => void;
}

const CATEGORY_CHIPS = [
  { id: 'atta', emoji: '🌾', label: 'Atta & Dals', sample: '5 kilo Fortune aata aur 1 kilo toor dal' },
  { id: 'oil', emoji: '🧈', label: 'Oil & Ghee', sample: '1 litre mustard oil aur 500 gram Amul ghee' },
  { id: 'dairy', emoji: '🥛', label: 'Milk & Eggs', sample: '1 litre Amul doodh aur 6 ande' },
  { id: 'tea', emoji: '☕', label: 'Tea & Spices', sample: '250 gram Tata tea aur 1 packet haldi' },
  { id: 'snacks', emoji: '🍪', label: 'Snacks & Biscuits', sample: '2 packet Maggi aur 1 packet Good Day' },
  { id: 'papad', emoji: '🫓', label: 'Ghar Ka Papad', sample: '2 packet Moong Dal Papad' },
  { id: 'budget', emoji: '💰', label: 'Budget Basket', sample: 'Rs 1500 mein mahine ka rashan' },
];

export const CustomerApp: React.FC<Props> = ({ lang, user, defaultAddress, onToast }) => {
  const [tab, setTab] = useState<'voice' | 'stores' | 'orders' | 'udhaar' | 'papad'>('voice');
  const [transcript, setTranscript] = useState(() => loadOfflineDraft()?.transcript || '');
  const [items, setItems] = useState<ParsedItem[]>(() => loadOfflineDraft()?.items || []);
  const [budgetSummary, setBudgetSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [coords, setCoords] = useState({ lat: 28.5677, lng: 77.2433 });
  const [locationStatus, setLocationStatus] = useState('Using Lajpat Nagar II, New Delhi (demo location)');
  const [stores, setStores] = useState<NearbyStore[]>([]);
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [quotations, setQuotations] = useState<QuotationResult[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [myUdhaarAccounts, setMyUdhaarAccounts] = useState<CustomerUdhaarAccount[]>([]);
  const [myUdhaarTotal, setMyUdhaarTotal] = useState<number>(0);

  const fetchMyUdhaar = useCallback(async () => {
    try {
      const data = await apiFetch<{
        total_udhaar: number;
        accounts: CustomerUdhaarAccount[];
      }>('/api/udhaar/my');
      setMyUdhaarAccounts(data.accounts);
      setMyUdhaarTotal(data.total_udhaar);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchMyUdhaar();
  }, [fetchMyUdhaar]);

  // Persist offline draft on every edit
  useEffect(() => {
    saveOfflineDraft({ transcript, items });
  }, [transcript, items]);

  const fetchOrders = useCallback(async () => {
    try {
      const data = await apiFetch<{ orders: Order[] }>('/api/orders');
      setOrders(data.orders);
    } catch {
      // ignore offline
    }
  }, []);

  const fetchNearbyStores = useCallback(async (lat: number, lng: number) => {
    setLoading(true);
    try {
      const data = await apiFetch<{ stores: NearbyStore[] }>(
        `/api/stores/nearby?lat=${lat}&lng=${lng}&radius_km=8`
      );
      setStores(data.stores);
      setSelectedStoreIds((prev) =>
        prev.length > 0 ? prev : data.stores.slice(0, 2).map((s) => s.id)
      );
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    fetchOrders();
    fetchNearbyStores(coords.lat, coords.lng);
  }, [fetchOrders, fetchNearbyStores, coords.lat, coords.lng]);

  useRealtimeSocket({ userId: user.id }, (ev) => {
    if (ev.type === 'order:updated' || ev.type === 'order:paid' || ev.type === 'notification') {
      fetchOrders();
      if (ev.type === 'notification') {
        const p = ev.payload as { title?: string; body?: string };
        onToast(`${p.title}: ${p.body}`);
      }
    }
  });

  const handleParseTranscript = async (text: string) => {
    setLoading(true);
    setBudgetSummary(null);
    try {
      const data = await apiFetch<{ items: ParsedItem[]; provider: string }>('/api/voice/parse', {
        method: 'POST',
        body: JSON.stringify({ transcript: text }),
      });
      setItems(data.items);
      onToast(`Extracted ${data.items.length} items (${data.provider})`);
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleBuildBudgetPlan = async (prompt: string) => {
    setLoading(true);
    try {
      const data = await apiFetch<{
        summary: string;
        items: ParsedItem[];
      }>('/api/voice/budget-plan', {
        method: 'POST',
        body: JSON.stringify({ prompt }),
      });
      setItems(data.items);
      setBudgetSummary(data.summary);
      onToast('Budget-friendly grocery list ready!');
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      onToast('Geolocation not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        setCoords({ lat, lng });
        setLocationStatus(`GPS active (${lat}, ${lng})`);
        fetchNearbyStores(lat, lng);
      },
      () => {
        onToast('Location permission declined — keeping demo neighbourhood coordinates.');
      }
    );
  };

  const handleCompareQuotes = async () => {
    if (items.length === 0 || selectedStoreIds.length === 0) return;
    setLoading(true);
    try {
      const listRes = await apiFetch<{ list: { id: string } }>('/api/lists', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Voice Grocery Order',
          source_transcript: transcript,
          items,
        }),
      });

      const quoteRes = await apiFetch<{ quotations: QuotationResult[] }>('/api/quotes/compare', {
        method: 'POST',
        body: JSON.stringify({
          list_id: listRes.list.id,
          store_ids: selectedStoreIds,
          lat: coords.lat,
          lng: coords.lng,
        }),
      });
      setQuotations(quoteRes.quotations);
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleProceedToStores = async () => {
    setTab('stores');
    await handleCompareQuotes();
  };

  const handleSwapAlternative = (requestedName: string, newSkuName: string) => {
    const next = items.map((it) =>
      it.product_name_normalized === requestedName
        ? { ...it, product_name_normalized: newSkuName, confidence: 1, needs_confirmation: false }
        : it
    );
    setItems(next);
    onToast(`Swapped "${requestedName}" → "${newSkuName}". Tap Compare Quotes to refresh prices!`);
  };

  const handleSendOrder = async (
    quote: QuotationResult,
    fulfillmentType: 'delivery' | 'pickup',
    address: string,
    note: string
  ) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ order: Order }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          store_id: quote.store.id,
          quotation_id: quote.quotation_id,
          fulfillment_type: fulfillmentType,
          delivery_address: fulfillmentType === 'delivery' ? address : null,
          customer_note: note || undefined,
        }),
      });
      onToast(`Order ${res.order.order_number} sent to ${quote.store.name}!`);
      await fetchOrders();
      setTab('orders');
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRepeatOrder = async (orderId: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        list: { items: Array<{ raw_text: string; product_name_normalized: string; quantity: number; unit: string; confidence: number }> };
      }>(`/api/orders/${orderId}/repeat`, { method: 'POST' });
      setItems(
        res.list.items.map((it) => ({
          raw_text: it.raw_text,
          product_name_normalized: it.product_name_normalized,
          quantity: it.quantity,
          unit: it.unit,
          brand_preference: null,
          confidence: it.confidence,
          needs_confirmation: false,
        }))
      );
      setTab('voice');
      onToast('Loaded previous order into your editable list! Review and compare current store prices.');
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCategoryClick = (catId: string, clip: string) => {
    if (catId === 'papad') {
      setTab('papad');
      return;
    }
    setTranscript(clip);
    handleParseTranscript(clip);
    setTab('voice');
  };

  return (
    <div className="space-y-6 pb-28 font-['Geist',sans-serif]">
      {/* Top Greeting & Location Banner (Picture 1 style) */}
      <div className="rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] p-5 sm:p-6 shadow-[0_12px_36px_rgba(162,59,102,0.08)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] flex items-center justify-center font-bold text-lg shadow-[0_4px_16px_rgba(162,59,102,0.3)]">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#2A1622] dark:text-[#FBF1F6]">
              Hello, {user.name.split(' ')[0]}!
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-[#7A6371] dark:text-[#BCA3B1] font-medium mt-0.5">
              <MapPin weight="fill" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
              <span className="truncate max-w-[220px]">{defaultAddress || 'Lajpat Nagar II'}</span>
              <span>·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">15 min delivery</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F9E4EC] dark:bg-[#3C2237] border border-[#E9D3DD] dark:border-[#5A2F48] px-3.5 py-1.5 text-xs font-bold text-[#83274F] dark:text-[#F2B5CC]">
            <Sparkle weight="fill" className="w-3.5 h-3.5 text-amber-500" />
            Save up to 15% with Kirana quotes
          </span>
        </div>
      </div>

      {/* Category Pills Horizontal Scroll (Picture 1 style) */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#7A6371] dark:text-[#BCA3B1] px-1">
          Quick Order Categories
        </p>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORY_CHIPS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryClick(cat.id, cat.sample)}
              className="shrink-0 flex items-center gap-2 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] hover:bg-[#F9E4EC] dark:hover:bg-[#3C2237] hover:border-[#A23B66] dark:hover:border-[#E58AAE] px-3.5 py-2 text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6] shadow-2xs transition-all cursor-pointer hover:scale-102"
            >
              <span className="text-base">{cat.emoji}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Navigation Step Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-[#F5E6ED] dark:bg-[#1B0F18] p-1.5 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] shadow-xs">
        <button
          type="button"
          onClick={() => setTab('voice')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            tab === 'voice'
              ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
              : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
          }`}
        >
          <Microphone weight="bold" className="w-4 h-4" />
          <span>1. Speak & List ({items.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('stores')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            tab === 'stores'
              ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
              : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
          }`}
        >
          <Storefront weight="bold" className="w-4 h-4" />
          <span>2. Stores & Quote</span>
        </button>
        <button
          type="button"
          onClick={() => {
            fetchOrders();
            setTab('orders');
          }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            tab === 'orders'
              ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
              : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
          }`}
        >
          <Package weight="bold" className="w-4 h-4" />
          <span>3. Orders ({orders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            fetchMyUdhaar();
            setTab('udhaar');
          }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            tab === 'udhaar'
              ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
              : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
          }`}
        >
          <BookOpen weight="bold" className="w-4 h-4" />
          <span>4. Udhaar ({myUdhaarTotal > 0 ? `₹${myUdhaarTotal}` : '₹0'})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('papad')}
          className={`col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            tab === 'papad'
              ? 'bg-[#A23B66] dark:bg-[#E58AAE] text-white dark:text-[#130A12] shadow-xs'
              : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
          }`}
        >
          <span>🫓</span>
          <span>5. Griha Udyog</span>
        </button>
      </div>

      {/* Tab 1: Voice & Smart Basket */}
      {tab === 'voice' && (
        <div className="space-y-6">
          <VoiceMicPanel
            lang={lang}
            transcript={transcript}
            onTranscriptChange={setTranscript}
            onParseTranscript={handleParseTranscript}
            onBuildBudgetPlan={handleBuildBudgetPlan}
            loading={loading}
          />
          <EditableList
            lang={lang}
            items={items}
            onChange={setItems}
            onProceedToStores={handleProceedToStores}
            budgetSummary={budgetSummary}
            loadingStores={loading}
          />
        </div>
      )}

      {/* Tab 2: Nearby Stores & Live Quotations */}
      {tab === 'stores' && (
        <StoreQuotesView
          lang={lang}
          stores={stores}
          selectedStoreIds={selectedStoreIds}
          onToggleStore={(id) =>
            setSelectedStoreIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onRequestLocation={handleRequestLocation}
          locationStatus={locationStatus}
          quotations={quotations}
          onCompareQuotes={handleCompareQuotes}
          onSendOrder={handleSendOrder}
          onSwapAlternative={handleSwapAlternative}
          loading={loading}
          defaultAddress={defaultAddress}
        />
      )}

      {/* Tab 3: Order History & Tracking */}
      {tab === 'orders' && (
        <OrderTrackingView
          lang={lang}
          orders={orders}
          onRefresh={fetchOrders}
          onRepeatOrder={handleRepeatOrder}
          onToast={onToast}
        />
      )}

      {/* Tab 4: Customer's Own Udhaar Khata */}
      {tab === 'udhaar' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#7A6371] dark:text-[#BCA3B1]">
                  My Kirana Udhaar Khata (उधार खाता बही)
                </span>
                <h3 className="text-xl font-extrabold text-[#2A1622] dark:text-[#FBF1F6] mt-0.5">
                  Track Your Pending Kirana Balances
                </h3>
              </div>
              <div className="flex items-center gap-2 p-2 px-3 rounded-2xl bg-[#F5E6ED] dark:bg-[#47293D] border border-[#E9D3DD] dark:border-[#5A2F48]">
                <IdentificationCard weight="bold" className="w-4 h-4 text-[#A23B66] dark:text-[#E58AAE]" />
                <span className="text-xs font-mono font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                  Customer ID: {user.id.slice(0, 8)}...
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider">
                  Total Udhaar Left to Pay (सभी दुकानों का उधार)
                </p>
                <p className="text-3xl font-black text-amber-950 dark:text-amber-100 mt-1">
                  ₹{myUdhaarTotal.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-right text-xs text-amber-900 dark:text-amber-300 max-w-xs font-medium">
                * When you order from a Kirana store, this balance is automatically added to your receipt and shown at the bottom.
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <h4 className="text-sm font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                Kirana Stores with Active Credit ({myUdhaarAccounts.length}):
              </h4>

              {myUdhaarAccounts.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-[#E9D3DD] dark:border-[#47293D] text-center text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                  You have ₹0 pending Udhaar across all neighbourhood Kirana stores. All clear!
                </div>
              ) : (
                myUdhaarAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-4 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7]/60 dark:bg-[#1B0F18]/60 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h5 className="font-extrabold text-[#2A1622] dark:text-[#FBF1F6] text-base">
                          {acc.store_name}
                        </h5>
                        <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] mt-0.5">
                          {acc.store_address} · Ph: {acc.store_phone}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-[#7A6371] dark:text-[#BCA3B1] font-semibold block">
                          Udhaar Left to Pay:
                        </span>
                        <span className="text-2xl font-black text-rose-600 dark:text-rose-400">
                          ₹{acc.balance}
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-amber-100/70 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-950 dark:text-amber-200 font-medium">
                      * Note: When you place an order with <strong>{acc.store_name}</strong>, your ₹{acc.balance} Udhaar money is automatically added into your bill receipt and shown at the bottom.
                    </div>

                    {acc.transactions && acc.transactions.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1]">Recent Activity with this store:</p>
                        <div className="divide-y divide-[#E9D3DD]/60 dark:divide-[#47293D]/60 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] overflow-hidden text-xs">
                          {acc.transactions.slice(0, 5).map((tx) => (
                            <div key={tx.id} className="p-2 px-3 flex items-center justify-between">
                              <div>
                                <span className="font-bold text-[#2A1622] dark:text-[#FBF1F6] block">
                                  {tx.type === 'credit_added' ? 'उधार लिया (Credit Added)' : 'जमा किया (Payment)'}
                                </span>
                                <span className="text-[10px] text-[#7A6371] dark:text-[#BCA3B1]">
                                  {tx.created_at.slice(0, 16).replace('T', ' ')} {tx.notes ? `· ${tx.notes}` : ''}
                                </span>
                              </div>
                              <span className={`font-mono font-bold ${tx.type === 'credit_added' ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                {tx.type === 'credit_added' ? `+₹${tx.amount}` : `-₹${tx.amount}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Griha Udyog (Homemade Papad & Women Homemakers) */}
      {tab === 'papad' && (
        <GrihaUdyogBuyer
          lang={lang}
          user={user}
          defaultAddress={defaultAddress}
          onToast={onToast}
          onAddToBasket={(item) => {
            setItems((prev) => [...prev, item]);
          }}
        />
      )}

      {/* Floating Bottom Navigation Bar (Picture 1 exact layout) */}
      <div className="fixed bottom-4 inset-x-4 max-w-lg mx-auto z-40 bg-[#FFFBFD]/95 dark:bg-[#231520]/95 backdrop-blur-xl border border-[#E9D3DD] dark:border-[#47293D] rounded-full px-4 py-2.5 shadow-[0_16px_40px_rgba(162,59,102,0.22)] flex items-center justify-between">
        <button
          type="button"
          onClick={() => setTab('voice')}
          className={`flex flex-col items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer ${
            tab === 'voice' ? 'text-[#A23B66] dark:text-[#E58AAE]' : 'text-[#7A6371] dark:text-[#BCA3B1]'
          }`}
        >
          <Microphone weight={tab === 'voice' ? 'fill' : 'bold'} className="w-5 h-5" />
          <span>Basket ({items.length})</span>
        </button>

        {/* Center Elevated Voice Action Button (Picture 1 style) */}
        <div className="relative -mt-6">
          <button
            type="button"
            onClick={() => {
              setTab('voice');
              window.scrollTo({ top: 120, behavior: 'smooth' });
            }}
            aria-label="Start voice order"
            className="w-14 h-14 rounded-full bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] text-white dark:text-[#130A12] flex items-center justify-center shadow-[0_8px_24px_rgba(162,59,102,0.45)] dark:shadow-[0_8px_24px_rgba(229,138,174,0.45)] hover:scale-105 transition-all cursor-pointer"
          >
            <Microphone weight="fill" className="w-7 h-7 animate-pulse" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchOrders();
            setTab('orders');
          }}
          className={`flex flex-col items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer ${
            tab === 'orders' ? 'text-[#A23B66] dark:text-[#E58AAE]' : 'text-[#7A6371] dark:text-[#BCA3B1]'
          }`}
        >
          <Package weight={tab === 'orders' ? 'fill' : 'bold'} className="w-5 h-5" />
          <span>Orders ({orders.length})</span>
        </button>
      </div>
    </div>
  );
};
