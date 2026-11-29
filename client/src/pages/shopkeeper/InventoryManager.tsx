import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Trash2, Upload, Download } from 'lucide-react';
import { apiFetch, getAuthToken } from '../../lib/api';
import { TRANSLATIONS, type UiLanguage } from '../../i18n/translations';

interface InventoryItem {
  id: string;
  sku_name: string;
  brand: string | null;
  category: string;
  pack_size: number;
  unit: string;
  price: number;
  stock_qty: number;
  in_stock: number;
  aliases_text: string;
}

interface Props {
  lang: UiLanguage;
  storeId: string;
  onToast: (msg: string) => void;
}

export const InventoryManager: React.FC<Props> = ({ lang, storeId, onToast }) => {
  const t = TRANSLATIONS[lang];
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [newSku, setNewSku] = useState({
    sku_name: '',
    brand: '',
    category: 'Groceries',
    pack_size: '1',
    unit: 'kg',
    price: '',
    stock_qty: '20',
  });

  const loadInventory = useCallback(async () => {
    try {
      const data = await apiFetch<{ items: InventoryItem[] }>(
        `/api/stores/${storeId}/inventory?q=${encodeURIComponent(search)}`
      );
      setItems(data.items);
    } catch (err) {
      onToast((err as Error).message);
    }
  }, [storeId, search, onToast]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSku.sku_name.trim() || !newSku.price) return;
    try {
      await apiFetch(`/api/stores/${storeId}/inventory`, {
        method: 'POST',
        body: JSON.stringify({
          sku_name: newSku.sku_name.trim(),
          brand: newSku.brand.trim() || null,
          category: newSku.category,
          pack_size: Number(newSku.pack_size) || 1,
          unit: newSku.unit,
          price: Number(newSku.price),
          stock_qty: Number(newSku.stock_qty) || 0,
          in_stock: true,
        }),
      });
      setNewSku({ sku_name: '', brand: '', category: 'Groceries', pack_size: '1', unit: 'kg', price: '', stock_qty: '20' });
      onToast('Product added to inventory');
      await loadInventory();
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  const handleUpdate = async (item: InventoryItem, patch: Partial<{ price: number; stock_qty: number; in_stock: boolean }>) => {
    try {
      await apiFetch(`/api/stores/${storeId}/inventory/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await loadInventory();
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  const handleDelete = async (itemId: string) => {
    try {
      await apiFetch(`/api/stores/${storeId}/inventory/${itemId}`, { method: 'DELETE' });
      onToast('Product removed');
      await loadInventory();
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const token = getAuthToken();
      const resp = await fetch(`/api/stores/${storeId}/inventory/bulk-upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Upload failed');
      onToast(`Uploaded ${data.total_rows} rows: ${data.inserted} added, ${data.updated} updated`);
      await loadInventory();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      e.target.value = '';
    }
  };

  const downloadSampleCsv = () => {
    const csv = [
      'sku_name,brand,category,pack_size,unit,price,stock_qty,aliases',
      'Fortune Chakki Atta,Fortune,Flours & Grains,5,kg,215,12,aata atta wheat flour',
      'Tata Tea Gold,Tata,Beverages,250,g,148,20,chai patti tea leaves',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kirana-inventory-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Search & Bulk CSV/Excel Upload */}
      <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#7A6371] dark:text-[#BCA3B1] absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, brand or Hindi alias (e.g. aata, tel, cheeni)..."
            className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] pl-9 pr-3 py-2 text-sm focus:border-[#A23B66] dark:focus:border-[#E58AAE] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] px-3 py-2 text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6] cursor-pointer"
          >
            <Download className="w-4 h-4" /> Sample CSV
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-3.5 py-2 text-xs font-bold text-white dark:text-[#130A12] cursor-pointer shadow-xs transition-colors">
            <Upload className="w-4 h-4" /> {t.bulkUpload}
            <input type="file" accept=".csv,.xlsx,.xls" onChange={handleBulkUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* Add single product */}
      <form onSubmit={handleAdd} className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-4 sm:p-5 space-y-3 shadow-xs">
        <p className="text-sm font-bold text-[#2A1622] dark:text-[#FBF1F6]">Add New Product</p>
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input
            type="text"
            required
            value={newSku.sku_name}
            onChange={(e) => setNewSku({ ...newSku, sku_name: e.target.value })}
            placeholder="Product name"
            className="col-span-2 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={newSku.brand}
            onChange={(e) => setNewSku({ ...newSku, brand: e.target.value })}
            placeholder="Brand"
            className="rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min="1"
            value={newSku.price}
            onChange={(e) => setNewSku({ ...newSku, price: e.target.value })}
            placeholder="Price ₹"
            className="rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] px-3 py-2 text-sm"
          />
          <input
            type="number"
            min="0"
            value={newSku.stock_qty}
            onChange={(e) => setNewSku({ ...newSku, stock_qty: e.target.value })}
            placeholder="Stock"
            className="rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-[#2A1622] dark:text-[#FBF1F6] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] px-3 py-2 text-sm font-bold text-white dark:text-[#130A12] cursor-pointer shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        </div>
      </form>

      {/* Inventory Table/Cards */}
      <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] overflow-hidden shadow-xs">
        <div className="px-5 py-3 bg-[#F5E6ED] dark:bg-[#1B0F18] border-b border-[#E9D3DD] dark:border-[#47293D] flex justify-between text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1] uppercase">
          <span>{items.length} Products in Catalog</span>
          <span>Tap Price / Stock / Toggle to Edit</span>
        </div>
        <div className="divide-y divide-[#E9D3DD]/50 dark:divide-[#47293D]/60 max-h-[520px] overflow-y-auto">
          {items.map((item) => (
            <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FDF4F7]/70 dark:hover:bg-[#1B0F18]/60">
              <div className="min-w-[180px] flex-1">
                <p className="font-bold text-[#2A1622] dark:text-[#FBF1F6] text-sm">{item.sku_name}</p>
                <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                  {item.brand || 'Local'} · {item.category} · Pack: {item.pack_size} {item.unit}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex items-center gap-1 text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                  ₹
                  <input
                    type="number"
                    defaultValue={item.price}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val !== item.price) handleUpdate(item, { price: val });
                    }}
                    className="w-16 rounded-lg border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] px-2 py-1 text-right font-bold"
                  />
                </label>

                <label className="flex items-center gap-1 text-xs text-[#7A6371] dark:text-[#BCA3B1]">
                  Qty
                  <input
                    type="number"
                    defaultValue={item.stock_qty}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val !== item.stock_qty) {
                        handleUpdate(item, { stock_qty: val, in_stock: val > 0 });
                      }
                    }}
                    className="w-16 rounded-lg border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-[#2A1622] dark:text-[#FBF1F6] px-2 py-1 text-right font-bold"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => handleUpdate(item, { in_stock: item.in_stock === 0 })}
                  className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                    item.in_stock === 1
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                  }`}
                >
                  {item.in_stock === 1 ? 'In Stock' : 'Out of Stock'}
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                  title="Delete SKU"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
