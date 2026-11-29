import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Truck,
  Plus,
  ArrowDownRight,
  ArrowUpRight,
  Receipt,
  DownloadSimple,
  Money,
  CheckCircle,
  Trash,
} from '@phosphor-icons/react';
import {
  apiFetch,
  type CustomerUdhaarAccount,
  type Supplier,
  type SupplierReceipt,
  type UdhaarTransaction,
} from '../../lib/api';
import { type UiLanguage } from '../../i18n/translations';

interface Props {
  lang: UiLanguage;
  storeId: string;
  storeName: string;
  onToast: (msg: string) => void;
}

interface SupplyItemDraft {
  name: string;
  qty: number;
  unit: string;
  rate: number;
}

export const UdhaarManager: React.FC<Props> = ({ storeId, onToast }) => {
  const [subTab, setSubTab] = useState<'customers' | 'suppliers'>('customers');

  const [customers, setCustomers] = useState<CustomerUdhaarAccount[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerUdhaarAccount | null>(null);
  const [customerTransactions, setCustomerTransactions] = useState<UdhaarTransaction[]>([]);
  const [showCustTxModal, setShowCustTxModal] = useState<'credit_added' | 'payment_settled' | null>(null);
  const [custAmount, setCustAmount] = useState<number>(0);
  const [custNotes, setCustNotes] = useState<string>('');

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [supplierReceipts, setSupplierReceipts] = useState<SupplierReceipt[]>([]);
  const [showAddSupplierModal, setShowAddSupplierModal] = useState<boolean>(false);
  const [showSupplyModal, setShowSupplyModal] = useState<boolean>(false);
  const [showSupplierPayModal, setShowSupplierPayModal] = useState<boolean>(false);
  const [activeReceipt, setActiveReceipt] = useState<SupplierReceipt | null>(null);

  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupPerson, setNewSupPerson] = useState('');
  const [newSupCategory, setNewSupCategory] = useState('Groceries & Staples');
  const [newSupOpening, setNewSupOpening] = useState(0);

  const [supplyTargetSupplierId, setSupplyTargetSupplierId] = useState<string>('');
  const [supplyItems, setSupplyItems] = useState<SupplyItemDraft[]>([
    { name: '', qty: 1, unit: 'packet', rate: 0 },
  ]);
  const [supplyLumpSum, setSupplyLumpSum] = useState<number>(0);
  const [supplyPaidNow, setSupplyPaidNow] = useState<number>(0);
  const [supplyPayMethod, setSupplyPayMethod] = useState<'unpaid' | 'cash' | 'upi' | 'partial'>('unpaid');
  const [supplyNotes, setSupplyNotes] = useState<string>('');

  const [paySupAmount, setPaySupAmount] = useState<number>(0);
  const [paySupMethod, setPaySupMethod] = useState<string>('cash');
  const [paySupNotes, setPaySupNotes] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const loadCustomers = useCallback(async () => {
    try {
      const data = await apiFetch<{ customers: CustomerUdhaarAccount[] }>(
        `/api/udhaar/stores/${storeId}/customers`
      );
      setCustomers(data.customers);
    } catch (err) {
      onToast((err as Error).message);
    }
  }, [storeId, onToast]);

  const loadSuppliers = useCallback(async () => {
    try {
      const data = await apiFetch<{ suppliers: Supplier[] }>(
        `/api/udhaar/stores/${storeId}/suppliers`
      );
      setSuppliers(data.suppliers);
      if (data.suppliers.length > 0 && !supplyTargetSupplierId) {
        setSupplyTargetSupplierId(data.suppliers[0].id);
      }
    } catch (err) {
      onToast((err as Error).message);
    }
  }, [storeId, supplyTargetSupplierId, onToast]);

  useEffect(() => {
    loadCustomers();
    loadSuppliers();
  }, [loadCustomers, loadSuppliers]);

  const handleSelectCustomer = async (cust: CustomerUdhaarAccount) => {
    setSelectedCustomer(cust);
    try {
      const data = await apiFetch<{ transactions: UdhaarTransaction[] }>(
        `/api/udhaar/stores/${storeId}/customers/${cust.customer_id}`
      );
      setCustomerTransactions(data.transactions);
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  const handleSelectSupplier = async (sup: Supplier) => {
    setSelectedSupplier(sup);
    try {
      const data = await apiFetch<{ receipts: SupplierReceipt[] }>(
        `/api/udhaar/stores/${storeId}/suppliers/${sup.id}`
      );
      setSupplierReceipts(data.receipts);
    } catch (err) {
      onToast((err as Error).message);
    }
  };

  const handleCustomerTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || custAmount <= 0) return;
    setLoading(true);
    try {
      await apiFetch(`/api/udhaar/stores/${storeId}/customers/${selectedCustomer.customer_id}/transactions`, {
        method: 'POST',
        body: JSON.stringify({
          type: showCustTxModal,
          amount: custAmount,
          notes: custNotes || undefined,
        }),
      });
      onToast(
        showCustTxModal === 'credit_added'
          ? `Added ₹${custAmount} credit to ${selectedCustomer.customer_name}`
          : `Recorded ₹${custAmount} payment received from ${selectedCustomer.customer_name}`
      );
      setShowCustTxModal(null);
      setCustAmount(0);
      setCustNotes('');
      await loadCustomers();
      const refreshed = await apiFetch<{ ledger: CustomerUdhaarAccount; transactions: UdhaarTransaction[] }>(
        `/api/udhaar/stores/${storeId}/customers/${selectedCustomer.customer_id}`
      );
      setSelectedCustomer(refreshed.ledger);
      setCustomerTransactions(refreshed.transactions);
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName.trim() || !newSupPhone.trim()) return;
    setLoading(true);
    try {
      await apiFetch(`/api/udhaar/stores/${storeId}/suppliers`, {
        method: 'POST',
        body: JSON.stringify({
          name: newSupName.trim(),
          phone: newSupPhone.trim(),
          contact_person: newSupPerson.trim() || undefined,
          category: newSupCategory.trim(),
          opening_balance: Number(newSupOpening) || 0,
        }),
      });
      onToast(`Supplier ${newSupName} added successfully!`);
      setShowAddSupplierModal(false);
      setNewSupName('');
      setNewSupPhone('');
      setNewSupPerson('');
      setNewSupOpening(0);
      await loadSuppliers();
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddSupplyItemRow = () => {
    setSupplyItems([...supplyItems, { name: '', qty: 1, unit: 'packet', rate: 0 }]);
  };

  const handleRemoveSupplyItemRow = (index: number) => {
    setSupplyItems(supplyItems.filter((_, i) => i !== index));
  };

  const handleUpdateSupplyItem = (index: number, patch: Partial<SupplyItemDraft>) => {
    const updated = [...supplyItems];
    updated[index] = { ...updated[index], ...patch };
    setSupplyItems(updated);
  };

  const calculatedItemsTotal = supplyItems.reduce(
    (sum, it) => sum + (it.name.trim() ? Number(it.qty) * Number(it.rate) : 0),
    0
  );
  const effectiveSupplyAmount = supplyLumpSum > 0 ? supplyLumpSum : calculatedItemsTotal;

  const targetSupplier = suppliers.find((s) => s.id === supplyTargetSupplierId) || suppliers[0];
  const targetSupplierPreviousUdhaar = targetSupplier ? Number(targetSupplier.balance) : 0;
  const autoCalculatedTotalDue = Number((effectiveSupplyAmount + targetSupplierPreviousUdhaar).toFixed(2));
  const autoCalculatedNewBalance = Number(Math.max(0, autoCalculatedTotalDue - supplyPaidNow).toFixed(2));

  const handleSupplyDeliverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetSupplier) return;
    if (effectiveSupplyAmount <= 0) {
      onToast('Please enter supplied items or a valid supply amount.');
      return;
    }

    setLoading(true);
    try {
      const validItems = supplyItems
        .filter((it) => it.name.trim().length > 0 && it.rate > 0)
        .map((it) => ({
          name: it.name.trim(),
          qty: Number(it.qty),
          unit: it.unit,
          rate: Number(it.rate),
          line_total: Number((Number(it.qty) * Number(it.rate)).toFixed(2)),
        }));

      const res = await apiFetch<{ ok: boolean; receipt: SupplierReceipt }>(
        `/api/udhaar/stores/${storeId}/suppliers/${targetSupplier.id}/supplies`,
        {
          method: 'POST',
          body: JSON.stringify({
            items: validItems,
            supply_amount: effectiveSupplyAmount,
            paid_amount: Number(supplyPaidNow) || 0,
            payment_method: supplyPayMethod,
            notes: supplyNotes || undefined,
          }),
        }
      );

      onToast(`Supply receipt #${res.receipt.receipt_number} generated!`);
      setActiveReceipt(res.receipt);
      setShowSupplyModal(false);
      setSupplyItems([{ name: '', qty: 1, unit: 'packet', rate: 0 }]);
      setSupplyLumpSum(0);
      setSupplyPaidNow(0);
      setSupplyNotes('');
      await loadSuppliers();
      if (selectedSupplier && selectedSupplier.id === targetSupplier.id) {
        handleSelectSupplier(targetSupplier);
      }
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSupplierPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier || paySupAmount <= 0) return;
    setLoading(true);
    try {
      await apiFetch(`/api/udhaar/stores/${storeId}/suppliers/${selectedSupplier.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: paySupAmount,
          payment_method: paySupMethod,
          notes: paySupNotes || undefined,
        }),
      });
      onToast(`Paid ₹${paySupAmount} to ${selectedSupplier.name}`);
      setShowSupplierPayModal(false);
      setPaySupAmount(0);
      setPaySupNotes('');
      await loadSuppliers();
      const refreshed = await apiFetch<{ receipts: SupplierReceipt[] }>(
        `/api/udhaar/stores/${storeId}/suppliers/${selectedSupplier.id}`
      );
      setSupplierReceipts(refreshed.receipts);
      setSelectedSupplier({
        ...selectedSupplier,
        balance: Math.max(0, selectedSupplier.balance - paySupAmount),
      });
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const totalCustomerUdhaar = customers.reduce((acc, c) => acc + Number(c.balance), 0);
  const totalSupplierUdhaar = suppliers.reduce((acc, s) => acc + Number(s.balance), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl border border-rose-300 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
              Customers Udhaar (लेना है)
            </span>
            <Users weight="bold" className="w-5 h-5 text-rose-700 dark:text-rose-400" />
          </div>
          <p className="text-3xl font-black text-rose-950 dark:text-rose-100 mt-2">
            ₹{totalCustomerUdhaar.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-rose-700 dark:text-rose-400 mt-1 font-medium">
            {customers.filter((c) => c.balance > 0).length} customer(s) with pending balance
          </p>
        </div>

        <div className="rounded-3xl border border-amber-300 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Suppliers Udhaar (देना है)
            </span>
            <Truck weight="bold" className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          </div>
          <p className="text-3xl font-black text-amber-950 dark:text-amber-100 mt-2">
            ₹{totalSupplierUdhaar.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-amber-700 dark:text-amber-400 mt-1 font-medium">
            {suppliers.filter((s) => s.balance > 0).length} supplier(s) with pending balance
          </p>
        </div>

        <div className="rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#7A6371] dark:text-[#BCA3B1]">
              Quick Actions
            </span>
            <p className="text-sm font-semibold text-[#2A1622] dark:text-[#FBF1F6] mt-1">
              Kirana Khata & Deliveries
            </p>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => {
                setSubTab('suppliers');
                setShowSupplyModal(true);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] dark:hover:bg-[#D4739A] text-white dark:text-[#130A12] text-xs font-bold cursor-pointer transition-colors"
            >
              <Plus weight="bold" className="w-3.5 h-3.5" />
              <span>सामान आया (Supply)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubTab('suppliers');
                setShowAddSupplierModal(true);
              }}
              className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6] cursor-pointer hover:bg-[#F5E6ED] dark:hover:bg-[#301E2B] transition-colors"
            >
              <span>+ सप्लायर</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-[#E9D3DD] dark:border-[#47293D] pb-3">
        <div className="inline-flex rounded-2xl bg-[#F5E6ED] dark:bg-[#1B0F18] p-1.5 border border-[#E9D3DD] dark:border-[#47293D]">
          <button
            type="button"
            onClick={() => {
              setSubTab('customers');
              setSelectedSupplier(null);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              subTab === 'customers'
                ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs'
                : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
            }`}
          >
            <Users weight="bold" className="w-4 h-4" />
            <span>Customers Udhaar (ग्राहक उधार)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('suppliers');
              setSelectedCustomer(null);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              subTab === 'suppliers'
                ? 'bg-[#A23B66] text-white dark:bg-[#E58AAE] dark:text-[#130A12] shadow-xs'
                : 'text-[#7A6371] dark:text-[#BCA3B1] hover:text-[#2A1622] dark:hover:text-[#FBF1F6]'
            }`}
          >
            <Truck weight="bold" className="w-4 h-4" />
            <span>Suppliers Udhaar (सप्लायर खाता)</span>
          </button>
        </div>
      </div>

      {subTab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#7A6371] dark:text-[#BCA3B1]">
              Customer Ledgers ({customers.length})
            </h3>
            {customers.length === 0 ? (
              <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-8 text-center text-[#7A6371] dark:text-[#BCA3B1]">
                No customer udhaar accounts recorded yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {customers.map((cust) => {
                  const isSelected = selectedCustomer?.customer_id === cust.customer_id;
                  return (
                    <div
                      key={cust.id}
                      onClick={() => handleSelectCustomer(cust)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-wrap items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-[#A23B66] dark:border-[#E58AAE] bg-[#FDF4F7] dark:bg-[#301E2B] ring-2 ring-[#A23B66]/20'
                          : 'border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] hover:bg-[#FDF4F7]/60 dark:hover:bg-[#1B0F18]/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-[#2A1622] dark:text-[#FBF1F6] text-base">
                            {cust.customer_name}
                          </h4>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[#F5E6ED] dark:bg-[#47293D] text-[#7A6371] dark:text-[#BCA3B1]">
                            ID: {cust.customer_id.slice(0, 8)}
                          </span>
                        </div>
                        <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] mt-0.5">
                          {cust.customer_phone} · {cust.total_orders || 0} order(s) placed
                        </p>
                      </div>

                      <div className="text-right flex items-center gap-4">
                        <div>
                          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] font-semibold">Udhaar Left:</p>
                          <p
                            className={`text-xl font-black ${
                              cust.balance > 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            ₹{cust.balance.toLocaleString('en-IN')}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomer(cust);
                              setShowCustTxModal('credit_added');
                            }}
                            className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 dark:bg-rose-950 dark:hover:bg-rose-900 dark:text-rose-200 text-xs font-bold cursor-pointer transition-colors"
                          >
                            + उधार
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomer(cust);
                              setShowCustTxModal('payment_settled');
                            }}
                            className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 dark:bg-emerald-950 dark:hover:bg-emerald-900 dark:text-emerald-200 text-xs font-bold cursor-pointer transition-colors"
                          >
                            जमा
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#7A6371] dark:text-[#BCA3B1]">
              Customer Ledger History
            </h3>

            {selectedCustomer ? (
              <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-5 space-y-4 shadow-xs">
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-[#2A1622] dark:text-[#FBF1F6] text-lg">
                      {selectedCustomer.customer_name}
                    </h4>
                    <span className="text-xs font-mono font-bold text-[#7A6371] dark:text-[#BCA3B1]">
                      {selectedCustomer.customer_phone}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[#7A6371] dark:text-[#BCA3B1] mt-0.5 break-all">
                    Customer ID: {selectedCustomer.customer_id}
                  </p>
                </div>

                <div className="rounded-2xl p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
                    Current Udhaar Balance Left
                  </span>
                  <p className="text-3xl font-black text-rose-950 dark:text-rose-100 mt-1">
                    ₹{selectedCustomer.balance.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-rose-700 dark:text-rose-400 mt-0.5">
                    Automatically added to the customer&apos;s bill receipt upon order
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCustTxModal('credit_added')}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                  >
                    <ArrowDownRight weight="bold" className="w-4 h-4" />
                    <span>उधार दें (+ Credit)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCustTxModal('payment_settled')}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                  >
                    <ArrowUpRight weight="bold" className="w-4 h-4" />
                    <span>जमा करें (- Payment)</span>
                  </button>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E9D3DD] dark:border-[#47293D]">
                  <p className="text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1]">Recent Ledger Entries:</p>
                  {customerTransactions.length === 0 ? (
                    <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] italic py-3 text-center">
                      No transactions recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {customerTransactions.map((tx) => (
                        <div
                          key={tx.id}
                          className="p-2.5 rounded-xl border border-[#E9D3DD]/70 dark:border-[#47293D]/70 bg-[#FDF4F7]/60 dark:bg-[#1B0F18]/60 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`font-extrabold ${
                                tx.type === 'credit_added' || tx.type === 'order_billed'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {tx.type === 'credit_added'
                                ? '+ उधार दिया'
                                : tx.type === 'order_billed'
                                  ? `+ ऑर्डर #${tx.order_number || ''}`
                                  : '- जमा किया (Payment)'}
                            </span>
                            <span className="font-mono font-bold text-sm">₹{tx.amount}</span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-[#7A6371] dark:text-[#BCA3B1]">
                            <span>{tx.created_at.slice(0, 16).replace('T', ' ')}</span>
                            <span>Bal: ₹{tx.balance_after}</span>
                          </div>
                          {tx.notes && <p className="text-[11px] text-[#2A1622] dark:text-[#FBF1F6]">{tx.notes}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-8 text-center text-[#7A6371] dark:text-[#BCA3B1]">
                Select a customer on the left to view their complete Udhaar history.
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'suppliers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#7A6371] dark:text-[#BCA3B1]">
                Suppliers & Vendors ({suppliers.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSupplierModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] text-xs font-bold text-[#2A1622] dark:text-[#FBF1F6] hover:bg-[#FDF4F7] dark:hover:bg-[#1B0F18] cursor-pointer transition-colors"
              >
                <Plus weight="bold" className="w-3.5 h-3.5" />
                <span>+ नया सप्लायर जोड़ें</span>
              </button>
            </div>

            {suppliers.length === 0 ? (
              <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-8 text-center text-[#7A6371] dark:text-[#BCA3B1]">
                No suppliers registered yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {suppliers.map((sup) => {
                  const isSelected = selectedSupplier?.id === sup.id;
                  return (
                    <div
                      key={sup.id}
                      onClick={() => handleSelectSupplier(sup)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-wrap items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-amber-600 dark:border-amber-500 bg-amber-50/50 dark:bg-amber-950/30 ring-2 ring-amber-500/20'
                          : 'border-[#E9D3DD] dark:border-[#47293D] bg-[#FFFBFD] dark:bg-[#231520] hover:bg-[#FDF4F7]/60 dark:hover:bg-[#1B0F18]/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-[#2A1622] dark:text-[#FBF1F6] text-base">
                            {sup.name}
                          </h4>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 font-bold">
                            {sup.supplier_code}
                          </span>
                        </div>
                        <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] mt-0.5">
                          {sup.category} · Ph: {sup.phone} {sup.contact_person ? `(${sup.contact_person})` : ''}
                        </p>
                      </div>

                      <div className="text-right flex items-center gap-4">
                        <div>
                          <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] font-semibold">Udhaar Left:</p>
                          <p
                            className={`text-xl font-black ${
                              sup.balance > 0
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            ₹{sup.balance.toLocaleString('en-IN')}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => {
                              setSupplyTargetSupplierId(sup.id);
                              setShowSupplyModal(true);
                            }}
                            className="p-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer transition-colors shadow-xs"
                          >
                            📦 सामान आया
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSupplier(sup);
                              setPaySupAmount(sup.balance > 0 ? sup.balance : 0);
                              setShowSupplierPayModal(true);
                            }}
                            className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 dark:bg-emerald-950 dark:hover:bg-emerald-900 dark:text-emerald-200 text-xs font-bold cursor-pointer transition-colors"
                          >
                            भुगतान
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#7A6371] dark:text-[#BCA3B1]">
              Supplier Ledger & Receipts
            </h3>

            {selectedSupplier ? (
              <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-5 space-y-4 shadow-xs">
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="font-extrabold text-[#2A1622] dark:text-[#FBF1F6] text-lg">
                      {selectedSupplier.name}
                    </h4>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                      {selectedSupplier.supplier_code}
                    </span>
                  </div>
                  <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] mt-0.5">
                    {selectedSupplier.category} · {selectedSupplier.phone}
                  </p>
                </div>

                <div className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Pending Udhaar to Pay
                  </span>
                  <p className="text-3xl font-black text-amber-950 dark:text-amber-100 mt-1">
                    ₹{selectedSupplier.balance.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                    Automatically added to the next supply receipt total
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSupplyTargetSupplierId(selectedSupplier.id);
                      setShowSupplyModal(true);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                  >
                    <Receipt weight="bold" className="w-4 h-4" />
                    <span>सामान आया (Receipt)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaySupAmount(selectedSupplier.balance > 0 ? selectedSupplier.balance : 0);
                      setShowSupplierPayModal(true);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                  >
                    <Money weight="bold" className="w-4 h-4" />
                    <span>भुगतान करें (Pay)</span>
                  </button>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E9D3DD] dark:border-[#47293D]">
                  <p className="text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1]">Recent Supply Receipts:</p>
                  {supplierReceipts.length === 0 ? (
                    <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] italic py-3 text-center">
                      No supply receipts recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {supplierReceipts.map((rec) => (
                        <div
                          key={rec.id}
                          className="p-3 rounded-xl border border-[#E9D3DD]/70 dark:border-[#47293D]/70 bg-[#FDF4F7]/60 dark:bg-[#1B0F18]/60 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">
                              {rec.receipt_number}
                            </span>
                            <a
                              href={`/api/udhaar/supplier-receipts/${rec.id}/pdf`}
                              download={`${rec.receipt_number}-supplier-receipt.pdf`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F5E6ED] dark:bg-[#47293D] text-[11px] font-bold text-[#A23B66] dark:text-[#E58AAE] hover:underline"
                            >
                              <DownloadSimple weight="bold" className="w-3 h-3" /> PDF
                            </a>
                          </div>
                          <div className="text-[11px] text-[#7A6371] dark:text-[#BCA3B1] space-y-0.5">
                            <div className="flex justify-between">
                              <span>Supply: ₹{rec.supply_amount}</span>
                              <span>+ Prev Udhaar: ₹{rec.previous_udhaar}</span>
                            </div>
                            <div className="flex justify-between font-bold text-[#2A1622] dark:text-[#FBF1F6]">
                              <span>Total Due: ₹{rec.total_due}</span>
                              <span>Bal Left: ₹{rec.new_udhaar_balance}</span>
                            </div>
                          </div>
                          <p className="text-[10px] text-amber-800 dark:text-amber-300 font-medium">
                            * Includes ₹{rec.previous_udhaar} of previous Udhaar money
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] p-8 text-center text-[#7A6371] dark:text-[#BCA3B1]">
                Select a supplier on the left to view their receipts and Udhaar ledger.
              </div>
            )}
          </div>
        </div>
      )}

      {showCustTxModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] shadow-xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">
              {showCustTxModal === 'credit_added' ? 'उधार जोड़ें (+ Add Credit)' : 'भुगतान जमा करें (- Record Payment)'}
            </h3>
            <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1]">
              Customer: <strong>{selectedCustomer.customer_name}</strong> ({selectedCustomer.customer_phone})
            </p>
            <div className="p-3 rounded-2xl bg-[#FDF4F7] dark:bg-[#1B0F18] border border-[#E9D3DD] dark:border-[#47293D] flex justify-between items-center text-sm">
              <span className="text-[#7A6371] dark:text-[#BCA3B1]">Current Udhaar Left:</span>
              <span className="font-extrabold text-base text-rose-600 dark:text-rose-400">
                ₹{selectedCustomer.balance}
              </span>
            </div>
            <form onSubmit={handleCustomerTxSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1] mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  required
                  value={custAmount || ''}
                  onChange={(e) => setCustAmount(Number(e.target.value) || 0)}
                  placeholder="e.g. 500"
                  className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] text-[#2A1622] dark:text-[#FBF1F6] px-3.5 py-2.5 text-base font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1] mb-1">Notes / Reason</label>
                <input
                  type="text"
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  placeholder="e.g. Cash payment given"
                  className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] text-[#2A1622] dark:text-[#FBF1F6] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCustTxModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || custAmount <= 0}
                  className="px-5 py-2.5 rounded-xl bg-[#A23B66] hover:bg-[#83274F] dark:bg-[#E58AAE] text-white dark:text-[#130A12] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Confirm & Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] shadow-xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">नया सप्लायर जोड़ें (Add Supplier)</h3>
            <form onSubmit={handleAddSupplierSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={newSupName}
                onChange={(e) => setNewSupName(e.target.value)}
                placeholder="Supplier / Agency Name *"
                className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-sm font-semibold"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="tel"
                  required
                  value={newSupPhone}
                  onChange={(e) => setNewSupPhone(e.target.value)}
                  placeholder="Phone Number *"
                  className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-sm font-mono"
                />
                <input
                  type="text"
                  value={newSupPerson}
                  onChange={(e) => setNewSupPerson(e.target.value)}
                  placeholder="Contact Person"
                  className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newSupCategory}
                  onChange={(e) => setNewSupCategory(e.target.value)}
                  placeholder="Category"
                  className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={newSupOpening || ''}
                  onChange={(e) => setNewSupOpening(Number(e.target.value) || 0)}
                  placeholder="Opening Udhaar (₹)"
                  className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-sm font-bold"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSupplierModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#7A6371] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !newSupName.trim()}
                  className="px-5 py-2.5 rounded-xl bg-[#A23B66] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSupplyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] shadow-2xl p-6 max-w-xl w-full space-y-4 my-8">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">
                  📦 सामान आया (Record Supply Delivery)
                </h3>
                <p className="text-xs text-[#7A6371] dark:text-[#BCA3B1] mt-0.5">
                  Automatically calculates previous Udhaar and adds it to the receipt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSupplyModal(false)}
                className="text-[#7A6371] font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSupplyDeliverySubmit} className="space-y-4">
              <select
                value={supplyTargetSupplierId}
                onChange={(e) => setSupplyTargetSupplierId(e.target.value)}
                className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] text-[#2A1622] dark:text-[#FBF1F6] px-3.5 py-2.5 text-sm font-bold"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.supplier_code}) — Existing Udhaar: ₹{s.balance}
                  </option>
                ))}
              </select>

              {targetSupplier && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Existing Udhaar Money Left with {targetSupplier.name}:
                    </span>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      Supplier Code: <code className="font-mono">{targetSupplier.supplier_code}</code>
                    </p>
                  </div>
                  <span className="text-2xl font-black text-amber-950 dark:text-amber-100">
                    ₹{targetSupplierPreviousUdhaar}
                  </span>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#7A6371] dark:text-[#BCA3B1]">Items Delivered:</span>
                  <button
                    type="button"
                    onClick={handleAddSupplyItemRow}
                    className="text-xs font-bold text-[#A23B66] dark:text-[#E58AAE] hover:underline cursor-pointer"
                  >
                    + Add Item Line
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {supplyItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Item name"
                        value={item.name}
                        onChange={(e) => handleUpdateSupplyItem(idx, { name: e.target.value })}
                        className="flex-1 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3 py-1.5 text-xs font-semibold"
                      />
                      <input
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Qty"
                        value={item.qty || ''}
                        onChange={(e) => handleUpdateSupplyItem(idx, { qty: Number(e.target.value) || 0 })}
                        className="w-16 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-2 py-1.5 text-xs text-center font-bold"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        placeholder="Rate ₹"
                        value={item.rate || ''}
                        onChange={(e) => handleUpdateSupplyItem(idx, { rate: Number(e.target.value) || 0 })}
                        className="w-20 rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-2 py-1.5 text-xs text-center font-bold"
                      />
                      {supplyItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSupplyItemRow(idx)}
                          className="p-1.5 text-rose-500 cursor-pointer"
                        >
                          <Trash weight="bold" className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-[#7A6371] dark:text-[#BCA3B1] pt-1">
                  <span>Or Lump Sum Supply Amount:</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="₹ 0.00"
                    value={supplyLumpSum || ''}
                    onChange={(e) => setSupplyLumpSum(Number(e.target.value) || 0)}
                    className="w-28 rounded-lg border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-2 py-1 text-right font-bold text-xs"
                  />
                </div>
              </div>

              <div className="rounded-2xl p-4 bg-[#FDF4F7] dark:bg-[#1B0F18] border border-[#E9D3DD] dark:border-[#47293D] space-y-2 text-xs">
                <div className="flex justify-between">
                  <span>Current Supply Total:</span>
                  <span className="font-mono font-bold">₹{effectiveSupplyAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-amber-800 dark:text-amber-300 font-bold">
                  <span>Previous Udhaar Balance:</span>
                  <span className="font-mono">+ ₹{targetSupplierPreviousUdhaar.toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-[#E9D3DD] dark:border-[#47293D] flex justify-between font-extrabold text-sm">
                  <span>Total Amount Due (Supply + Udhaar):</span>
                  <span className="font-mono text-base text-amber-700 dark:text-amber-400">
                    ₹{autoCalculatedTotalDue.toFixed(2)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div>
                    <label className="block text-[11px] font-bold mb-0.5">Amount Paid Now (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={supplyPaidNow || ''}
                      onChange={(e) => setSupplyPaidNow(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3 py-1.5 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-0.5">Payment Mode</label>
                    <select
                      value={supplyPayMethod}
                      onChange={(e) => setSupplyPayMethod(e.target.value as 'unpaid' | 'cash' | 'upi' | 'partial')}
                      className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3 py-1.5 text-xs"
                    >
                      <option value="unpaid">Unpaid / Full Credit</option>
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="partial">Partial</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E9D3DD] dark:border-[#47293D] flex justify-between font-bold text-xs text-rose-700 dark:text-rose-400">
                  <span>New Remaining Udhaar Balance:</span>
                  <span className="font-mono">₹{autoCalculatedNewBalance.toFixed(2)}</span>
                </div>

                <p className="text-[11px] text-amber-900 dark:text-amber-300 font-semibold pt-1">
                  * Note: Added money includes ₹{targetSupplierPreviousUdhaar.toFixed(2)} of your previous Udhaar money left from previous supplies.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSupplyModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#7A6371] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || effectiveSupplyAmount <= 0}
                  className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-md cursor-pointer disabled:opacity-50"
                >
                  Save & Generate Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-amber-400 dark:border-amber-600 shadow-2xl p-6 max-w-lg w-full space-y-4">
            <div className="flex items-center justify-between border-b border-[#E9D3DD] dark:border-[#47293D] pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle weight="fill" className="w-6 h-6 text-emerald-600" />
                <h3 className="text-lg font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">
                  Supplier Receipt Generated!
                </h3>
              </div>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                {activeReceipt.receipt_number}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-2xl border border-[#E9D3DD] dark:border-[#47293D] bg-[#FDF4F7] dark:bg-[#1B0F18] p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span>Current Supply Total:</span>
                  <span className="font-mono font-bold">₹{activeReceipt.supply_amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-amber-800 dark:text-amber-300 font-bold">
                  <span>Previous Udhaar Added:</span>
                  <span className="font-mono">+ ₹{activeReceipt.previous_udhaar.toFixed(2)}</span>
                </div>
                <div className="pt-1.5 border-t border-[#E9D3DD] dark:border-[#47293D] flex justify-between font-extrabold text-sm">
                  <span>Total Amount Due:</span>
                  <span className="font-mono text-amber-700 dark:text-amber-400">
                    ₹{activeReceipt.total_due.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-100/70 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-xs font-semibold text-center">
                {activeReceipt.udhaar_notice || `Note: Added money includes ₹${activeReceipt.previous_udhaar.toFixed(2)} of Udhaar money left from previous supplies.`}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <a
                href={`/api/udhaar/supplier-receipts/${activeReceipt.id}/pdf`}
                download={`${activeReceipt.receipt_number}-supplier-receipt.pdf`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A23B66] text-white text-xs font-bold shadow-sm"
              >
                <DownloadSimple weight="bold" className="w-4 h-4" />
                <span>Download PDF Receipt</span>
              </a>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="px-5 py-2 rounded-xl border border-[#E9D3DD] text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showSupplierPayModal && selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-[#FFFBFD] dark:bg-[#231520] rounded-3xl border border-[#E9D3DD] dark:border-[#47293D] shadow-xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-extrabold text-[#2A1622] dark:text-[#FBF1F6]">
              सप्लायर को भुगतान करें (Pay Supplier)
            </h3>
            <form onSubmit={handleSupplierPaymentSubmit} className="space-y-3">
              <input
                type="number"
                step="1"
                min="1"
                required
                value={paySupAmount || ''}
                onChange={(e) => setPaySupAmount(Number(e.target.value) || 0)}
                placeholder="Amount to Pay (₹) *"
                className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-base font-bold"
              />
              <select
                value={paySupMethod}
                onChange={(e) => setPaySupMethod(e.target.value)}
                className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-sm"
              >
                <option value="cash">Cash (नकद)</option>
                <option value="upi">UPI / GPay / PhonePe</option>
                <option value="bank_transfer">Bank Transfer / NEFT</option>
              </select>
              <input
                type="text"
                value={paySupNotes}
                onChange={(e) => setPaySupNotes(e.target.value)}
                placeholder="Notes"
                className="w-full rounded-xl border border-[#E9D3DD] dark:border-[#47293D] bg-white dark:bg-[#130A12] px-3.5 py-2.5 text-sm"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSupplierPayModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-[#7A6371] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || paySupAmount <= 0}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
