import React, { useEffect, useState } from 'react';
import { formatNotificationDate, markNotificationRead } from './notifications';
import { requestJson } from './api';

export default function NotificationsPage() {
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function loadNotifications(page = 1, append = false) {
        if (append) setLoadingMore(true);
        else setLoading(true);
        setError('');

        try {
            const payload = await requestJson(`/api/v1/notifications?page=${page}&per_page=20`);
            setNotifications((current) => append ? [...current, ...(payload.data ?? [])] : (payload.data ?? []));
            setUnreadCount(payload.unread_count ?? 0);
            setPagination(payload.pagination ?? { current_page: page, last_page: page, total: payload.data?.length ?? 0 });
        } catch (loadError) {
            setError(loadError.message || 'Notifikasi belum dapat dimuat.');
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    }

    useEffect(() => {
        void loadNotifications();
    }, []);

    async function openNotification(notification) {
        try {
            await markNotificationRead(notification);
            if (!notification.read_at) {
                setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item));
                setUnreadCount((count) => Math.max(0, count - 1));
            }
            window.location.assign(notification.url || '/pesanan');
        } catch (openError) {
            setError(openError.message || 'Notifikasi belum dapat dibuka.');
        }
    }

    async function markAllRead() {
        setBusy(true);
        setError('');
        try {
            await requestJson('/api/v1/notifications/read-all', { method: 'POST' });
            const readAt = new Date().toISOString();
            setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at || readAt })));
            setUnreadCount(0);
        } catch (readError) {
            setError(readError.message || 'Notifikasi belum dapat ditandai sudah dibaca.');
        } finally {
            setBusy(false);
        }
    }

    return <div className="min-h-screen bg-[#f7f8f2] text-[#1b3024]">
        <header className="border-b border-[#e5e9da] bg-white">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
                <a href="/" className="flex items-center gap-3" aria-label="Kembali ke beranda Toko Amad"><img src="/images/toko-amad-logo.png" alt="" className="h-10 w-10 object-contain" /><span><strong className="block text-lg leading-tight">Toko Amad</strong><small className="text-xs text-[#788478]">Sahabat tumbuh petani</small></span></a>
                <a href="/" className="rounded-full border border-[#dfe4d7] px-4 py-2.5 text-sm font-semibold text-[#315b3c] transition hover:bg-[#f7f8f2]">Beranda</a>
            </div>
        </header>
        <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
            <a href="/" className="text-sm font-semibold text-[#53704d] hover:underline">← Kembali</a>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Pusat informasi</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Notifikasi</h1><p className="mt-2 text-sm text-[#788478]">Riwayat pemberitahuan untuk akun Anda.</p></div><button type="button" onClick={() => void markAllRead()} disabled={!unreadCount || busy} className="rounded-full border border-[#dfe4d7] bg-white px-4 py-2.5 text-sm font-semibold text-[#315b3c] transition hover:bg-[#eef3e6] disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Memproses…' : 'Tandai semua dibaca'}</button></div>
            <div className="mt-6 flex items-center justify-between rounded-2xl border border-[#e5e9da] bg-white px-5 py-4 text-sm"><span className="text-[#637065]">Total {pagination.total ?? notifications.length} notifikasi</span><span className="rounded-full bg-[#f0f3e9] px-3 py-1 text-xs font-semibold text-[#315b3c]">{unreadCount} belum dibaca</span></div>
            {error && <p role="alert" className="mt-4 rounded-xl border border-[#ead8ce] bg-[#fff4ed] px-4 py-3 text-sm text-[#85452e]">{error}</p>}
            <section aria-label="Riwayat notifikasi" className="mt-4 overflow-hidden rounded-2xl border border-[#e5e9da] bg-white shadow-sm">
                {loading ? <p className="p-8 text-center text-sm text-[#788478]">Memuat notifikasi…</p> : notifications.length === 0 ? <p className="p-10 text-center text-sm text-[#788478]">Belum ada notifikasi.</p> : <div className="divide-y divide-[#eef0e8]">{notifications.map((notification) => <article key={notification.id} className={`px-5 py-5 sm:px-6 ${notification.read_at ? 'bg-white' : 'bg-[#f7f9f2]'}`}><div className="flex items-start gap-3"><span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${notification.read_at ? 'bg-[#d9ded3]' : 'bg-[#6d914d]'}`} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-sm font-semibold sm:text-base">{notification.title}</h2><time className="text-xs text-[#899187]">{formatNotificationDate(notification.created_at)}</time></div><p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#637065]">{notification.message}</p>{notification.order_number && <p className="mt-2 text-xs font-medium text-[#788478]">Nomor pesanan: {notification.order_number}</p>}<button type="button" onClick={() => void openNotification(notification)} className="mt-3 inline-flex text-xs font-semibold text-[#315b3c] hover:underline">Buka informasi terkait →</button></div></div></article>)}</div>}
            </section>
            {!loading && pagination.current_page < pagination.last_page && <div className="mt-5 text-center"><button type="button" onClick={() => void loadNotifications(pagination.current_page + 1, true)} disabled={loadingMore} className="rounded-full bg-[#173d2a] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#315b3c] disabled:opacity-60">{loadingMore ? 'Memuat…' : 'Muat notifikasi sebelumnya'}</button></div>}
        </main>
    </div>;
}
