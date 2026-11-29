import React, { useCallback, useEffect, useState } from 'react';
import {
  Heart,
  Sparkle,
  ShoppingCart,
  CheckCircle,
  Truck,
  Plus,
  MagnifyingGlass,
  Phone,
  MapPin,
  Clock,
  ShieldCheck,
  UserPlus,
  CaretRight,
} from '@phosphor-icons/react';
import {
  fetchGrihaUdyogMakers,
  fetchPapadListings,
  createPapadOrder,
  fetchPapadOrders,
  registerGrihaMaker,
  type GrihaUdyogMaker,
  type PapadListing,
  type PapadOrder,
  type ParsedItem,
  type User,
} from '../../lib/api';
import type { UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  user: User;
  defaultAddress: string;
  onToast: (msg: string) => void;
  onAddToBasket: (item: ParsedItem) => void;
}

const VARIETY_FILTERS = [
  { id: 'all', label: 'All Papads (सभी पापड़)' },
  { id: 'moong', label: 'Moong Dal (मूंग दाल)' },
  { id: 'urad_kali_mirch', label: 'Urad Kali Mirch (उड़द मिर्च)' },
  { id: 'chana_masala', label: 'Bikaneri Chana (चना मसाला)' },
  { id: 'rice_khichiya', label: 'Rice Khichiya (चावल खिचिया)' },
  { id: 'garlic_masala', label: 'Desi Garlic (लहसुन)' },
  { id: 'methi', label: 'Methi & Jeera (मेथी)' },
];

