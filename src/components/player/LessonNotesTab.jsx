import React from 'react';
import { Plus, Play, Trash2 } from 'lucide-react';

export function LessonNotesTab({
  notesList,
  newNoteText,
  setNewNoteText,
  currentVideoTime,
  handleAddNote,
  handleDeleteNote,
  isSavingNote,
  noteError,
  handleSeekToTime,
  formatSeconds,
}) {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="pb-2 border-b border-[#E2E8F0]">
        <h4 className="font-bold text-base text-[#131B2E]">ჩემი ჩანაწერები დროის ნიშნულებით</h4>
        <p className="text-xs text-[#464555]">
          ჩაინიშნეთ მნიშვნელოვანი მომენტები ყურებისას. დროზე დაჭერით ვიდეო ზუსტად იმ მომენტზე გადავა.
        </p>
      </div>

      {/* Add Note Input */}
      <form onSubmit={handleAddNote} className="bg-[#F2F3FF] p-4 rounded-2xl border border-[#E2E8F0] space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold text-[#131B2E]">
          <span>ჩანაწერის შექმნა დროზე:</span>
          <span className="font-mono text-totc-cyan bg-[#FAF8FF] px-3 py-1 rounded-full border border-[#E2E8F0]">
            ⏱️ {formatSeconds(currentVideoTime)}
          </span>
        </div>

        <textarea
          rows="2"
          required
          placeholder="თქვენი პირადი ჩანაწერები..."
          value={newNoteText}
          onChange={(e) => setNewNoteText(e.target.value)}
          className="w-full px-4 py-2.5 rounded-xl bg-[#FAF8FF] border border-[#E2E8F0] text-xs text-[#131B2E] focus:outline-none focus:border-totc-teal"
        />

        {noteError && (
          <p className="text-xs text-red-400 font-medium">{noteError}</p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSavingNote}
            className="px-5 py-2 rounded-full font-bold text-xs bg-totc-teal text-white hover:bg-totc-teal-dark disabled:opacity-50 shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isSavingNote ? 'ინახება...' : 'ჩანაწერის შენახვა'}</span>
          </button>
        </div>
      </form>

      {/* Notes List */}
      <div className="space-y-3">
        {notesList.length === 0 ? (
          <div className="p-6 text-center rounded-2xl bg-[#EAEDFF]/40 border border-[#E2E8F0]/50 text-xs text-[#464555]">
            ამ გაკვეთილზე ჯერ ჩანაწერები არ გაქვთ.
          </div>
        ) : notesList.map((note) => (
          <div
            key={note.id}
            className="p-4 bg-[#F2F3FF] rounded-2xl border border-[#E2E8F0] flex items-start justify-between gap-4 group"
          >
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => handleSeekToTime(note.seconds)}
                className="px-2.5 py-0.5 rounded-full bg-totc-cyan/20 hover:bg-totc-cyan hover:text-[#131B2E] text-totc-cyan font-mono text-[11px] font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-2.5 h-2.5 fill-current" />
                <span>{note.timestamp}</span>
              </button>
              <p className="text-xs text-[#131B2E] leading-relaxed whitespace-pre-wrap">
                {note.text}
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleDeleteNote(note.id)}
              className="text-[#777587] hover:text-red-400 p-1 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              title="ჩანაწერის წაშლა"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
export default LessonNotesTab;
