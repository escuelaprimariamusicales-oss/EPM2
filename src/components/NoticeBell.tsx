import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Notice, UserRole } from '../types';

interface NoticeBellProps {
  uid: string;
  role: UserRole;
  branchId: string;
  onManageClick?: () => void;
}

export const NoticeBell: React.FC<NoticeBellProps> = ({ uid, role, branchId, onManageClick }) => {
  const [globalNotices, setGlobalNotices] = useState<Notice[]>([]);
  const [branchNotices, setBranchNotices] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`epm_read_notices_${uid}`);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'notices'), where('branchId', '==', 'all'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Notice[] = [];
        snap.forEach((d) => {
          list.push(d.data() as Notice);
        });
        setGlobalNotices(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'notices');
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!branchId) {
      setBranchNotices([]);
      return;
    }
    const ref = doc(db, 'branch_bulletins', branchId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { items?: Notice[] };
          setBranchNotices(Array.isArray(data.items) ? data.items : []);
        } else {
          setBranchNotices([]);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `branch_bulletins/${branchId}`);
      }
    );
    return () => unsub();
  }, [branchId]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const visibleNotices = useMemo(() => {
    const combined = [...globalNotices, ...branchNotices];
    const filtered = combined.filter((n) => {
      if (role === 'general_admin') return true;
      return n.targetRole === 'all' || n.targetRole === role;
    });
    const dedup = new Map<string, Notice>();
    for (const item of filtered) {
      dedup.set(item.id, item);
    }
    return Array.from(dedup.values()).sort((a, b) => {
      const ta = a.createdAtIso ? new Date(a.createdAtIso).getTime() : 0;
      const tb = b.createdAtIso ? new Date(b.createdAtIso).getTime() : 0;
      return tb - ta;
    });
  }, [globalNotices, branchNotices, role]);

  const unreadCount = useMemo(
    () => visibleNotices.filter((n) => !readIds.includes(n.id)).length,
    [visibleNotices, readIds]
  );

  const markAllRead = () => {
    const allIds = visibleNotices.map((n) => n.id);
    setReadIds(allIds);
    try {
      localStorage.setItem(`epm_read_notices_${uid}`, JSON.stringify(allIds));
    } catch {
      // Ignore storage quota errors
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Campana de avisos"
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg border border-epm-border bg-white text-epm-ink hover:bg-epm-canvas transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-md bg-epm-accent text-white text-[11px] font-mono tabular-nums font-semibold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-96 bg-white border border-epm-border rounded-xl shadow-lg z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-epm-border bg-epm-canvas">
            <div>
              <h3 className="text-sm font-semibold text-epm-ink">Campana de avisos</h3>
              <p className="text-xs text-epm-muted">
                {unreadCount > 0 ? `${unreadCount} sin leer` : 'Todos los avisos al día'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-epm-accent hover:underline cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Leer todo
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar avisos"
                className="p-1 text-epm-muted hover:text-epm-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-epm-border">
            {visibleNotices.length === 0 ? (
              <div className="p-6 text-center text-sm text-epm-muted">
                No hay avisos publicados por el momento.
              </div>
            ) : (
              visibleNotices.map((notice) => {
                const isUnread = !readIds.includes(notice.id);
                return (
                  <div
                    key={notice.id}
                    className={`p-4 transition-colors ${isUnread ? 'bg-epm-canvas/70' : 'bg-white'}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-epm-muted mb-1">
                      <span>
                        {notice.priority === 'important' ? 'Aviso prioritario' : 'Comunicado'} · {notice.authorName}
                      </span>
                      {isUnread && <span className="font-semibold text-epm-accent">Nuevo</span>}
                    </div>
                    <p className="text-sm font-semibold text-epm-ink mb-1">{notice.title}</p>
                    <p className="text-xs text-epm-muted leading-relaxed">{notice.message}</p>
                  </div>
                );
              })
            )}
          </div>

          {onManageClick && (
            <div className="px-4 py-2.5 border-t border-epm-border bg-epm-canvas flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onManageClick();
                }}
                className="text-xs font-medium text-epm-accent hover:underline cursor-pointer"
              >
                Publicar o administrar avisos
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
