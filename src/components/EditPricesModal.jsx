import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Search,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  IndianRupee,
  ShoppingBag,
  Utensils,
  Truck,
  Package,
  Sparkles
} from 'lucide-react';
import { PRODUCT_CATEGORIES } from '../data/masterData';
import { bulkUpdateProductPrices } from '../services/api';

// Only these 7 categories allow Takeaway / Parcel packing charges.
// Snacks & Podi always remain ₹0 (No Takeaway Packing).
export const TAKEAWAY_PACKING_CATEGORY_IDS = new Set([
  'cat-kc-signatures',
  'cat-sandwich',
  'cat-milkshakes',
  'cat-lunch',
  'cat-special-drinks',
  'cat-beverages',
  'cat-juices'
]);

const buildInitialEdits = (productsList) => {
  const map = {};
  (productsList || []).forEach((p) => {
    if (!p || p.isSubRecipe || p.isKitchenPrep) return;
    const isTakeawayCat = TAKEAWAY_PACKING_CATEGORY_IDS.has(p.categoryId);
    const dineIn = Number(p.dineInPrice ?? p.price ?? 0);
    const delivery = Number(p.deliveryPrice ?? 0);
    const swiggy = Number(p.swiggyPrice ?? (delivery > 0 ? delivery : dineIn));
    const zomato = Number(p.zomatoPrice ?? (delivery > 0 ? delivery : dineIn));
    const onlinePack = Number(p.packingCharge ?? 0);
    const takeawayPack = isTakeawayCat ? Number(p.takeawayPackingCharge ?? 0) : 0;

    map[p.id] = {
      id: p.id,
      dineInPrice: String(dineIn),
      takeawayPackingCharge: String(takeawayPack),
      deliveryPrice: String(delivery),
      packingCharge: String(onlinePack),
      swiggyPrice: String(swiggy),
      zomatoPrice: String(zomato),
      origDineIn: dineIn,
      origTakeawayPack: takeawayPack,
      origDelivery: delivery,
      origOnlinePack: onlinePack,
      origSwiggy: swiggy,
      origZomato: zomato
    };
  });
  return map;
};