export const GrihaUdyogBuyer: React.FC<Props> = ({
  lang,
  user,
  defaultAddress,
  onToast,
  onAddToBasket,
}) => {
  const [makers, setMakers] = useState<GrihaUdyogMaker[]>([]);
  const [listings, setListings] = useState<PapadListing[]>([]);
  const [myOrders, setMyOrders] = useState<PapadOrder[]>([]);
  const [selectedVariety, setSelectedVariety] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'catalog' | 'makers' | 'orders'>('catalog');

  // Order modal state
  const [orderModalListing, setOrderModalListing] = useState<PapadListing | null>(null);
  const [orderQty, setOrderQty] = useState(1);
  const [orderAddress, setOrderAddress] = useState(defaultAddress || 'Lajpat Nagar, New Delhi');
  const [orderPhone, setOrderPhone] = useState(user.phone || '');
  const [orderPayment, setOrderPayment] = useState<'cod' | 'upi'>('cod');
  const [orderNotes, setOrderNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Maker onboarding modal state
  const [showMakerModal, setShowMakerModal] = useState(false);
  const [makerForm, setMakerForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    address: defaultAddress || '',
    locality: 'Lajpat Nagar',
    story: '',
    years_active: 3,
  });
  const [submittingMaker, setSubmittingMaker] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [m, l, o] = await Promise.all([
        fetchGrihaUdyogMakers(),
        fetchPapadListings(selectedVariety, searchQuery),
        fetchPapadOrders().catch(() => []),
      ]);
      setMakers(m);
      setListings(l);
      setMyOrders(o);
    } catch (err) {
      console.error('Failed to load Griha Udyog data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedVariety, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderModalListing) return;
    setSubmittingOrder(true);
    try {
      const res = await createPapadOrder({
        listing_id: orderModalListing.id,
        order_type: 'buyer_retail',
        quantity: orderQty,
        customer_name: user.name || 'Customer',
        customer_phone: orderPhone,
        delivery_address: orderAddress,
        payment_method: orderPayment,
        notes: orderNotes,
      });
      onToast(res.message);
      setOrderModalListing(null);
      setOrderQty(1);
      setActiveSubTab('orders');
      await loadData();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleRegisterMaker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!makerForm.name || !makerForm.phone) {
      onToast('Please fill all required fields');
      return;
    }
    setSubmittingMaker(true);
    try {
      const res = await registerGrihaMaker(makerForm);
      onToast(res.message);
      setShowMakerModal(false);
      setMakerForm({
        name: '',
        contact_person: '',
        phone: '',
        address: defaultAddress || '',
        locality: 'Lajpat Nagar',
        story: '',
        years_active: 3,
      });
      await loadData();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setSubmittingMaker(false);
    }
  };

  const handleAddToList = (listing: PapadListing, qty: number) => {
    const parsed: ParsedItem = {
      raw_text: `${qty} packet ${listing.title}`,
      product_name_normalized: 'papad (ghar ka papad)',
      quantity: qty,
      unit: 'packet',
      brand_preference: listing.maker_name || 'Griha Udyog',
      confidence: 1.0,
      estimated_price: listing.retail_price * qty,
    };
    onAddToBasket(parsed);
    onToast(`Added ${qty} packet(s) ${listing.title} to your grocery basket!`);
  };

  return (
    <div className="space-y-6">
      {/* Empathetic Mission Header Card */}
      <div className="bg-gradient-to-r from-[#2C1925] via-[#3F1F34] to-[#26131F] text-[#FBF1F6] rounded-3xl p-6 sm:p-7 border border-[#E58AAE]/40 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#E58AAE]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E58AAE]/20 border border-[#E58AAE]/40 text-[#F2B5CC] text-xs font-bold tracking-wide uppercase">
              <Sparkle weight="fill" className="text-amber-400" />
              <span>महिला गृह उद्योग · Empowering Homemaker Livelihoods</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[#FBF1F6]">
              {lang === 'hi' ? 'घर का बना शुद्ध पापड़ — सीधी खरीद' : 'Homemade Papads Directly from Local Women Makers'}
            </h2>
            <p className="text-sm text-[#D9C3CE] leading-relaxed">
              In our traditional economy, women from low-income households rolled fresh papads and sold them door-to-door for their livelihood. Order directly from them here to support their financial independence while enjoying authentic, 100% preservative-free, sun-dried traditional recipes.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto shrink-0">
            <button
              onClick={() => setShowMakerModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#E58AAE]/25 hover:bg-[#E58AAE]/40 border border-[#E58AAE]/50 text-xs font-bold text-[#FBF1F6] transition"
            >
              <UserPlus size={16} />
              <span>+ Onboard Homemaker</span>
            </button>
          </div>
        </div>

        {/* Feature Badges Row */}
        <div className="mt-6 pt-5 border-t border-[#E58AAE]/20 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-[#E6CCD8]">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-emerald-400 shrink-0" />
            <span>100% Homemade · No Preservatives</span>
          </div>
          <div className="flex items-center gap-2">
            <Heart size={18} className="text-rose-400 shrink-0" />
            <span>Direct Income to Local Women</span>
          </div>
          <div className="flex items-center gap-2">
            <Truck size={18} className="text-amber-400 shrink-0" />
            <span>Doorstep Home Delivery</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle size={18} className="text-sky-400 shrink-0" />
            <span>Cash on Delivery / UPI</span>
          </div>
        </div>
      </div>

      {/* Sub Tabs: Catalog, Makers Stories, My Orders */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-[#F5E7EE] dark:bg-[#1D111B] border border-[#E9D3DD] dark:border-[#47293D]">
          <button
            onClick={() => setActiveSubTab('catalog')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeSubTab === 'catalog'
                ? 'bg-[#A23B66] text-white shadow-xs'
                : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-white'
            }`}
          >
            🫓 Papad Varieties ({listings.length})
          </button>
          <button
            onClick={() => setActiveSubTab('makers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeSubTab === 'makers'
                ? 'bg-[#A23B66] text-white shadow-xs'
                : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-white'
            }`}
          >
            👵 Meet The Homemakers ({makers.length})
          </button>
          <button
            onClick={() => setActiveSubTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              activeSubTab === 'orders'
                ? 'bg-[#A23B66] text-white shadow-xs'
                : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-white'
            }`}
          >
            📦 My Griha Udyog Orders ({myOrders.length})
          </button>
        </div>

        {/* Search Input */}
        {activeSubTab === 'catalog' && (
          <div className="relative min-w-[240px]">
            <MagnifyingGlass
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7A6371] dark:text-[#BCA3B1]"
            />
            <input
              type="text"
              placeholder="Search moong, chana, garlic..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden focus:border-[#A23B66]"
            />
          </div>
        )}
      </div>

      {/* TAB 1: PRODUCT CATALOG */}
      {activeSubTab === 'catalog' && (
        <div className="space-y-5">
          {/* Variety Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {VARIETY_FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setSelectedVariety(f.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition border ${
                  selectedVariety === f.id
                    ? 'bg-[#A23B66] border-[#A23B66] text-white shadow-xs'
                    : 'bg-[#FFFBFD] dark:bg-[#231520] border-[#E9D3DD] dark:border-[#47293D] text-[#7A6371] dark:text-[#BCA3B1] hover:border-[#A23B66]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[#7A6371] dark:text-[#BCA3B1]">
              Loading fresh homemade papads...
            </div>
          ) : listings.length === 0 ? (
            <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-10 text-center space-y-3">
              <p className="text-3xl">🫓</p>
              <h3 className="text-base font-bold text-[#2A1622] dark:text-[#FBF1F6]">No papad varieties found</h3>
              <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">Try resetting the variety filter or search query.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {listings.map((l) => (
                <div
                  key={l.id}
                  className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-5 flex flex-col justify-between hover:border-[#E58AAE] transition shadow-xs space-y-4"
                >
                  <div className="space-y-3">
                    {/* Badge & Weight */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F0E0E8] dark:bg-[#36222F] text-[#A23B66] dark:text-[#E58AAE]">
                        {l.badge}
                      </span>
                      <span className="text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1]">
                        {l.pack_weight_g}g packet
                      </span>
                    </div>

                    {/* Title */}
                    <div>
                      <h4 className="text-base font-bold text-[#2A1622] dark:text-[#FBF1F6] leading-snug">
                        {l.title}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-1 text-xs text-[#A23B66] dark:text-[#E58AAE] font-medium">
                        <span>{l.maker_emoji || '👵'}</span>
                        <span>{l.maker_name}</span>
                        <span>· {l.maker_locality}</span>
                      </div>
                    </div>

                    <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] line-clamp-2 leading-relaxed">
                      {l.description}
                    </p>

                    <div className="text-[11px] text-[#8F7686] dark:text-[#A58E9C] bg-[#F8EDF2] dark:bg-[#1B1019] p-2.5 rounded-xl border border-[#E9D3DD]/60 dark:border-[#47293D]/60">
                      <strong className="text-[#2A1622] dark:text-[#FBF1F6]">Ingredients: </strong>
                      {l.ingredients}
                    </div>
                  </div>

                  {/* Pricing and Action Buttons */}
                  <div className="pt-3 border-t border-[#E9D3DD]/60 dark:border-[#47293D]/60 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xl font-black text-[#2A1622] dark:text-[#FBF1F6]">
                        ₹{l.retail_price}
                      </div>
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                        Direct to maker
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleAddToList(l, 1)}
                        className="px-2.5 py-2 rounded-xl bg-[#F5E7EE] dark:bg-[#2D1B28] hover:bg-[#E9D3DD] dark:hover:bg-[#432A3C] text-[#A23B66] dark:text-[#E58AAE] text-xs font-bold transition flex items-center gap-1"
                        title="Add to grocery list"
                      >
                        <ShoppingCart size={15} />
                        <span>+ Basket</span>
                      </button>

                      <button
                        onClick={() => {
                          setOrderModalListing(l);
                          setOrderQty(1);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#A23B66] hover:bg-[#6E2145] text-white text-xs font-bold transition shadow-xs flex items-center gap-1"
                      >
                        <span>Order Direct</span>
                        <CaretRight size={14} weight="bold" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HOMEMAKERS STORIES */}
      {activeSubTab === 'makers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {makers.map((m) => (
            <div
              key={m.id}
              className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-6 space-y-4 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#F5E7EE] dark:bg-[#321B2A] flex items-center justify-center text-3xl shrink-0 border border-[#E9D3DD] dark:border-[#47293D]">
                  {m.avatar_emoji || '👵'}
                </div>
                <div>
                  <h4 className="text-base font-bold text-[#2A1622] dark:text-[#FBF1F6] leading-tight">
                    {m.name}
                  </h4>
                  <p className="text-xs text-[#A23B66] dark:text-[#E58AAE] font-semibold mt-0.5">
                    {m.contact_person}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-[#7A6371] dark:text-[#BCA3B1]">
                    <span className="flex items-center gap-0.5 text-amber-500 font-bold">
                      ⭐ {m.rating}
                    </span>
                    <span>· {m.total_orders} orders</span>
                    <span>· {m.years_active} yrs experience</span>
                  </div>
                </div>
              </div>

              <div className="bg-[#F8EDF2] dark:bg-[#1B1019] p-3.5 rounded-2xl border border-[#E9D3DD]/60 dark:border-[#47293D]/60 text-xs text-[#56414F] dark:text-[#D8C1CC] leading-relaxed italic">
                "{m.story}"
              </div>

              <div className="space-y-1.5 text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                <div className="flex items-center gap-1.5">
                  <MapPin size={14} className="text-[#A23B66]" />
                  <span>{m.address} ({m.locality})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone size={14} className="text-emerald-600" />
                  <span>Verified contact: {m.phone}</span>
                </div>
              </div>

              {m.listings && m.listings.length > 0 && (
                <div className="pt-3 border-t border-[#E9D3DD]/60 dark:border-[#47293D]/60">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#A23B66] dark:text-[#E58AAE] mb-2">
                    Handmade Varieties ({m.listings.length}):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {m.listings.map((l) => (
                      <span
                        key={l.id}
                        className="px-2.5 py-1 rounded-xl text-[11px] bg-[#F5E7EE] dark:bg-[#2D1B28] text-[#2A1622] dark:text-[#FBF1F6] font-medium"
                      >
                        {l.title} (₹{l.retail_price})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: MY ORDERS */}
      {activeSubTab === 'orders' && (
        <div className="space-y-4">
          {myOrders.length === 0 ? (
            <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-10 text-center space-y-3">
              <p className="text-3xl">📦</p>
              <h3 className="text-base font-bold text-[#2A1622] dark:text-[#FBF1F6]">No Griha Udyog orders yet</h3>
              <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                Support a local homemaker by ordering a packet of fresh handmade papads!
              </p>
              <button
                onClick={() => setActiveSubTab('catalog')}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#A23B66] text-white text-xs font-bold"
              >
                Browse Papads →
              </button>
            </div>
          ) : (
            myOrders.map((o) => (
              <div
                key={o.id}
                className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-[#A23B66] dark:text-[#E58AAE]">
                      {o.order_number}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                      {o.order_status.toUpperCase()}
                    </span>
                    <span className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                      · {new Date(o.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                    {o.quantity}x {o.listing_title} ({o.pack_weight_g || 200}g)
                  </h4>
                  <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                    Maker: <strong className="text-[#2A1622] dark:text-[#FBF1F6]">{o.maker_name}</strong> · Phone: {o.maker_phone}
                  </p>
                  <p className="text-[11px] text-[#8F7686] dark:text-[#A58E9C]">
                    Delivery: {o.delivery_address}
                  </p>
                </div>

                <div className="text-right sm:text-right w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-[#E9D3DD] dark:border-[#47293D] flex sm:flex-col justify-between items-center sm:items-end">
                  <div className="text-lg font-black text-[#2A1622] dark:text-[#FBF1F6]">
                    ₹{o.total_amount}
                  </div>
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold uppercase">
                    {o.payment_method} · {o.payment_status}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODAL 1: DIRECT ORDER MODAL */}
      {orderModalListing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-6 max-w-md w-full shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F0E0E8] dark:bg-[#36222F] text-[#A23B66] dark:text-[#E58AAE]">
                  Direct Doorstep Delivery
                </span>
                <h3 className="text-lg font-bold text-[#2A1622] dark:text-[#FBF1F6] mt-1">
                  Order {orderModalListing.title}
                </h3>
                <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                  From maker: {orderModalListing.maker_name}
                </p>
              </div>
              <button
                onClick={() => setOrderModalListing(null)}
                className="w-8 h-8 rounded-full bg-[#F5E7EE] dark:bg-[#36222F] flex items-center justify-center text-sm font-bold text-[#7A6371] hover:text-black dark:text-[#BCA3B1] dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-4 text-xs">
              {/* Quantity Selector */}
              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1.5">
                  Packets ({orderModalListing.pack_weight_g}g each):
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setOrderQty(Math.max(1, orderQty - 1))}
                    className="w-9 h-9 rounded-xl bg-[#F5E7EE] dark:bg-[#36222F] text-sm font-bold flex items-center justify-center text-[#2A1622] dark:text-[#FBF1F6]"
                  >
                    -
                  </button>
                  <span className="text-base font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">
                    {orderQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOrderQty(orderQty + 1)}
                    className="w-9 h-9 rounded-xl bg-[#F5E7EE] dark:bg-[#36222F] text-sm font-bold flex items-center justify-center text-[#2A1622] dark:text-[#FBF1F6]"
                  >
                    +
                  </button>
                  <span className="text-[#7A6371] dark:text-[#BCA3B1] ml-auto font-bold text-sm">
                    Total: ₹{orderModalListing.retail_price * orderQty}
                  </span>
                </div>
              </div>

              {/* Delivery Address */}
              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Delivery Address:
                </label>
                <input
                  type="text"
                  required
                  value={orderAddress}
                  onChange={(e) => setOrderAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              {/* Phone */}
              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Contact Phone Number:
                </label>
                <input
                  type="text"
                  required
                  value={orderPhone}
                  onChange={(e) => setOrderPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              {/* Payment Mode */}
              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Payment Method:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderPayment('cod')}
                    className={`p-2.5 rounded-xl border text-center font-bold transition ${
                      orderPayment === 'cod'
                        ? 'border-[#A23B66] bg-[#A23B66]/10 text-[#A23B66] dark:text-[#E58AAE]'
                        : 'border-[#E9D3DD] dark:border-[#47293D] text-[#7A6371] dark:text-[#BCA3B1]'
                    }`}
                  >
                    💵 Cash on Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderPayment('upi')}
                    className={`p-2.5 rounded-xl border text-center font-bold transition ${
                      orderPayment === 'upi'
                        ? 'border-[#A23B66] bg-[#A23B66]/10 text-[#A23B66] dark:text-[#E58AAE]'
                        : 'border-[#E9D3DD] dark:border-[#47293D] text-[#7A6371] dark:text-[#BCA3B1]'
                    }`}
                  >
                    📱 UPI / QR Code
                  </button>
                </div>
              </div>

              {/* Order Notes */}
              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Special Notes for Maker (Optional):
                </label>
                <input
                  type="text"
                  placeholder="e.g. Please send extra crisp, deliver in evening"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOrderModalListing(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#F5E7EE] dark:bg-[#36222F] text-[#7A6371] dark:text-[#BCA3B1] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="px-5 py-2.5 rounded-xl bg-[#A23B66] hover:bg-[#6E2145] text-white font-bold transition shadow-xs disabled:opacity-50"
                >
                  {submittingOrder ? 'Placing Order...' : `Confirm Order (₹${orderModalListing.retail_price * orderQty})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ONBOARD HOMEMAKER MODAL */}
      {showMakerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-6 max-w-md w-full shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F0E0E8] dark:bg-[#36222F] text-[#A23B66] dark:text-[#E58AAE]">
                  Cottage Food Empowerment
                </span>
                <h3 className="text-lg font-bold text-[#2A1622] dark:text-[#FBF1F6] mt-1">
                  Onboard Local Homemaker
                </h3>
                <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                  Help a low-income homemaker reach customers & earn sustainable income.
                </p>
              </div>
              <button
                onClick={() => setShowMakerModal(false)}
                className="w-8 h-8 rounded-full bg-[#F5E7EE] dark:bg-[#36222F] flex items-center justify-center text-sm font-bold text-[#7A6371] hover:text-black dark:text-[#BCA3B1] dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterMaker} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Homemaker / Self-Help Name:
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kamla Devi Papad Udyog"
                  value={makerForm.name}
                  onChange={(e) => setMakerForm({ ...makerForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Contact Person:
                </label>
                <input
                  type="text"
                  placeholder="e.g. Kamla Devi"
                  value={makerForm.contact_person}
                  onChange={(e) => setMakerForm({ ...makerForm, contact_person: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Phone Number:
                </label>
                <input
                  type="text"
                  required
                  placeholder="+91 98..."
                  value={makerForm.phone}
                  onChange={(e) => setMakerForm({ ...makerForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Address & Locality:
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Gali 3, Amar Colony, New Delhi"
                  value={makerForm.address}
                  onChange={(e) => setMakerForm({ ...makerForm, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2A1622] dark:text-[#FBF1F6] mb-1">
                  Maker's Story / Background:
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Mother of two rolling authentic moong dal papads for 6 years..."
                  value={makerForm.story}
                  onChange={(e) => setMakerForm({ ...makerForm, story: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#F8EDF2] dark:bg-[#1B1019] text-[#2A1622] dark:text-[#FBF1F6] focus:outline-hidden"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowMakerModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F5E7EE] dark:bg-[#36222F] text-[#7A6371] dark:text-[#BCA3B1] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMaker}
                  className="px-5 py-2.5 rounded-xl bg-[#A23B66] hover:bg-[#6E2145] text-white font-bold transition shadow-xs disabled:opacity-50"
                >
                  {submittingMaker ? 'Registering...' : 'Register Homemaker'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
