import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Store, ClipboardList, Check, Ban } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';

interface AdminStore {
  id: string;
  name: string;
  address: string;
  owner_name: string;
  owner_phone: string;
  approval_status: string;
  sku_count: number;
  order_count: number;
}

interface AdminOrder {
  id: string;
  order_number: string;
  store_name: string;
  customer_name: string;
  status: string;
  payment_status: string;
  final_total: number;
  created_at: string;
}

export const AdminPanel: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const [stores, setStores] = useState<AdminStore[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [metrics, setMetrics] = useState({ approved_stores: 0, pending_stores: 0, total_orders: 0, gmv_inr: 0 });

  const loadData = useCallback(async () => {
    try {
      const [sRes, oRes] = await Promise.all([
        apiFetch<{ stores: AdminStore[] }>('/api/admin/stores'),
        apiFetch<{ orders: AdminOrder[]; metrics: typeof metrics }>('/api/admin/orders'),
      ]);
      setStores(sRes.stores);
      setOrders(oRes.orders);
      setMetrics(oRes.metrics);
    } catch (err) {
      onToast((err as Error).message);
    }
  }, [onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const setApproval = async (storeId: string, approval_status: 'approved' | 'rejected' | 'suspended') => {
    try {
      await apiFetch(`/api/admin/stores/${storeId}/approval`, {
        method: 'PATCH',
        body: JSON.stringify({ approval_status }),
      });
      onToast(`Store updated to ${approval_status}`);
      await loadData();
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs font-semibold text-stone-500">Approved Stores</p>
          <p className="text-2xl font-black text-teal-800 mt-1">{metrics.approved_stores}</p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs font-semibold text-stone-500">Pending Approvals</p>
          <p className="text-2xl font-black text-amber-600 mt-1">{metrics.pending_stores}</p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs font-semibold text-stone-500">Total Orders</p>
          <p className="text-2xl font-black text-stone-900 mt-1">{metrics.total_orders}</p>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4">
          <p className="text-xs font-semibold text-stone-500">Platform GMV</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">₹{Math.round(metrics.gmv_inr)}</p>
        </div>
      </div>

      {/* Store Approvals */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 space-y-3">
        <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
          <Store className="w-5 h-5 text-teal-700" /> Kirana Store Approvals
        </h2>
        <div className="divide-y divide-stone-100">
          {stores.map((s) => (
            <div key={s.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-stone-900">{s.name}</p>
                  <StatusBadge status={s.approval_status} />
                </div>
                <p className="text-xs text-stone-500">
                  {s.address} · Owner: {s.owner_name} ({s.owner_phone}) · {s.sku_count} SKUs · {s.order_count} orders
                </p>
              </div>
              <div className="flex gap-2">
                {s.approval_status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => setApproval(s.id, 'approved')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
                {s.approval_status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => setApproval(s.id, 'suspended')}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-800 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" /> Suspend
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Platform Orders */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 space-y-3">
        <h2 className="text-lg font-extrabold text-stone-900 flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-teal-700" /> Recent Platform Orders
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-stone-500 border-b border-stone-200">
              <tr>
                <th className="py-2 pr-3">Order #</th>
                <th className="py-2 pr-3">Store</th>
                <th className="py-2 pr-3">Customer</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Payment</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="py-2.5 pr-3 font-bold">{o.order_number}</td>
                  <td className="py-2.5 pr-3">{o.store_name}</td>
                  <td className="py-2.5 pr-3">{o.customer_name}</td>
                  <td className="py-2.5 pr-3"><StatusBadge status={o.status} /></td>
                  <td className="py-2.5 pr-3"><StatusBadge status={o.payment_status} /></td>
                  <td className="py-2.5 text-right font-bold">₹{o.final_total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
