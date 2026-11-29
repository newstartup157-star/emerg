import React, { useState } from 'react';
import { BellRing, Check, X, Package, Truck, ShoppingBag, CheckCheck } from 'lucide-react';
import { apiFetch, type Order } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  orders: Order[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const OrderQueue: React.FC<Props> = ({ lang, orders, onRefresh, onToast }) => {
  const t = TRANSLATIONS[lang];
  const [draftEdits, setDraftEdits] = useState<
    Record<
      string,
      {
        note: string;
        items: Record<
          string,
          { confirmed_qty: number; unit_price: number; status: Order['items'][number]['status']; alternative_suggestion: string }
        >;
      }
    >
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const getOrderDraft = (order: Order) => {
    if (draftEdits[order.id]) return draftEdits[order.id];
    const itemsMap: Record<
      string,
      { confirmed_qty: number; unit_price: number; status: Order['items'][number]['status']; alternative_suggestion: string }
    > = {};
    for (const it of order.items) {
      itemsMap[it.id] = {
        confirmed_qty: it.confirmed_qty,
        unit_price: it.unit_price,
        status: it.status,
        alternative_suggestion: it.alternative_suggestion || '',
      };
    }
    return { note: order.shopkeeper_note || '', items: itemsMap };
  };

  const updateItemDraft = (
    order: Order,
    itemId: string,
    patch: Partial<{ confirmed_qty: number; unit_price: number; status: Order['items'][number]['status']; alternative_suggestion: string }>
  ) => {
    const current = getOrderDraft(order);
    setDraftEdits({
      ...draftEdits,
      [order.id]: {
        ...current,
        items: {
          ...current.items,
          [itemId]: { ...current.items[itemId], ...patch },
        },
      },
    });
  };

  const handleReview = async (order: Order, action: 'accept' | 'reject') => {
    setBusyId(order.id);
    const draft = getOrderDraft(order);
    try {
      await apiFetch(`/api/orders/${order.id}/shopkeeper-review`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          shopkeeper_note: draft.note || undefined,
          items: order.items.map((it) => ({
            id: it.id,
            confirmed_qty: draft.items[it.id]?.confirmed_qty ?? it.confirmed_qty,
            unit_price: draft.items[it.id]?.unit_price ?? it.unit_price,
            status: draft.items[it.id]?.status ?? it.status,
            alternative_suggestion: draft.items[it.id]?.alternative_suggestion || null,
          })),
        }),
      });
      onToast(action === 'accept' ? `Bill confirmed for ${order.order_number}` : `Order ${order.order_number} declined`);
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleTransition = async (order: Order, nextStatus: string) => {
    setBusyId(order.id);
    try {
      await apiFetch(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      onToast(`${order.order_number} marked as ${nextStatus.replace(/_/g, ' ')}`);
      await onRefresh();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const newCount = orders.filter((o) => o.status === 'new').length;

  return (
    <div className="space-y-4">
      {newCount > 0 && (
        <div className="rounded-2xl bg-amber-100 border border-amber-300 px-4 py-3 flex items-center gap-2.5 text-amber-950 font-bold text-sm">
          <BellRing className="w-5 h-5 text-amber-700 animate-bounce" />
          {newCount} new customer order{newCount > 1 ? 's' : ''} waiting for your bill confirmation!
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-8 text-center text-[#7A6371] dark:text-[#BCA3B1]">
          No orders received for this store yet. Switch to Customer mode to place a voice order!
        </div>
      ) : (
        orders.map((order) => {
          const draft = getOrderDraft(order);
          const isNew = order.status === 'new';

          return (
            <div
              key={order.id}
              className={`bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl shadow-xs border p-5 space-y-4 ${
                isNew ? 'border-amber-400 dark:border-amber-600 ring-2 ring-amber-400/20' : 'border-[#E9D3DD] dark:border-[#47293D]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">{order.order_number}</h3>
                    <StatusBadge status={order.status} />
                    <StatusBadge status={order.payment_status} label={`Pay: ${order.payment_status.replace(/_/g, ' ')}`} />
                  </div>
                  <p className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6] mt-0.5">
                    {order.customer_name} · {order.customer_phone}
                  </p>
                  <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                    {order.fulfillment_type === 'pickup' ? 'Store Pickup' : `Delivery: ${order.delivery_address || 'N/A'}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-[#F5E6ED] dark:bg-[#47293D] text-[#7A6371] dark:text-[#BCA3B1]">
                      Customer ID: {order.customer_id.slice(0, 8)}
                    </span>
                    {order.customer_udhaar !== undefined && order.customer_udhaar > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200 border border-rose-300 dark:border-rose-800">
                        Pending Udhaar: ₹{order.customer_udhaar}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                        Udhaar: ₹0
                      </span>
                    )}
                  </div>
                  {order.customer_note && (
                    <p className="text-xs text-[#A23B66] dark:text-[#E58AAE] mt-1">Customer note: &ldquo;{order.customer_note}&rdquo;</p>
                  )}
                </div>

                <div className="text-right">
                  <p className="text-2xl font-black text-[#A23B66] dark:text-[#E58AAE]">₹{order.final_total}</p>
                  {order.customer_udhaar !== undefined && order.customer_udhaar > 0 && (
                    <div className="text-xs mt-0.5 space-y-0.5 text-right font-semibold">
                      <p className="text-[#7A6371] dark:text-[#BCA3B1]">+ Prev Udhaar: ₹{order.customer_udhaar}</p>
                      <p className="font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">
                        Total Due: ₹{(order.final_total + order.customer_udhaar).toFixed(2)}
                      </p>
                    </div>
                  )}
                  <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">{order.items.length} items</p>
                </div>
              </div>

              {/* Editable Order Items for Shopkeeper */}
              <div className="space-y-2">
                {order.items.map((it) => {
                  const itemDraft = draft.items[it.id] || {
                    confirmed_qty: it.confirmed_qty,
                    unit_price: it.unit_price,
                    status: it.status,
                    alternative_suggestion: it.alternative_suggestion || '',
                  };
                  const lineTotal =
                    itemDraft.status === 'unavailable'
                      ? 0
                      : Number((itemDraft.confirmed_qty * itemDraft.unit_price).toFixed(2));

                  return (
                    <div key={it.id} className="rounded-2xl bg-[#FDF4F7] dark:bg-[#1B0F18] border border-[#E9D3DD] dark:border-[#47293D] p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#2A1622] dark:text-[#FBF1F6] text-sm">{it.item_name}</p>
                          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                            Requested: {it.requested_qty} {it.unit}
                          </p>
                        </div>
                        <span className="font-extrabold text-[#2A1622] dark:text-[#FBF1F6] text-sm">₹{lineTotal}</span>
                      </div>

                      {isNew && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <label className="flex items-center gap-1 text-[#7A6371] dark:text-[#BCA3B1]">
                            Qty:
                            <input
                              type="number"
                              step="0.25"
                              min="0"
                              value={itemDraft.confirmed_qty}
                              onChange={(e) =>
                                updateItemDraft(order, it.id, { confirmed_qty: Number(e.target.value) || 0 })
                              }
                              className="w-16 rounded-lg border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] px-2 py-1 text-center font-bold"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-[#7A6371] dark:text-[#BCA3B1]">
                            Rate ₹:
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={itemDraft.unit_price}
                              onChange={(e) =>
                                updateItemDraft(order, it.id, { unit_price: Number(e.target.value) || 0 })
                              }
                              className="w-20 rounded-lg border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] px-2 py-1 text-center font-bold"
                            />
                          </label>
                          <select
                            value={itemDraft.status}
                            onChange={(e) =>
                              updateItemDraft(order, it.id, {
                                status: e.target.value as Order['items'][number]['status'],
                              })
                            }
                            className="rounded-lg border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] px-2 py-1 font-semibold"
                          >
                            <option value="available">Available</option>
                            <option value="partial">Partial</option>
                            <option value="unavailable">Unavailable</option>
                            <option value="substituted">Substituted</option>
                          </select>
                          <input
                            type="text"
                            value={itemDraft.alternative_suggestion}
                            onChange={(e) =>
                              updateItemDraft(order, it.id, { alternative_suggestion: e.target.value })
                            }
                            placeholder="Suggest alternative (optional)"
                            className="flex-1 min-w-[160px] rounded-lg border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] px-2.5 py-1"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {order.customer_udhaar !== undefined && order.customer_udhaar > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-sm text-amber-900 dark:text-amber-100">
                      Customer has ₹{order.customer_udhaar} Udhaar money left to pay.
                    </span>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                      Automatically added into customer receipt: Order (₹{order.final_total}) + Udhaar (₹{order.customer_udhaar}) = Total Payable ₹{(order.final_total + order.customer_udhaar).toFixed(2)}
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-[11px] block text-amber-800 dark:text-amber-300 font-bold">Total with Udhaar:</span>
                    <span className="text-base font-black text-amber-950 dark:text-amber-100">
                      ₹{(order.final_total + order.customer_udhaar).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {isNew ? (
                <div className="space-y-3 pt-1">
                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) =>
                      setDraftEdits({ ...draftEdits, [order.id]: { ...draft, note: e.target.value } })
                    }
                    placeholder="Add note for customer (e.g. Fresh atta packed, 4 eggs available)"
                    className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] px-3 py-2 text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleReview(order, 'accept')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-4 py-3 text-sm font-bold text-white dark:text-[#130A12] cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
                    >
                      <Check className="w-4 h-4" /> {t.acceptConfirmBill}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleReview(order, 'reject')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 px-4 py-3 text-sm font-bold text-rose-800 cursor-pointer"
                    >
                      <X className="w-4 h-4" /> {t.rejectOrder}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 pt-1">
                  {order.status === 'accepted' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleTransition(order, 'packed')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-4 py-2.5 text-sm font-bold text-white dark:text-[#130A12] cursor-pointer transition-colors shadow-xs"
                    >
                      <Package className="w-4 h-4" /> Mark Packed
                    </button>
                  )}
                  {order.status === 'packed' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() =>
                          handleTransition(
                            order,
                            order.fulfillment_type === 'pickup' ? 'ready_for_pickup' : 'out_for_delivery'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B3F8E] hover:bg-[#63306F] dark:bg-[#D4739A] dark:hover:bg-[#C2557F] px-4 py-2.5 text-sm font-bold text-white dark:text-[#130A12] cursor-pointer transition-colors shadow-xs"
                      >
                        {order.fulfillment_type === 'pickup' ? (
                          <>
                            <ShoppingBag className="w-4 h-4" /> Ready for Pickup
                          </>
                        ) : (
                          <>
                            <Truck className="w-4 h-4" /> Out for Delivery
                          </>
                        )}
                      </button>
                    </>
                  )}
                  {(order.status === 'out_for_delivery' || order.status === 'ready_for_pickup') && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleTransition(order, 'completed')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
                    >
                      <CheckCheck className="w-4 h-4" /> Mark Completed
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
