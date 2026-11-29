import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Plus,
  Minus,
  Trash,
  Warning,
  CheckCircle,
  Storefront,
  WifiSlash,
} from '@phosphor-icons/react';
import type { ParsedItem } from '../../lib/api';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  items: ParsedItem[];
  onChange: (items: ParsedItem[]) => void;
  onProceedToStores: () => void;
  budgetSummary?: string | null;
  loadingStores?: boolean;
}

const UNITS = ['kg', 'g', 'litre', 'ml', 'dozen', 'packet', 'piece', 'bottle', 'box'];

function getItemEmoji(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('aata') || n.includes('atta') || n.includes('flour') || n.includes('maida') || n.includes('suji')) return '🌾';
  if (n.includes('tel') || n.includes('oil') || n.includes('ghee') || n.includes('mustard')) return '🧈';
  if (n.includes('doodh') || n.includes('milk') || n.includes('paneer') || n.includes('curd') || n.includes('dahi')) return '🥛';
  if (n.includes('chai') || n.includes('tea') || n.includes('coffee')) return '☕';
  if (n.includes('cheeni') || n.includes('sugar') || n.includes('gur') || n.includes('jaggery')) return '🍯';
  if (n.includes('dal') || n.includes('daal') || n.includes('chana') || n.includes('rajma') || n.includes('lentil')) return '🍲';
  if (n.includes('namak') || n.includes('salt') || n.includes('mirch') || n.includes('haldi') || n.includes('masala')) return '🧂';
  if (n.includes('anda') || n.includes('egg') || n.includes('bread')) return '🥚';
  if (n.includes('biscuit') || n.includes('maggi') || n.includes('noodle') || n.includes('snack')) return '🍪';
  if (n.includes('sabzi') || n.includes('aloo') || n.includes('onion') || n.includes('tomato')) return '🥔';
  return '📦';
}

