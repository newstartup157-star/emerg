import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Boxes, BarChart3, Settings, BookOpen } from 'lucide-react';
import { apiFetch, type Order } from '../../lib/api';
import { playOrderChime, useRealtimeSocket } from '../../lib/ws';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';
import { OrderQueue } from './OrderQueue';
import { InventoryManager } from './InventoryManager';
import { DemandInsights } from './DemandInsights';
import { UdhaarManager } from './UdhaarManager';
import { GrihaUdyogSourcing } from './GrihaUdyogSourcing';

interface StoreProfile {
  id: string;
  name: string;
  address: string;
  phone: string;
  opening_hours: string;
  is_open: number;
  delivery_available: number;
  pickup_available: number;
  delivery_radius_km: number;
  delivery_fee: number;
  approval_status: string;
}

interface Props {
  lang: UiLanguage;
  userId: string;
  onToast: (msg: string) => void;
}

export const ShopkeeperApp: React.FC<Props> = ({ lang, userId, onToast }) => {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<'orders' | 'inventory' | 'insights' | 'udhaar' | 'sourcing' | 'profile'>('orders');
  const [stores, setStores] = useState<StoreProfile[]>([]);
  const [activeStoreId, setActiveStoreId] = useState<string>('');
  const [orders, setOrders] = useState<Order[]>([]);

  const loadStores = useCallback(async () => {
    try {
      const data = await apiFetch<{ stores: StoreProfile[] }>('/api/stores/my');
      setStores(data.stores);
      if (data.stores.length > 0 && !activeStoreId) {
        setActiveStoreId(data.stores[0].id);
      }
    } catch (err) {
      onToast((err as Error).message);
    }
  }, [activeStoreId, onToast]);

  const loadOrders = useCallback(async () => {
    try {
      const data = await apiFetch<{ orders: Order[] }>('/api/orders');
      setOrders(data.orders);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadStores();
    loadOrders();
  }, [loadStores, loadOrders]);

  useRealtimeSocket({ userId, storeId: activeStoreId || undefined }, (ev) => {
    if (ev.type === 'order:new') {
      playOrderChime();
      onToast('New Kirana order received!');
      loadOrders();
    } else if (ev.type === 'order:updated' || ev.type === 'order:paid') {
      loadOrders();
    }
  });

  const activeStore = stores.find((s) => s.id === activeStoreId) || stores[0];
  const storeOrders = activeStore ? orders.filter((o) => o.store_id === activeStore.id) : orders;

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeStore) return;
    const fd = new FormData(e.currentTarget);
    try {
      await apiFetch(`/api/stores/${activeStore.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: String(fd.get('name')),
          address: String(fd.get('address')),
          opening_hours: String(fd.get('opening_hours')),
          delivery_radius_km: Number(fd.get('delivery_radius_km')),
          delivery_fee: Number(fd.get('delivery_fee')),
          is_open: fd.get('is_open') === 'on',
        }),
      });
      onToast('Store profile updated');
      await loadStores();
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  if (!activeStore) {
    return (
      <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-8 text-center text-[#7A6371] dark:text-[#BCA3B1]">
        Loading your Kirana store dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Store Header Banner */}
      <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#A23B66] dark:text-[#E58AAE]">Shopkeeper Dashboard</p>
          <h2 className="text-xl font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">{activeStore.name}</h2>
          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
            {activeStore.address} · Status: {activeStore.approval_status.toUpperCase()}
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            await apiFetch(`/api/stores/${activeStore.id}`, {
              method: 'PUT',
              body: JSON.stringify({ is_open: activeStore.is_open === 0 }),
            });
            loadStores();
          }}
          className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
            activeStore.is_open === 1
              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
          }`}
        >
          {activeStore.is_open === 1 ? '● Store Open' : '● Store Closed'}
        </button>
      </div>

      {/* Dashboard Navigation */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-[#F5E6ED] dark:bg-[#1B0F18] p-1.5 rounded-2xl border border-[#E9D3DD] dark:border-[#47293D]">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
            tab === 'orders' ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs' : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] hover:bg-[#FFFBFD]/60 dark:hover:bg-[#231520]/60'
          }`}
        >
          <Bell className="w-4 h-4" /> {t.shopQueue} ({storeOrders.filter((o) => o.status === 'new').length})
        </button>
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
            tab === 'inventory' ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs' : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] hover:bg-[#FFFBFD]/60 dark:hover:bg-[#231520]/60'
          }`}
        >
          <Boxes className="w-4 h-4" /> {t.inventory}
        </button>
        <button
          type="button"
          onClick={() => setTab('insights')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
            tab === 'insights' ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs' : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] hover:bg-[#FFFBFD]/60 dark:hover:bg-[#231520]/60'
          }`}
        >
          <BarChart3 className="w-4 h-4" /> {t.insights}
        </button>
        <button
          type="button"
          onClick={() => setTab('udhaar')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
            tab === 'udhaar' ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs' : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] hover:bg-[#FFFBFD]/60 dark:hover:bg-[#231520]/60'
          }`}
        >
          <BookOpen className="w-4 h-4" /> {t.udhaarKhata}
        </button>
        <button
          type="button"
          onClick={() => setTab('sourcing')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
            tab === 'sourcing' ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs' : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] hover:bg-[#FFFBFD]/60 dark:hover:bg-[#231520]/60'
          }`}
        >
          <span>🫓</span> {t.grihaUdyogSourcing}
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
            tab === 'profile' ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs' : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6] hover:bg-[#FFFBFD]/60 dark:hover:bg-[#231520]/60'
          }`}
        >
          <Settings className="w-4 h-4" /> {t.storeProfile}
        </button>
      </div>

      {tab === 'orders' && <OrderQueue lang={lang} orders={storeOrders} onRefresh={loadOrders} onToast={onToast} />}
      {tab === 'inventory' && <InventoryManager lang={lang} storeId={activeStore.id} onToast={onToast} />}
      {tab === 'insights' && <DemandInsights storeId={activeStore.id} />}
      {tab === 'udhaar' && <UdhaarManager lang={lang} storeId={activeStore.id} storeName={activeStore.name} onToast={onToast} />}
      {tab === 'sourcing' && (
        <GrihaUdyogSourcing
          lang={lang}
          storeId={activeStore.id}
          storeName={activeStore.name}
          storeAddress={activeStore.address}
          storePhone={activeStore.phone}
          onToast={onToast}
        />
      )}
      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-5 space-y-4 shadow-xs">
          <h3 className="text-lg font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">Store Profile Settings</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
              Store Name
              <input name="name" defaultValue={activeStore.name} className="mt-1 w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3 py-2 text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE]" />
            </label>
            <label className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
              Opening Hours
              <input name="opening_hours" defaultValue={activeStore.opening_hours} className="mt-1 w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3 py-2 text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE]" />
            </label>
            <label className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6] sm:col-span-2">
              Address
              <input name="address" defaultValue={activeStore.address} className="mt-1 w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3 py-2 text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE]" />
            </label>
            <label className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
              Delivery Radius (km)
              <input name="delivery_radius_km" type="number" step="0.5" defaultValue={activeStore.delivery_radius_km} className="mt-1 w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3 py-2 text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE]" />
            </label>
            <label className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
              Delivery Fee (₹)
              <input name="delivery_fee" type="number" defaultValue={activeStore.delivery_fee} className="mt-1 w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3 py-2 text-[#2A1622] dark:text-[#FBF1F6] focus:outline-none focus:border-[#A23B66] dark:focus:border-[#E58AAE]" />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
            <input type="checkbox" name="is_open" defaultChecked={activeStore.is_open === 1} className="w-4 h-4 rounded text-[#A23B66] accent-[#A23B66] dark:accent-[#E58AAE]" /> Store currently open for orders
          </label>
          <div>
            <button type="submit" className="rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-5 py-2.5 text-sm font-bold text-white dark:text-[#130A12] cursor-pointer transition-colors shadow-xs">
              Save Store Profile
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
