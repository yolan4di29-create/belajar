import React, { useEffect, useState } from 'react';
import { requestJson } from './api';

function formatNotificationDate(value) {
    return value ? new Date(value).toLocaleString('id-ID') : '';
}

async function markNotificationRead(notification) {
    if (!notification.read_at) {
        await requestJson(`/api/v1/notifications/${notification.id}/read`, { method: 'POST' });
    }
}

export default function NotificationBell() {
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [busy, setBusy] = useState(false);

    async function refresh() {
        try {
            const payload = await requestJson('/api/v1/notifications?per_page=4');
            setNotifications(payload.data ?? []);
            setUnreadCount(payload.unread_count ?? 0);
        } catch {
            // Keep the bell quiet when the session expires; the page handles sign-in.
        }
    }

    useEffect(() => {
        void refresh();
        const timer = window.setInterval(() => void refresh(), 30000);
        return () => window.clearInterval(timer);
    }, []);

    async function openNotification(notification) {
        try {
            await markNotificationRead(notification);
            window.location.assign(notification.url || '/pesanan');
        } catch {
            setIsOpen(false);
            window.location.assign('/notifikasi');
        }
    }

    async function markAllRead() {
        setBusy(true);
        try {
            await requestJson('/api/v1/notifications/read-all', { method: 'POST' });
            setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
            setUnreadCount(0);
        } finally {
            setBusy(false);
        }
    }

    return <div className="relative">
        <button type="button" onClick={() => { setIsOpen((open) => !open); void refresh(); }} aria-label={`Notifikasi${unreadCount ? `, ${unreadCount} belum dibaca` : ''}`} aria-expanded={isOpen} className="relative grid h-10 w-10 place-items-center rounded-full border border-[#e5e8dc] bg-white text-lg text-[#315b3c] hover:bg-[#f0f3e9]">
            <span aria-hidden="true">🔔</span>
            {unreadCount > 0 && <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-[#c64d35] px-1 text-[10px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
        </button>
        {isOpen && <section aria-label="Pratinjau notifikasi" className="absolute right-0 top-12 z-[60] w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#e5e9da] bg-white shadow-xl">
            <header className="flex items-center justify-between border-b border-[#eef0e8] px-4 py-3"><h2 className="text-sm font-semibold">Notifikasi</h2><button type="button" onClick={() => void markAllRead()} disabled={!unreadCount || busy} className="text-xs font-semibold text-[#315b3c] disabled:opacity-40">Tandai dibaca</button></header>
            {notifications.length === 0 ? <p className="px-4 py-7 text-center text-sm text-[#899187]">Belum ada notifikasi.</p> : <div>{notifications.map((notification) => <button type="button" key={notification.id} onClick={() => void openNotification(notification)} className={`block w-full border-b border-[#f0f1ec] px-4 py-3 text-left transition hover:bg-[#f7f8f2] ${notification.read_at ? 'bg-white' : 'bg-[#f5f8ef]'}`}><span className="flex items-start gap-2"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.read_at ? 'bg-transparent' : 'bg-[#6d914d]'}`} /><span className="min-w-0"><strong className="block truncate text-xs">{notification.title}</strong><span className="mt-1 line-clamp-2 block text-xs leading-5 text-[#637065]">{notification.message}</span><span className="mt-1 block text-[10px] text-[#899187]">{formatNotificationDate(notification.created_at)}</span></span></span></button>)}</div>}
            <a href="/notifikasi" onClick={() => setIsOpen(false)} className="block bg-[#f7f8f2] px-4 py-3 text-center text-xs font-semibold text-[#315b3c] transition hover:bg-[#eef3e6]">Lihat semua notifikasi{unreadCount > 0 ? ` · ${unreadCount} belum dibaca` : ''} →</a>
        </section>}
    </div>;
}

export { formatNotificationDate, markNotificationRead };