export default function EditPricesModal({
  isOpen,
  onClose,
  products = [],
  categories = [],
  selectedBranch,
  onPricesSaved,
  onEditDishDetails
}) {
  const isBrownBranch = selectedBranch?.id === 'branch-2';
  const branchId = selectedBranch?.id || 'branch-1';

  const [selectedCatId, setSelectedCatId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [edits, setEdits] = useState({});
  const [bulkCatPacking, setBulkCatPacking] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Horizontal mouse drag-to-scroll for Category Bar
  const catScrollRef = useRef(null);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasDraggedRef = useRef(false);

  const handleCatMouseDown = (e) => {
    if (!catScrollRef.current) return;
    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    startXRef.current = e.pageX - catScrollRef.current.offsetLeft;
    scrollLeftRef.current = catScrollRef.current.scrollLeft;
  };

  const handleCatMouseMove = (e) => {
    if (!isDraggingRef.current || !catScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - catScrollRef.current.offsetLeft;
    const walk = (x - startXRef.current) * 1.5;
    if (Math.abs(x - startXRef.current) > 5) {
      hasDraggedRef.current = true;
    }
    catScrollRef.current.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleCatMouseUpOrLeave = () => {
    isDraggingRef.current = false;
  };

  const handleCatWheel = (e) => {
    if (!catScrollRef.current) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      catScrollRef.current.scrollLeft += e.deltaY;
    }
  };

  // Sellable items only (exclude kitchen prep/sub-recipes)
  const sellableProducts = useMemo(() => {
    return (products || []).filter((p) => p && !p.isSubRecipe && !p.isKitchenPrep);
  }, [products]);

  useEffect(() => {
    if (isOpen) {
      setEdits(buildInitialEdits(sellableProducts));
      setSaveMessage('');
      setErrorMessage('');
      setBulkCatPacking('');
    }
  }, [isOpen, sellableProducts]);

  const activeCategories = useMemo(() => {
    return categories && categories.length > 0 ? categories : PRODUCT_CATEGORIES;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sellableProducts.filter((p) => {
      const catMatch = selectedCatId === 'all' || p.categoryId === selectedCatId;
      const searchMatch =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.categoryName || p.category || '').toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [sellableProducts, selectedCatId, searchQuery]);

  const handleFieldChange = (productId, field, value) => {
    setSaveMessage('');
    setErrorMessage('');
    setEdits((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] || {}),
        [field]: value
      }
    }));
  };

  const isRowDirty = (row) => {
    if (!row) return false;
    const toNum = (v) => {
      const n = parseFloat(v);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };
    return (
      toNum(row.dineInPrice) !== row.origDineIn ||
      toNum(row.takeawayPackingCharge) !== row.origTakeawayPack ||
      toNum(row.deliveryPrice) !== row.origDelivery ||
      toNum(row.packingCharge) !== row.origOnlinePack ||
      toNum(row.swiggyPrice) !== row.origSwiggy ||
      toNum(row.zomatoPrice) !== row.origZomato
    );
  };

  const dirtyItems = useMemo(() => {
    return sellableProducts
      .map((p) => {
        const row = edits[p.id];
        if (!row || !isRowDirty(row)) return null;
        const isTakeawayCat = TAKEAWAY_PACKING_CATEGORY_IDS.has(p.categoryId);
        const toNum = (v, fb = 0) => {
          const n = parseFloat(v);
          return Number.isFinite(n) && n >= 0 ? n : fb;
        };
        return {
          id: p.id,
          dineInPrice: toNum(row.dineInPrice, row.origDineIn),
          takeawayPackingCharge: isTakeawayCat ? toNum(row.takeawayPackingCharge, 0) : 0,
          deliveryPrice: toNum(row.deliveryPrice, row.origDelivery),
          packingCharge: toNum(row.packingCharge, row.origOnlinePack),
          swiggyPrice: toNum(row.swiggyPrice, row.origSwiggy),
          zomatoPrice: toNum(row.zomatoPrice, row.origZomato)
        };
      })
      .filter(Boolean);
  }, [sellableProducts, edits]);

  const handleApplyCategoryPacking = () => {
    if (selectedCatId === 'all' || !TAKEAWAY_PACKING_CATEGORY_IDS.has(selectedCatId)) return;
    const parsed = parseFloat(bulkCatPacking);
    if (isNaN(parsed) || parsed < 0) {
      setErrorMessage('Enter a valid non-negative packing amount.');
      return;
    }
    setErrorMessage('');
    setEdits((prev) => {
      const next = { ...prev };
      sellableProducts.forEach((p) => {
        if (p.categoryId === selectedCatId && next[p.id]) {
          next[p.id] = {
            ...next[p.id],
            takeawayPackingCharge: String(parsed)
          };
        }
      });
      return next;
    });
  };

  const handleReset = () => {
    setEdits(buildInitialEdits(sellableProducts));
    setSaveMessage('');
    setErrorMessage('');
    setBulkCatPacking('');
  };

  const handleSaveAll = async () => {
    if (dirtyItems.length === 0 || isSaving) return;
    setIsSaving(true);
    setErrorMessage('');
    setSaveMessage('');

    try {
      const res = await bulkUpdateProductPrices(dirtyItems, branchId);
      if (!res || res.success === false) {
        setErrorMessage(res?.error || 'Could not save prices. Please check your connection.');
        setIsSaving(false);
        return;
      }

      // Sync baseline values so dirty count resets cleanly
      setEdits((prev) => {
        const next = { ...prev };
        dirtyItems.forEach((item) => {
          if (next[item.id]) {
            next[item.id] = {
              ...next[item.id],
              dineInPrice: String(item.dineInPrice),
              takeawayPackingCharge: String(item.takeawayPackingCharge),
              deliveryPrice: String(item.deliveryPrice),
              packingCharge: String(item.packingCharge),
              swiggyPrice: String(item.swiggyPrice),
              zomatoPrice: String(item.zomatoPrice),
              origDineIn: item.dineInPrice,
              origTakeawayPack: item.takeawayPackingCharge,
              origDelivery: item.deliveryPrice,
              origOnlinePack: item.packingCharge,
              origSwiggy: item.swiggyPrice,
              origZomato: item.zomatoPrice
            };
          }
        });
        return next;
      });

      setSaveMessage(`Saved prices for ${dirtyItems.length} item(s) permanently!`);
      if (onPricesSaved) {
        await onPricesSaved(dirtyItems);
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Error saving menu prices.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const isSelectedCatTakeawayEligible = TAKEAWAY_PACKING_CATEGORY_IDS.has(selectedCatId);

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
      className="fixed inset-0 z-[9995] flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-fadeIn"
    >
      <div className="bg-[#fdfbf7] border-2 border-[#cabb9e] rounded-2xl sm:rounded-3xl w-full max-w-6xl h-[94dvh] sm:h-[90vh] flex flex-col overflow-hidden shadow-2xl text-[#11291f]">

        {/* ================================================================= */}
        {/* 1. HEADER BAR                                                     */}
        {/* ================================================================= */}
        <div
          className={`px-4 py-3 sm:px-6 sm:py-4 text-white flex items-center justify-between gap-3 shrink-0 ${
            isBrownBranch
              ? 'bg-gradient-to-r from-[#3E2312] via-[#4A2B16] to-[#3E2312] border-b border-[#C69A4B]/30'
              : 'bg-gradient-to-r from-[#0f3823] via-[#13422a] to-[#0f3823] border-b border-[#d4af37]/30'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`p-2 rounded-xl shrink-0 border ${
                isBrownBranch ? 'bg-[#542A16] border-[#C69A4B]/40 text-[#E5B869]' : 'bg-[#194c31] border-[#4ade80]/30 text-[#4ade80]'
              }`}
            >
              <IndianRupee className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-lg font-serif font-black tracking-tight truncate">
                  Edit Menu — Prices, Packing &amp; Add-ons
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 border border-white/20 shrink-0">
                  {selectedBranch?.name || 'Main Branch'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-white/80 truncate mt-0.5">
                Edit Dine-In, Takeaway Packing (7 categories), Delivery, Swiggy, Zomato &amp; Add-ons
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            title="Close Price Editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ================================================================= */}
        {/* 2. SEARCH + MOUSE-DRAGGABLE CATEGORY BAR + QUICK CATEGORY PACKING */}
        {/* ================================================================= */}
        <div className="bg-[#f5efe6] border-b border-[#ded3c4] p-3 sm:px-6 space-y-2.5 shrink-0">
          {/* Search & Bulk Category Helper Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#557361]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any menu item (e.g. Idli, Coffee, Sandwich)..."
                className="w-full pl-9 pr-8 py-2 bg-white border border-[#cabb9e] rounded-xl text-xs font-bold text-[#11291f] placeholder-[#759080] focus:outline-none focus:ring-2 focus:ring-[#0f3823]/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#557361] hover:text-[#11291f] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {isSelectedCatTakeawayEligible ? (
              <div className="flex items-center gap-2 bg-[#fdfbf7] border border-[#cabb9e] rounded-xl px-2.5 py-1.5 text-xs shrink-0">
                <ShoppingBag className="w-3.5 h-3.5 text-[#0f3823] shrink-0" />
                <span className="font-bold text-[#456351] text-[11px] whitespace-nowrap">
                  Set Takeaway Packing for category:
                </span>
                <div className="relative w-18">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#557361]">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={bulkCatPacking}
                    onChange={(e) => setBulkCatPacking(e.target.value)}
                    placeholder="0"
                    className="w-full pl-5 pr-1.5 py-1 bg-white border border-[#cabb9e] rounded-lg font-mono font-bold text-xs text-[#11291f] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCategoryPacking}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black text-white cursor-pointer whitespace-nowrap ${
                    isBrownBranch ? 'bg-[#3E2312] hover:bg-[#542A16]' : 'bg-[#0f3823] hover:bg-[#194c31]'
                  }`}
                >
                  Apply
                </button>
              </div>
            ) : (
              <div className="text-[11px] font-semibold text-[#557361] flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[#0f3823] shrink-0" />
                <span>
                  Takeaway parcel packing enabled for 7 categories (<strong>Snacks &amp; Podi</strong> stay ₹0)
                </span>
              </div>
            )}
          </div>

          {/* Mouse-Draggable Horizontal Category Filter Tabs */}
          <div
            ref={catScrollRef}
            onMouseDown={handleCatMouseDown}
            onMouseMove={handleCatMouseMove}
            onMouseUp={handleCatMouseUpOrLeave}
            onMouseLeave={handleCatMouseUpOrLeave}
            onWheel={handleCatWheel}
            className="flex items-center gap-1.5 overflow-x-auto overflow-y-hidden no-scrollbar py-0.5 w-full select-none cursor-grab active:cursor-grabbing touch-pan-x"
          >
            {activeCategories.map((cat) => {
              const isActive = selectedCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={(e) => {
                    if (hasDraggedRef.current) {
                      e.preventDefault();
                      return;
                    }
                    setSelectedCatId(cat.id);
                    setBulkCatPacking('');
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? isBrownBranch
                        ? 'bg-[#542A16] text-white ring-1 ring-[#C69A4B] shadow-xs font-extrabold'
                        : 'bg-[#0f3823] text-white ring-1 ring-[#4ade80] shadow-xs font-extrabold'
                      : 'bg-[#ebe0cb] hover:bg-[#dfd3bc] text-[#122c20] border border-[#cabb9e]'
                  }`}
                >
                  <span>{cat.icon || '☕'}</span>
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Status Feedback Banner */}
        {(saveMessage || errorMessage) && (
          <div
            className={`px-4 sm:px-6 py-2 text-xs font-bold flex items-center gap-2 shrink-0 ${
              errorMessage ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
            }`}
          >
            {errorMessage ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{errorMessage || saveMessage}</span>
          </div>
        )}

        {/* ================================================================= */}
        {/* 3. ITEMS LIST (DESKTOP TABLE + MOBILE CARDS)                      */}
        {/* ================================================================= */}
        <div className="flex-1 overflow-y-auto min-h-0 bg-[#fdfbf7]">
          {filteredProducts.length === 0 ? (
            <div className="p-10 text-center text-xs font-bold text-[#557361]">
              No sellable menu items match your search.
            </div>
          ) : (
            <>
              {/* DESKTOP VIEW: Structured Editable Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-[#ebe0cb] text-[#11291f] uppercase text-[10px] font-black border-b border-[#cabb9e] shadow-2xs">
                    <tr>
                      <th className="py-3 px-3 w-44 lg:w-52">Menu Item</th>
                      <th className="py-3 px-1 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Utensils className="w-3 h-3" /> Dine-In (₹)
                        </span>
                      </th>
                      <th className="py-3 px-1 text-center bg-amber-100/60 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-amber-950">
                          <ShoppingBag className="w-3 h-3" /> Takeaway (₹)
                        </span>
                      </th>
                      <th className="py-3 px-1 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Truck className="w-3 h-3" /> Delivery (₹)
                        </span>
                      </th>
                      <th className="py-3 px-1 text-center whitespace-nowrap">Online Pack (₹)</th>
                      <th className="py-3 px-1 text-center text-orange-800 whitespace-nowrap">Swiggy (₹)</th>
                      <th className="py-3 px-1 text-center text-rose-800 whitespace-nowrap">Zomato (₹)</th>
                      <th className="py-3 px-2.5 text-center whitespace-nowrap">Add-ons / Full</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eee4d6]">
                    {filteredProducts.map((p) => {
                      const row = edits[p.id] || {};
                      const dirty = isRowDirty(row);
                      const isTakeawayCat = TAKEAWAY_PACKING_CATEGORY_IDS.has(p.categoryId);
                      const activeAddonsCount = Array.isArray(p.addons)
                        ? p.addons.filter((a) => a && a.isAvailable !== false && a.name).length
                        : 0;

                      return (
                        <tr
                          key={p.id}
                          className={`transition-colors ${
                            dirty ? 'bg-emerald-50/70' : 'hover:bg-[#f7f1e7]'
                          }`}
                        >
                          <td className="py-2.5 px-3 max-w-[180px] lg:max-w-[210px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={p.image}
                                alt={p.name}
                                onError={(e) => { e.target.src = '/branch_main.jpg'; }}
                                className="w-8 h-8 rounded-lg object-cover border border-[#ded3c4] shrink-0 bg-stone-100"
                              />
                              <div className="min-w-0">
                                <p className="font-black text-xs text-[#11291f] truncate" title={p.name}>
                                  {p.name}
                                </p>
                                <p className="text-[10px] text-[#557361] font-semibold truncate">
                                  {p.categoryName || p.category} • {p.servingQty} {p.uom}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-2 px-1 text-center">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.dineInPrice ?? ''}
                              onChange={(e) => handleFieldChange(p.id, 'dineInPrice', e.target.value)}
                              className="w-16 px-1.5 py-1.5 text-center font-mono font-black text-xs bg-white border border-[#cabb9e] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f3823]/40"
                            />
                          </td>

                          <td className="py-2 px-1 text-center bg-amber-50/50">
                            {isTakeawayCat ? (
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={row.takeawayPackingCharge ?? '0'}
                                onChange={(e) => handleFieldChange(p.id, 'takeawayPackingCharge', e.target.value)}
                                className="w-16 px-1.5 py-1.5 text-center font-mono font-black text-xs bg-white border border-amber-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                              />
                            ) : (
                              <span className="inline-block px-2 py-1 rounded-lg bg-stone-100 text-stone-500 border border-stone-200 text-[10px] font-bold whitespace-nowrap">
                                ₹0 (No Pack)
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-1 text-center">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.deliveryPrice ?? ''}
                              onChange={(e) => handleFieldChange(p.id, 'deliveryPrice', e.target.value)}
                              className="w-16 px-1.5 py-1.5 text-center font-mono font-bold text-xs bg-white border border-[#cabb9e] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f3823]/40"
                            />
                          </td>

                          <td className="py-2 px-1 text-center">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.packingCharge ?? '0'}
                              onChange={(e) => handleFieldChange(p.id, 'packingCharge', e.target.value)}
                              className="w-16 px-1.5 py-1.5 text-center font-mono font-bold text-xs bg-white border border-[#cabb9e] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f3823]/40"
                            />
                          </td>

                          <td className="py-2 px-1 text-center">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.swiggyPrice ?? ''}
                              onChange={(e) => handleFieldChange(p.id, 'swiggyPrice', e.target.value)}
                              className="w-16 px-1.5 py-1.5 text-center font-mono font-bold text-xs bg-white border border-orange-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400/40"
                            />
                          </td>

                          <td className="py-2 px-1 text-center">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.zomatoPrice ?? ''}
                              onChange={(e) => handleFieldChange(p.id, 'zomatoPrice', e.target.value)}
                              className="w-16 px-1.5 py-1.5 text-center font-mono font-bold text-xs bg-white border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-400/40"
                            />
                          </td>

                          <td className="py-2 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => onEditDishDetails && onEditDishDetails(p)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer whitespace-nowrap ${
                                activeAddonsCount > 0
                                  ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border-emerald-400'
                                  : isBrownBranch
                                    ? 'bg-[#faf6ee] hover:bg-[#ebdcc8] text-[#3E2312] border-[#C69A4B]'
                                    : 'bg-[#fdfbf7] hover:bg-[#ebdcc8] text-[#0f3823] border-[#cabb9e]'
                              }`}
                              title="Edit full dish details & Add-ons (e.g. Extra Sambar, Extra Cheese)"
                            >
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>{activeAddonsCount > 0 ? `Add-ons (${activeAddonsCount})` : '+ Add-ons'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE VIEW: Neatly Stacked Card Grid */}
              <div className="md:hidden p-3 space-y-3">
                {filteredProducts.map((p) => {
                  const row = edits[p.id] || {};
                  const dirty = isRowDirty(row);
                  const isTakeawayCat = TAKEAWAY_PACKING_CATEGORY_IDS.has(p.categoryId);
                  const activeAddonsCount = Array.isArray(p.addons)
                    ? p.addons.filter((a) => a && a.isAvailable !== false && a.name).length
                    : 0;

                  return (
                    <div
                      key={p.id}
                      className={`rounded-2xl border p-3 shadow-xs space-y-2.5 ${
                        dirty ? 'bg-emerald-50/70 border-emerald-400' : 'bg-white border-[#ded3c4]'
                      }`}
                    >
                      {/* Dish Header */}
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#eee4d6]">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <img
                            src={p.image}
                            alt={p.name}
                            onError={(e) => { e.target.src = '/branch_main.jpg'; }}
                            className="w-10 h-10 rounded-xl object-cover border border-[#ded3c4] shrink-0 bg-stone-100"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-black text-[#11291f] truncate">{p.name}</p>
                            <p className="text-[10px] text-[#557361] font-bold truncate">
                              {p.categoryName || p.category} • {p.servingQty} {p.uom}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {dirty && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9.5px] font-black shrink-0">
                              Edited
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditDishDetails && onEditDishDetails(p)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-black border cursor-pointer whitespace-nowrap ${
                              activeAddonsCount > 0
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                                : 'bg-[#f4ebd9] text-[#0f3823] border-[#cabb9e]'
                            }`}
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>{activeAddonsCount > 0 ? `Add-ons (${activeAddonsCount})` : '+ Add-ons'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Clean 2-Column Price Input Grid */}
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <label className="block font-extrabold text-[#11291f] mb-1">Dine-In Price (₹)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={row.dineInPrice ?? ''}
                            onChange={(e) => handleFieldChange(p.id, 'dineInPrice', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-[#fdfbf7] border border-[#cabb9e] rounded-lg font-mono font-black text-xs text-[#11291f] focus:outline-none focus:ring-2 focus:ring-[#0f3823]/40"
                          />
                        </div>

                        <div>
                          <label className="block font-extrabold text-amber-900 mb-1">Takeaway Pack (₹)</label>
                          {isTakeawayCat ? (
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={row.takeawayPackingCharge ?? '0'}
                              onChange={(e) => handleFieldChange(p.id, 'takeawayPackingCharge', e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-amber-50/50 border border-amber-400 rounded-lg font-mono font-black text-xs text-[#11291f] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                            />
                          ) : (
                            <div className="w-full px-2.5 py-1.5 bg-stone-100 border border-stone-200 rounded-lg font-bold text-[11px] text-stone-500 text-center">
                              ₹0 (No Packing)
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="block font-bold text-[#456351] mb-1">Delivery Price (₹)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={row.deliveryPrice ?? ''}
                            onChange={(e) => handleFieldChange(p.id, 'deliveryPrice', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-[#fdfbf7] border border-[#cabb9e] rounded-lg font-mono font-bold text-xs text-[#11291f] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-[#456351] mb-1">Online Pack (₹)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={row.packingCharge ?? '0'}
                            onChange={(e) => handleFieldChange(p.id, 'packingCharge', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-[#fdfbf7] border border-[#cabb9e] rounded-lg font-mono font-bold text-xs text-[#11291f] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-orange-800 mb-1">Swiggy Price (₹)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={row.swiggyPrice ?? ''}
                            onChange={(e) => handleFieldChange(p.id, 'swiggyPrice', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-[#fdfbf7] border border-orange-300 rounded-lg font-mono font-bold text-xs text-[#11291f] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-rose-800 mb-1">Zomato Price (₹)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={row.zomatoPrice ?? ''}
                            onChange={(e) => handleFieldChange(p.id, 'zomatoPrice', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-[#fdfbf7] border border-rose-300 rounded-lg font-mono font-bold text-xs text-[#11291f] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* ================================================================= */}
        {/* 4. FOOTER ACTION BAR                                              */}
        {/* ================================================================= */}
        <div className="p-3 sm:px-6 bg-[#f5efe6] border-t border-[#ded3c4] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs font-bold text-[#456351] flex items-center justify-between sm:justify-start gap-2">
            <span>
              Showing <strong className="text-[#11291f]">{filteredProducts.length}</strong> of {sellableProducts.length} items
            </span>
            {dirtyItems.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-black">
                {dirtyItems.length} item(s) modified
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              disabled={dirtyItems.length === 0 || isSaving}
              className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold text-stone-700 bg-white hover:bg-stone-100 border border-[#cabb9e] disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAll}
              disabled={dirtyItems.length === 0 || isSaving}
              className={`flex-1 sm:flex-initial px-5 py-2 rounded-xl text-xs font-black text-white shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer ${
                isBrownBranch
                  ? 'bg-[#3E2312] hover:bg-[#542A16] border border-[#704225]'
                  : 'bg-[#0f3823] hover:bg-[#194c31] border border-[#23553e]'
              }`}
            >
              <Save className="w-4 h-4 text-[#4ade80]" />
              <span>{isSaving ? 'Saving...' : `Save All Prices${dirtyItems.length > 0 ? ` (${dirtyItems.length})` : ''}`}</span>
            </button>
          </div>
        </div>

      </div>
    </div>,
    document.body
  );
}
