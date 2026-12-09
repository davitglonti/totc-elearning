import React from 'react';
import { Bot, Send } from 'lucide-react';

const QUICK_PROMPTS = [
  'ამიხსენი ეს ვიდეო მარტივი სიტყვებით',
  'მომეცი პრაქტიკული მაგალითი ჩემს პროექტზე',
  'რა არის მთავარი აზრი ამ მასალაში?',
];

export function AiMentorChatPanel({
  messages,
  sending,
  input,
  setInput,
  sendMessage,
  isQuotaExhausted,
  status,
  endRef,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-[#F3F0FF] rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-3.5 max-h-[380px] overflow-y-auto">
        {messages.length === 0 ? (
          <div className="py-8 text-center space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-white border border-[#6C2BFF]/25 text-[#6C2BFF] shadow-xs flex items-center justify-center mx-auto">
              <Bot className="w-5 h-5" />
            </div>
            <p className="text-xs font-medium text-[#464555] max-w-md mx-auto leading-relaxed">
              დაუსვით ნებისმიერი კითხვა ვიდეოზე, მის შინაარსზე ან თქვენს არჩეულ პროექტზე:
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isQuotaExhausted}
                  onClick={() => sendMessage(q)}
                  className="px-3.5 py-2 rounded-full bg-white hover:bg-[#ECE6FF] border border-[#E2E8F0] hover:border-[#6C2BFF]/40 text-[11px] font-semibold text-[#0B0719] shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, idx) => (
            <div key={idx} className={`flex items-end gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role !== 'user' && (
                <div className="w-7 h-7 rounded-xl bg-[#6C2BFF] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[88%] sm:max-w-[82%] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#6C2BFF] text-white rounded-br-sm shadow-sm font-medium'
                    : 'bg-white text-[#0B0719] border border-[#E2E8F0] rounded-bl-sm shadow-xs'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))
        )}
        {sending && (
          <div className="flex items-end gap-2.5 justify-start">
            <div className="w-7 h-7 rounded-xl bg-[#6C2BFF] text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="px-4 py-3 rounded-2xl bg-white border border-[#E2E8F0] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6C2BFF] animate-bounce [animation-delay:-0.2s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#6C2BFF] animate-bounce [animation-delay:-0.1s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#6C2BFF] animate-bounce" />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {isQuotaExhausted && (
        <div className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          დღიური AI კვოტა ამოიწურა ({status.remainingToday}/{status.dailyLimitPerUser}). კვოტა განახლდება ღამის 12:00 საათზე.
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          disabled={isQuotaExhausted}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isQuotaExhausted ? 'დღიური კვოტა ამოიწურა — სცადეთ ხვალ' : 'დაწერეთ კითხვა ვიდეოს ან თქვენი პროექტის შესახებ...'}
          className="flex-1 min-w-0 px-3.5 sm:px-4 py-3 rounded-full bg-[#F3F0FF] border border-[#E2E8F0] text-xs text-[#0B0719] focus:outline-none focus:border-totc-cyan disabled:opacity-60 disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={sending || !input.trim() || isQuotaExhausted}
          className="px-4 sm:px-5 py-3 rounded-full bg-gradient-to-r from-[#6C2BFF] to-[#5218E5] hover:brightness-110 text-white text-xs font-extrabold disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0 cursor-pointer shadow-md"
        >
          <Send className="w-3.5 h-3.5" />
          <span>გაგზავნა</span>
        </button>
      </form>
    </div>
  );
}

export default AiMentorChatPanel;
