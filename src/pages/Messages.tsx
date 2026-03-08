import { Search, Send, Paperclip, Phone, Video, MoreVertical, Circle, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../data/appData';
import { useToast } from '../ui/toast';

export default function Messages() {
  const { conversations, messages, sendMessage } = useAppData();
  const { pushToast } = useToast();
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState(conversations[0]?.id ?? 1);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const visibleConversations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => !q || `${c.name} ${c.role} ${c.lastMessage}`.toLowerCase().includes(q));
  }, [conversations, query]);

  const active = useMemo(() => visibleConversations.find((c) => c.id === activeId) ?? visibleConversations[0], [activeId, visibleConversations]);
  const thread = useMemo(() => messages.filter((m) => m.conversationId === active?.id), [messages, active?.id]);

  useEffect(() => {
    if (!active && visibleConversations.length > 0) {
      setActiveId(visibleConversations[0].id);
    }
  }, [active, visibleConversations]);

  const handleSend = async () => {
    if (!active) return;
    if (!draft.trim()) return;
    setSending(true);
    try {
      await sendMessage(active.id, draft);
    } catch {
      pushToast('Mode lecture seule actif.', 'error');
      setSending(false);
      return;
    }
    setDraft('');
    setSending(false);
  };

  return (
    <div className="page-shell">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Messagerie interne</h1>
        <p className="text-sm text-slate-500 font-medium mt-1">Communication rapide entre medecins et personnel.</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-4 sm:gap-6">
        <section className="surface-card overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <div className="relative group">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-colors" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                type="text"
                placeholder="Rechercher une conversation..."
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-primary/20 transition-all"
              />
            </div>
          </div>

          <div className="max-h-[560px] overflow-y-auto no-scrollbar">
            {visibleConversations.length === 0 && (
              <div className="p-6 text-sm font-semibold text-slate-500">Aucune conversation trouvee.</div>
            )}
            {visibleConversations.map((conv) => {
              const isActive = active?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  onClick={() => setActiveId(conv.id)}
                  className={`w-full p-4 text-left border-b border-slate-100 transition-all ${
                    isActive ? 'bg-primary/5' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{conv.name}</p>
                      <p className="text-[11px] text-slate-500 font-medium truncate">{conv.role}</p>
                      <p className="text-xs text-slate-600 mt-1 truncate">{conv.lastMessage}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] font-bold text-slate-400">{conv.time}</p>
                      {conv.unread > 0 && (
                        <span className="inline-flex mt-1 size-5 rounded-full bg-primary text-white items-center justify-center text-[10px] font-extrabold">
                          {conv.unread}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
                    <Circle size={8} className={conv.online ? 'fill-emerald-500 text-emerald-500' : 'fill-slate-300 text-slate-300'} />
                    {conv.online ? 'En ligne' : 'Hors ligne'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="surface-card overflow-hidden flex flex-col min-h-[560px]">
          <header className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">{active?.name}</h2>
              <p className="text-xs text-slate-500 font-medium">{active?.role}</p>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button aria-label="Appel vocal" className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-primary hover:bg-slate-50"><Phone size={16} /></button>
              <button aria-label="Appel video" className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-primary hover:bg-slate-50"><Video size={16} /></button>
              <button aria-label="Plus d options" className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-primary hover:bg-slate-50"><MoreVertical size={16} /></button>
            </div>
          </header>

          <div aria-live="polite" className="flex-1 p-4 sm:p-5 space-y-3 bg-slate-50/40 overflow-y-auto no-scrollbar">
            {thread.length === 0 && (
              <div className="text-sm font-semibold text-slate-500">Aucun message dans cette conversation.</div>
            )}
            {thread.map((msg) => (
              <div key={msg.id} className={`max-w-[85%] ${msg.fromMe ? 'ml-auto' : ''}`}>
                <div
                  className={`px-4 py-2.5 rounded-2xl text-sm ${
                    msg.fromMe ? 'bg-primary text-white rounded-tr-md' : 'bg-white border border-slate-200 text-slate-700 rounded-tl-md'
                  }`}
                >
                  {msg.text}
                </div>
                <p className={`mt-1 text-[10px] text-slate-400 font-medium ${msg.fromMe ? 'text-right' : ''}`}>{msg.time}</p>
              </div>
            ))}
          </div>

          <footer className="p-4 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <button aria-label="Joindre un fichier" type="button" className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-primary hover:bg-slate-50">
                <Paperclip size={18} />
              </button>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !sending) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                type="text"
                placeholder="Ecrire un message..."
                className="flex-1 px-4 py-3 bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-primary/20"
              />
              <button
                onClick={() => {
                  void handleSend();
                }}
                disabled={!active || !draft.trim() || sending}
                className="px-4 py-3 rounded-xl bg-primary text-white font-bold text-sm hover:bg-blue-600 transition-all flex items-center gap-2 disabled:opacity-50 disabled:hover:bg-primary"
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                {sending ? 'Envoi...' : 'Envoyer'}
              </button>
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}

