import React, { useState } from 'react';
import {
  Send, Mail, Bell, Users, CheckCircle2, Loader2, AlertCircle
} from 'lucide-react';
import { adminApi } from '../../services/api/adminApi';

const AUDIENCES = [
  { id: 'All', label: 'ყველა აქტიური მომხმარებელი' },
  { id: 'Students', label: 'მხოლოდ სტუდენტები' },
  { id: 'Instructors', label: 'მხოლოდ ლექტორები' },
  { id: 'Pro', label: 'UnarAi Pro გამომწერები' },
  { id: 'B2B', label: 'B2B კორპორატიული გუნდები' },
];

const CHANNELS = [
  { id: 'Both', label: 'ორივე (ზარი + ელ-ფოსტა)', icon: Send },
  { id: 'InApp', label: 'მხოლოდ პლატფორმის ზარი', icon: Bell },
  { id: 'Email', label: 'მხოლოდ ელ-ფოსტა (Email)', icon: Mail },
];

export function AdminBroadcastTab({ setActionMessage }) {
  const [audience, setAudience] = useState('All');
  const [channel, setChannel] = useState('Both');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetPage, setTargetPage] = useState('courses');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    if (!window.confirm('დარწმუნებული ხართ, რომ გსურთ მასობრივი შეტყობინების გაგზავნა არჩეულ აუდიტორიაზე?')) {
      return;
    }

    setSending(true);
    setResult(null);
    try {
      const res = await adminApi.sendBroadcast({
        audience,
        channel,
        title: title.trim(),
        message: message.trim(),
        targetPage: targetPage || null,
      });
      setResult(res);
      setActionMessage?.({
        type: 'success',
        text: `✓ გაგზავნილია ${res.targetUsers} მომხმარებელთან (ზარი: ${res.notificationsSent}, Email: ${res.emailsSent}).`,
      });
      setTitle('');
      setMessage('');
    } catch (err) {
      setActionMessage?.({ type: 'error', text: err.message || 'შეტყობინების გაგზავნა ვერ მოხერხდა.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-[26px] border border-[#E2E8F0] p-6 sm:p-8 shadow-xs space-y-6"
      >
        <div>
          <h3 className="font-poppins font-bold text-xl text-[#0B0719] flex items-center gap-2">
            <Send className="w-5 h-5 text-[#6C2BFF]" />
            <span>1-Click მასობრივი შეტყობინება &amp; Email (Broadcast)</span>
          </h3>
          <p className="text-xs text-zinc-500 mt-1">
            ერთი დაჭერით გაუგზავნეთ განცხადება, აქცია ან სიახლე პლატფორმის ზარზე და/ან მომხმარებლების ელ-ფოსტაზე.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Audience Selection */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-[#0B0719] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#6C2BFF]" />
              <span>მიზნობრივი აუდიტორია</span>
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs font-semibold text-[#0B0719] bg-white"
            >
              {AUDIENCES.map((a) => (
                <option key={a.id} value={a.id}>{a.label}</option>
              ))}
            </select>
          </div>

          {/* Target Page after click */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-[#0B0719]">გვერდი შეტყობინებაზე დაჭერისას</label>
            <select
              value={targetPage}
              onChange={(e) => setTargetPage(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs font-semibold text-[#0B0719] bg-white"
            >
              <option value="courses">კურსების კატალოგი</option>
              <option value="dashboard">სტუდენტის კაბინეტი</option>
              <option value="membership">UnarAi Pro გამოწერა</option>
              <option value="blog">ბლოგი და სიახლეები</option>
              <option value="home">მთავარი გვერდი</option>
            </select>
          </div>
        </div>

        {/* Channel Picker */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#0B0719]">გაგზავნის არხი</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CHANNELS.map((ch) => {
              const Icon = ch.icon;
              const active = channel === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setChannel(ch.id)}
                  className={`p-3.5 rounded-2xl border text-left flex items-center gap-2.5 text-xs font-bold cursor-pointer transition-all ${
                    active
                      ? 'bg-[#0B0719] text-white border-[#0B0719] shadow-sm'
                      : 'bg-[#FAFAFB] text-[#0B0719] border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-violet-300' : 'text-[#6C2BFF]'}`} />
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Title & Body */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">სათაური / Email Subject *</label>
            <input
              type="text"
              required
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="მაგ: ახალი React & AI სასწავლო კურსი უკვე ხელმისაწვდომია!"
              className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs sm:text-sm font-semibold text-[#0B0719]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#0B0719]">შეტყობინების ტექსტი *</label>
            <textarea
              required
              rows={5}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="დაწერეთ ტექსტი მომხმარებლებისთვის..."
              className="w-full px-4 py-3 rounded-xl border border-[#E2E8F0] focus:border-[#6C2BFF] outline-none text-xs sm:text-sm text-[#0B0719] leading-relaxed"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-zinc-100">
          <span className="text-[11px] text-zinc-500">
            დაბლოკილი და წაშლილი ანგარიშები ავტომატურად გამოტოვებულია.
          </span>
          <button
            type="submit"
            disabled={sending}
            className="px-7 py-3 rounded-full bg-[#6C2BFF] hover:bg-[#5B1DF0] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{sending ? 'იგზავნება...' : 'გაგზავნა 1 კლიკით'}</span>
          </button>
        </div>

        {result && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>გაგზავნა დასრულდა!</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-semibold">
              <span>სამიზნე: {result.targetUsers}</span>
              <span>პლატფორმის ზარი: {result.notificationsSent}</span>
              <span>ელ-ფოსტა: {result.emailsSent}</span>
              {result.emailFailures > 0 && (
                <span className="text-amber-700 inline-flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> ვერ გაიგზავნა: {result.emailFailures}
                </span>
              )}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

export default AdminBroadcastTab;
