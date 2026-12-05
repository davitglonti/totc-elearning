import React, { useState, useEffect } from 'react';
import { CreditCard, CheckCircle2, Plus } from 'lucide-react';
import { api } from '../../services/api';

export default function SavedCardSelector({
  currentUser,
  selectedCard,
  onSelectCard,
}) {
  const [savedCards, setSavedCards] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      setSavedCards([]);
      setLoaded(true);
      return;
    }
    let mounted = true;
    api.payments
      .getMethods()
      .then((list) => {
        if (!mounted) return;
        const arr = Array.isArray(list) ? list : [];
        setSavedCards(arr);
        if (arr.length > 0 && !selectedCard) {
          const def = arr.find((c) => c.isDefault) || arr[0];
          onSelectCard?.(def);
        }
      })
      .catch(() => {
        if (mounted) setSavedCards([]);
      })
      .finally(() => {
        if (mounted) setLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, [currentUser?.id]);

  if (!loaded || savedCards.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[#131B2E] uppercase tracking-wider">
          შენახული ბარათები
        </span>
        <button
          type="button"
          onClick={() => onSelectCard?.(null)}
          className={`text-xs font-bold flex items-center gap-1 cursor-pointer ${
            !selectedCard ? 'text-[#3525CD]' : 'text-[#777587] hover:text-[#131B2E]'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>სხვა ბარათით გადახდა</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {savedCards.map((card) => {
          const isSelected = selectedCard?.id === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectCard?.(card)}
              className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#EEF2FF] border-[#4F46E5] ring-2 ring-[#4F46E5]/20 shadow-xs'
                  : 'bg-[#FAF8FF] border-[#E2E8F0] hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-7 rounded-md bg-[#131B2E] text-white text-[9px] font-black uppercase flex items-center justify-center shrink-0">
                  {card.brand}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-mono font-bold text-[#131B2E] truncate">
                    •••• {card.last4}
                  </p>
                  <p className="text-[10px] text-[#777587] truncate">
                    {String(card.expiryMonth).padStart(2, '0')}/{String(card.expiryYear).slice(-2)}
                    {card.bankLabel ? ` • ${card.bankLabel}` : ''}
                  </p>
                </div>
              </div>
              {isSelected ? (
                <CheckCircle2 className="w-4 h-4 text-[#4F46E5] shrink-0" />
              ) : (
                <CreditCard className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