export const EditableList: React.FC<Props> = ({
  lang,
  items,
  onChange,
  onProceedToStores,
  budgetSummary,
  loadingStores,
}) => {
  const t = TRANSLATIONS[lang];
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newUnit, setNewUnit] = useState('kg');

  const updateItem = (idx: number, patch: Partial<ParsedItem>) => {
    const next = items.map((it, i) =>
      i === idx ? { ...it, ...patch, needs_confirmation: false, confidence: Math.max(it.confidence, 0.95) } : it
    );
    onChange(next);
  };

  const incrementQty = (idx: number, delta: number) => {
    const cur = items[idx].quantity;
    const nextQty = Math.max(0.25, Number((cur + delta).toFixed(2)));
    updateItem(idx, { quantity: nextQty });
  };

  const removeItem = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    onChange(copy);
  };

  const addManualItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const qty = Math.max(0.25, Number(newQty) || 1);
    onChange([
      ...items,
      {
        raw_text: `${qty} ${newUnit} ${newName.trim()}`,
        product_name_normalized: newName.trim().toLowerCase(),
        quantity: qty,
        unit: newUnit,
        brand_preference: null,
        confidence: 1,
        needs_confirmation: false,
      },
    ]);
    setNewName('');
    setNewQty('1');
  };

  const lowConfCount = items.filter((it) => it.needs_confirmation || it.confidence < 0.78).length;

  return (
    <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl shadow-[0_12px_36px_rgba(162,59,102,0.08)] border border-[#E9D3DD] dark:border-[#47293D] p-5 sm:p-7 space-y-5 font-['Geist',sans-serif] transition-colors">
      {/* List Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E9D3DD]/60 dark:border-[#47293D]/70">
        <div>
          <h2 className="text-xl font-bold text-[#2A1622] dark:text-[#FBF1F6]">
            {t.yourList} ({items.length})
          </h2>
          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] inline-flex items-center gap-1 mt-0.5 font-medium">
            <WifiSlash weight="bold" className="w-3.5 h-3.5 text-[#A23B66] dark:text-[#E58AAE]" />
            {t.offlineDraftSaved}
          </p>
        </div>

        {lowConfCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-3 py-1 text-xs font-bold text-amber-900 dark:text-amber-200">
            <Warning weight="fill" className="w-3.5 h-3.5 text-amber-600" />
            {lowConfCount} {t.confirmLowConf}
          </span>
        )}
      </div>

      {budgetSummary && (
        <div className="rounded-2xl bg-[#F9E4EC] dark:bg-[#3C2237] border border-[#E9D3DD] dark:border-[#5A2F48] px-4 py-3 text-xs sm:text-sm text-[#2A1622] dark:text-[#FBF1F6] font-semibold leading-relaxed">
          {budgetSummary}
        </div>
      )}

      {items.length === 0 ? (
        <div className="text-center py-10 text-[#7A6371] dark:text-[#BCA3B1] text-sm space-y-2">
          <p className="text-base font-semibold text-[#2A1622] dark:text-[#FBF1F6]">Your basket is empty</p>
          <p className="text-xs">Tap the microphone above or type an item below to begin your list</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const isLowConf = item.needs_confirmation || item.confidence < 0.78;
            const emoji = getItemEmoji(item.product_name_normalized);

            return (
              <div
                key={`${item.raw_text}-${idx}`}
                className={`rounded-2xl border p-4 transition-all shadow-xs ${
                  isLowConf
                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                    : 'bg-[#FDF4F7]/70 dark:bg-[#1B0F18]/80 border-[#E9D3DD] dark:border-[#47293D] hover:border-[#A23B66]/50 dark:hover:border-[#E58AAE]/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Item Image Emoji + Title Input */}
                  <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                    <div className="w-10 h-10 rounded-xl bg-[#FFFBFD] dark:bg-[#231520] border border-[#E9D3DD] dark:border-[#47293D] flex items-center justify-center text-xl shrink-0 shadow-xs">
                      {emoji}
                    </div>
                    <div className="flex-1">
                      <input
                        type="text"
                        value={item.product_name_normalized}
                        onChange={(e) => updateItem(idx, { product_name_normalized: e.target.value })}
                        aria-label="Product name"
                        className="w-full rounded-xl border border-transparent hover:border-[#E9D3DD] focus:border-[#A23B66] dark:focus:border-[#E58AAE] bg-transparent px-2 py-1 text-sm sm:text-base font-bold text-[#2A1622] dark:text-[#FBF1F6] focus:bg-[#FFFBFD] dark:focus:bg-[#231520] focus:outline-none transition-colors capitalize"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-[#7A6371] dark:text-[#BCA3B1] px-2 flex-wrap mt-0.5">
                        <span>Spoken: &ldquo;{item.raw_text}&rdquo;</span>
                        {item.brand_preference && (
                          <span className="font-semibold text-[#A23B66] dark:text-[#E58AAE]">· Brand: {item.brand_preference}</span>
                        )}
                        <span className="font-mono font-bold text-[#2A1622] dark:text-[#FBF1F6] bg-[#FFFBFD] dark:bg-[#231520] px-1.5 py-0.5 rounded-md border border-[#E9D3DD] dark:border-[#47293D]">
                          ~₹{item.estimated_price || Math.round((item.quantity || 1) * 65)}
                        </span>
                        {isLowConf ? (
                          <span className="font-semibold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-md border border-amber-300 dark:border-amber-800">
                            Check qty
                          </span>
                        ) : (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-800">
                            {Math.round((item.confidence || 0.95) * 100)}% match
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quantity Stepper (Picture 1 style) */}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] p-1 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => incrementQty(idx, -0.5)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[#7A6371] dark:text-[#BCA3B1] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] cursor-pointer"
                        title="Decrease"
                      >
                        <Minus weight="bold" className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        step="0.25"
                        min="0.25"
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, { quantity: Math.max(0.25, Number(e.target.value) || 1) })}
                        aria-label="Quantity"
                        className="w-12 text-center text-xs sm:text-sm font-bold text-[#2A1622] dark:text-[#FBF1F6] bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => incrementQty(idx, 0.5)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-[#7A6371] dark:text-[#BCA3B1] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] cursor-pointer"
                        title="Increase"
                      >
                        <Plus weight="bold" className="w-3 h-3" />
                      </button>
                    </div>

                    <select
                      value={item.unit}
                      onChange={(e) => updateItem(idx, { unit: e.target.value })}
                      aria-label="Unit"
                      className="rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] px-2.5 py-1.5 text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6] focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:outline-none"
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>

                    {/* Order reordering and Delete */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg border border-[#E9D3DD] dark:border-[#47293D] text-[#7A6371] dark:text-[#BCA3B1] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] disabled:opacity-30 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp weight="bold" className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                        className="p-1.5 rounded-lg border border-[#E9D3DD] dark:border-[#47293D] text-[#7A6371] dark:text-[#BCA3B1] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] disabled:opacity-30 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown weight="bold" className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Delete item"
                      >
                        <Trash weight="bold" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick manual add */}
      <form onSubmit={addManualItem} className="flex flex-wrap gap-2 pt-3 border-t border-[#E9D3DD]/60 dark:border-[#47293D]/70">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Add extra item (e.g. paneer, poha, soap)"
          className="flex-1 min-w-[160px] rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-3.5 py-2.5 text-xs sm:text-sm text-[#2A1622] dark:text-[#FBF1F6] focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:outline-none"
        />
        <input
          type="number"
          step="0.25"
          min="0.25"
          value={newQty}
          onChange={(e) => setNewQty(e.target.value)}
          className="w-16 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-2 py-2.5 text-xs sm:text-sm font-bold text-center text-[#2A1622] dark:text-[#FBF1F6]"
        />
        <select
          value={newUnit}
          onChange={(e) => setNewUnit(e.target.value)}
          className="rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] px-2.5 py-2.5 text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6]"
        >
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-4 py-2.5 text-xs sm:text-sm font-bold text-white dark:text-[#130A12] shadow-xs cursor-pointer transition-colors"
        >
          <Plus weight="bold" className="w-4 h-4" /> {t.addItem}
        </button>
      </form>

      {/* Main Proceed CTA */}
      {items.length > 0 && (
        <button
          type="button"
          onClick={onProceedToStores}
          disabled={loadingStores}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-6 py-4 text-base sm:text-lg font-bold text-white dark:text-[#130A12] shadow-[0_6px_24px_rgba(162,59,102,0.35)] dark:shadow-[0_6px_24px_rgba(229,138,174,0.35)] transition-all hover:scale-[1.01] cursor-pointer disabled:opacity-50"
        >
          <Storefront weight="fill" className="w-5 h-5" />
          <span>{t.findStores}</span>
        </button>
      )}
    </div>
  );
};
