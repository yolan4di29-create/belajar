import React, { useEffect, useState } from 'react';
import { formatPrice, requestJson } from './api';
import { paymentMethodLabels } from './payment';

const orderStatusLabels = {
    pending: 'Menunggu konfirmasi',
    confirmed: 'Dikonfirmasi',
    processing: 'Diproses',
    shipped: 'Dikirim',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
};

function ProfileApp() {
    const [profile, setProfile] = useState(null);
    const [form, setForm] = useState({ name: '', email: '', phone: '' });
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    useEffect(() => {
        let isActive = true;

        Promise.all([requestJson('/api/v1/profile'), requestJson('/api/v1/orders')])
            .then(([profilePayload, orderPayload]) => {
                if (!isActive) {
                    return;
                }

                setProfile(profilePayload.data);
                setForm({
                    name: profilePayload.data.name ?? '',
                    email: profilePayload.data.email ?? '',
                    phone: profilePayload.data.phone ?? '',
                });
                setOrders(orderPayload.data);
            })
            .catch((requestError) => {
                if (isActive) {
                    setError(requestError.message);
                }
            })
            .finally(() => {
                if (isActive) {
                    setLoading(false);
                }
            });

        return () => {
            isActive = false;
        };
    }, []);

    async function saveProfile(event) {
        event.preventDefault();
        setSaving(true);
        setError('');
        setMessage('');

        try {
            const payload = await requestJson('/api/v1/profile', {
                method: 'PATCH',
                body: JSON.stringify(form),
            });

            setProfile(payload.data);
            setForm({
                name: payload.data.name ?? '',
                email: payload.data.email ?? '',
                phone: payload.data.phone ?? '',
            });
            setIsEditing(false);
            setMessage(payload.message);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    function cancelEdit() {
        setForm({
            name: profile?.name ?? '',
            email: profile?.email ?? '',
            phone: profile?.phone ?? '',
        });
        setIsEditing(false);
        setError('');
        setMessage('');
    }

    async function logout() {
        setSaving(true);
        setError('');

        try {
            await requestJson('/api/v1/auth/logout', { method: 'POST' });
            window.location.assign('/');
        } catch (requestError) {
            setError(requestError.message);
            setSaving(false);
        }
    }

    if (loading) {
        return <main className="grid min-h-screen place-items-center bg-[#f7f8f2] text-sm text-[#637065]">Memuat profil…</main>;
    }

    const profileFields = [
        { label: 'Nama lengkap', value: profile?.name },
        { label: 'Email', value: profile?.email },
        { label: 'Nomor telepon / WhatsApp', value: profile?.phone || 'Belum ditambahkan' },
    ];

    return (
        <main className="min-h-screen bg-[#f7f8f2] px-5 py-8 text-[#1b3024] sm:py-12">
            <div className="mx-auto max-w-5xl">
                <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <a href="/" className="text-sm font-semibold text-[#53704d]">← Toko Amad</a>
                        <h1 className="mt-2 text-3xl font-semibold">Profil saya</h1>
                        <p className="mt-1 text-sm text-[#788478]">Kelola data akun dan lihat pesanan Anda.</p>
                    </div>
                    <button type="button" onClick={() => void logout()} disabled={saving} className="rounded-full border border-[#dfe4d7] bg-white px-4 py-2.5 text-sm font-semibold text-[#53704d] disabled:opacity-60">Keluar</button>
                </header>

                {error && <p role="alert" className="mb-4 rounded-xl border border-[#e9c9b8] bg-[#fff4ed] px-4 py-3 text-sm text-[#85452e]">{error}</p>}
                {message && <p role="status" className="mb-4 rounded-xl border border-[#dfe4d7] bg-[#eef3e6] px-4 py-3 text-sm text-[#315b3c]">{message}</p>}

                <section className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                    <aside className="rounded-3xl border border-[#e5e9da] bg-white p-6 sm:p-8">
                        <div className="grid h-16 w-16 place-items-center rounded-full bg-[#eaf1df] text-2xl font-semibold text-[#315b3c]">{profile?.name?.trim()?.charAt(0)?.toLocaleUpperCase('id-ID') || 'A'}</div>
                        <h2 className="mt-4 text-xl font-semibold">{profile?.name}</h2>
                        <p className="mt-1 break-all text-sm text-[#788478]">{profile?.email}</p>
                        <div className="mt-6 border-t border-[#eef0e8] pt-5">
                            <h3 className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Akun pelanggan</h3>
                            <p className="mt-2 text-sm leading-6 text-[#667367]">Pastikan nomor telepon dan email tetap aktif agar Toko Amad dapat menghubungi Anda mengenai pesanan.</p>
                        </div>
                    </aside>

                    <section className="rounded-3xl border border-[#e5e9da] bg-white p-6 sm:p-8">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <h2 className="text-xl font-semibold">Informasi profil</h2>
                                <p className="mt-1 text-sm text-[#788478]">Data akun yang Anda gunakan di Toko Amad.</p>
                            </div>
                            {!isEditing && <button type="button" onClick={() => { setForm({ name: profile?.name ?? '', email: profile?.email ?? '', phone: profile?.phone ?? '' }); setError(''); setMessage(''); setIsEditing(true); }} className="rounded-full border border-[#dfe4d7] px-4 py-2 text-sm font-semibold text-[#315b3c] transition hover:bg-[#f7f8f2]">Edit profil</button>}
                        </div>

                        {isEditing ? <form onSubmit={(event) => void saveProfile(event)}>
                            <div className="mt-6 space-y-4">
                                <label className="block text-sm font-medium">Nama lengkap<input required maxLength="255" autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] bg-white px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                                <label className="block text-sm font-medium">Email<input required type="email" maxLength="255" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] bg-white px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                                <label className="block text-sm font-medium">Nomor telepon / WhatsApp<input required type="tel" inputMode="tel" autoComplete="tel" maxLength="30" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] bg-white px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                            </div>
                            <div className="mt-6 flex flex-wrap gap-3">
                                <button type="submit" disabled={saving} className="rounded-full bg-[#173d2a] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Menyimpan…' : 'Simpan perubahan'}</button>
                                <button type="button" onClick={cancelEdit} disabled={saving} className="rounded-full border border-[#dfe4d7] px-5 py-3 text-sm font-semibold text-[#53704d] disabled:opacity-60">Batal</button>
                            </div>
                        </form> : <dl className="mt-6 divide-y divide-[#eef0e8]">{profileFields.map((field) => <div key={field.label} className="py-4 first:pt-0 last:pb-0"><dt className="text-xs text-[#899187]">{field.label}</dt><dd className="mt-1 break-words text-sm font-medium text-[#1b3024]">{field.value || '—'}</dd></div>)}</dl>}
                    </section>
                </section>

                <section id="riwayat" className="mt-10 scroll-mt-6">
                    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                        <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Aktivitas akun</p><h2 className="mt-1 text-2xl font-semibold">Riwayat pemesanan</h2></div>
                        <a href="/pesanan" className="text-sm font-semibold text-[#315b3c]">Lihat semua pesanan →</a>
                    </div>
                    {orders.length === 0 ? <p className="rounded-2xl border border-[#e5e9da] bg-white p-6 text-sm text-[#788478]">Belum ada pesanan.</p> : <div className="space-y-3">{orders.map((order) => <article key={order.id} className="rounded-2xl border border-[#e5e9da] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{order.order_number}</h3><p className="mt-1 text-xs text-[#899187]">{new Date(order.created_at).toLocaleString('id-ID')}</p></div><span className="rounded-full bg-[#f0f3e9] px-3 py-1.5 text-xs font-semibold">{orderStatusLabels[order.status] ?? order.status}</span></div><div className="mt-4 flex flex-wrap justify-between gap-3 border-t border-[#eef0e8] pt-4 text-sm"><span className="text-[#788478]">{paymentMethodLabels[order.payment_method] ?? order.payment_method ?? 'Pembayaran belum ditentukan'} · {order.payment_status === 'paid' ? 'Lunas' : 'Menunggu pembayaran'}</span><strong>{order.total === null ? `Subtotal ${formatPrice(order.subtotal)}` : formatPrice(order.total)}</strong></div><a href={order.payment_status === 'paid' ? `/pesanan/${order.id}` : '/pesanan'} className="mt-3 inline-flex text-xs font-semibold text-[#315b3c]">Lihat detail pesanan →</a></article>)}</div>}
                </section>
            </div>
        </main>
    );
}

export default ProfileApp;