import React, { useState } from 'react';
import {
  CreditCard,
  DownloadSimple,
  ArrowCounterClockwise,
  Truck,
  ShoppingBag,
  CheckCircle,
  Clock,
} from '@phosphor-icons/react';
import { apiFetch, getAuthToken, type Order } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  orders: Order[];
  onRefresh: () => Promise<void>;
  onRepeatOrder: (orderId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

const TIMELINE_STEPS = [
  { key: 'new', label: 'Sent' },
  { key: 'accepted', label: 'Bill Confirmed' },
  { key: 'packed', label: 'Packed' },
  { key: 'out_for_delivery', label: 'On Way / Ready' },
  { key: 'completed', label: 'Completed' },
];

export const OrderTrackingView: React.FC<Props> = ({
  lang,
  orders,
  onRefresh,
  onRepeatOrder,
  onToast,
}) => {
  const t = TRANSLATIONS[lang];
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [upiVpa, setUpiVpa] = useState('priya@okaxis');

  const handleUpiPay = async (order: Order) => {
    setPayingOrderId(order.id);
    try {
      const intentRes = await apiFetch<{
        payment_id: string;
        intent: { provider_order_id: string; upi_intent_uri: string };
      }>('/api/payments/upi/intent', {
        method: 'POST',
        body: JSON.stringify({ order_id: order.id, fulfillment_type: order.fulfillment_type }),
      });

      await apiFetch('/api/payments/upi/verify', {
        method: 'POST',
        body: JSON.stringify({
          payment_id: intentRes.payment_id,
          provider_order_id: intentRes.intent.provider_order_id,
          upi_vpa: upiVpa,
        }),
      });

      onToast(`UPI payment of ₹${order.final_total} captured for ${order.order_number}!`);
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setPayingOrderId(null);
    }
  };

  const handleOfflinePay = async (order: Order, method: 'cod' | 'pay_at_pickup') => {
    setPayingOrderId(order.id);
    try {
      await apiFetch('/api/payments/offline', {
        method: 'POST',
        body: JSON.stringify({
          order_id: order.id,
          method,
          fulfillment_type: method === 'pay_at_pickup' ? 'pickup' : 'delivery',
        }),
      });
      onToast(`Confirmed ${method === 'cod' ? 'Cash on Delivery' : 'Pay at Pickup'} for ${order.order_number}`);
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setPayingOrderId(null);
    }
  };

  const handleSwitchFulfillment = async (order: Order, fulfillmentType: 'delivery' | 'pickup') => {
    try {
      await apiFetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: order.status, fulfillment_type: fulfillmentType }),
      });
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  const downloadPdf = async (order: Order) => {
    const token = getAuthToken();
    const resp = await fetch(`/api/orders/${order.id}/invoice.pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!resp.ok) {
      onToast('Could not download PDF invoice.');
      return;
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${order.order_number}-invoice.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (orders.length === 0) {
    return (
      <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-8 text-center text-[#7A6371] dark:text-[#BCA3B1] font-['Geist',sans-serif] space-y-2">
        <p className="text-base font-bold text-[#2A1622] dark:text-[#FBF1F6]">No orders placed yet</p>
        <p className="text-xs">Speak your grocery list and compare store quotes to place your first local order</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 font-['Geist',sans-serif]">
      {orders.map((order) => {
        const activeIdx =
          order.status === 'ready_for_pickup'
            ? 3
            : TIMELINE_STEPS.findIndex((s) => s.key === order.status);
        const canPay =
          order.bill_confirmed === 1 &&
          order.payment_status === 'pending' &&
          order.status !== 'rejected' &&
          order.status !== 'cancelled';

        return (
          <div
            key={order.id}
            className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl shadow-[0_12px_36px_rgba(162,59,102,0.08)] border border-[#E9D3DD] dark:border-[#47293D] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-[#E9D3DD]/60 dark:border-[#47293D]/70">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-[#2A1622] dark:text-[#FBF1F6]">{order.order_number}</h3>
                  <StatusBadge status={order.status} />
                  <StatusBadge status={order.payment_status} label={`Pay: ${order.payment_status.replace(/_/g, ' ')}`} />
                </div>
                <p className="text-sm font-bold text-[#A23B66] dark:text-[#E58AAE] mt-0.5">{order.store_name}</p>
                <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">{order.store_address}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-black text-[#2A1622] dark:text-[#FBF1F6]">₹{order.final_total}</p>
                <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] font-medium">
                  {order.fulfillment_type === 'pickup' ? 'Store Pickup' : 'Home Delivery'}
                </p>
              </div>
            </div>

            {/* Live Progress Stepper */}
            {order.status !== 'rejected' && order.status !== 'cancelled' && (
              <div className="grid grid-cols-5 gap-1.5 pt-1">
                {TIMELINE_STEPS.map((step, i) => {
                  const done = activeIdx >= i;
                  return (
                    <div key={step.key} className="text-center space-y-1">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          done ? 'bg-[#A23B66] dark:bg-[#E58AAE]' : 'bg-[#E9D3DD] dark:bg-[#47293D]'
                        }`}
                      />
                      <span
                        className={`text-[10px] block font-semibold ${
                          done ? 'text-[#A23B66] dark:text-[#E58AAE]' : 'text-[#7A6371] dark:text-[#BCA3B1]'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Items summary */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1]">Items ({order.items.length}):</p>
              <div className="divide-y divide-[#E9D3DD]/50 dark:divide-[#47293D]/60 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7]/60 dark:bg-[#1B0F18]/60 overflow-hidden text-xs">
                {order.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between p-2.5 px-3">
                    <span className="font-semibold text-[#2A1622] dark:text-[#FBF1F6]">
                      {it.item_name} · {it.confirmed_qty || it.requested_qty} {it.unit}
                    </span>
                    <span className="font-mono font-bold text-[#2A1622] dark:text-[#FBF1F6]">₹{it.line_total}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Udhaar Breakdown on Customer Receipt */}
            {((order.previous_udhaar && order.previous_udhaar > 0) || (order.customer_udhaar && order.customer_udhaar > 0)) && (
              <div className="rounded-2xl p-3.5 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs space-y-1.5">
                <div className="flex justify-between text-[#7A6371] dark:text-[#BCA3B1]">
                  <span>Order Items Total:</span>
                  <span className="font-mono font-bold text-[#2A1622] dark:text-[#FBF1F6]">₹{order.final_total.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-amber-800 dark:text-amber-300 font-bold">
                  <span>Previous Udhaar Balance:</span>
                  <span className="font-mono">+ ₹{(order.previous_udhaar || order.customer_udhaar || 0).toFixed(2)}</span>
                </div>
                <div className="pt-1.5 border-t border-amber-200 dark:border-amber-700/60 flex justify-between font-extrabold text-sm text-[#2A1622] dark:text-[#FBF1F6]">
                  <span>Net Payable (Bill + Udhaar):</span>
                  <span className="font-mono text-base text-amber-700 dark:text-amber-400">
                    ₹{(order.total_with_udhaar || (order.final_total + (order.previous_udhaar || order.customer_udhaar || 0))).toFixed(2)}
                  </span>
                </div>
                <p className="text-[11px] text-amber-900 dark:text-amber-300 font-medium pt-1">
                  * Note: Added money includes ₹{(order.previous_udhaar || order.customer_udhaar || 0).toFixed(2)} of your previous Udhaar money left to pay to {order.store_name}.
                </p>
              </div>
            )}

            {/* Action buttons: Pay, Invoice, Repeat */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPdf(order)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] px-3.5 py-2 text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6] cursor-pointer transition-colors"
                >
                  <DownloadSimple weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
                  <span>Invoice PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRepeatOrder(order.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] px-3.5 py-2 text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6] cursor-pointer transition-colors"
                >
                  <ArrowCounterClockwise weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
                  <span>{t.repeatOrder}</span>
                </button>
              </div>

              {canPay && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={payingOrderId === order.id}
                    onClick={() => handleUpiPay(order)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] text-white dark:text-[#130A12] px-4 py-2 text-xs font-bold shadow-[0_4px_16px_rgba(162,59,102,0.3)] cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <CreditCard weight="bold" className="w-3.5 h-3.5" />
                    <span>Pay with UPI (₹{(order.total_with_udhaar || order.final_total).toFixed(2)})</span>
                  </button>
                  <button
                    type="button"
                    disabled={payingOrderId === order.id}
                    onClick={() => handleOfflinePay(order, order.fulfillment_type === 'pickup' ? 'pay_at_pickup' : 'cod')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#5A2F48] bg-[#F9E4EC] dark:bg-[#3C2237] text-[#83274F] dark:text-[#F2B5CC] hover:bg-[#EFD8E2] px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <span>{order.fulfillment_type === 'pickup' ? 'Pay at Pickup' : 'Cash on Delivery'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
