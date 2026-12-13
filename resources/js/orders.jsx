import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { formatPrice, requestFormData, requestJson } from './api';
import { paymentAccounts, paymentMethodLabels } from './payment';

const orderStatusLabels = {
    pending: 'Menunggu konfirmasi',
    confirmed: 'Dikonfirmasi',
    processing: 'Diproses',
    shipped: 'Dikirim',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
};

function getDeliveryMapUrl(address) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}

function OrdersApp() {
    const [orders, setOrders] = useState([]);
    const [receipt, setReceipt] = useState(null);
    const [status, setStatus] = useState('loading');
    const [message, setMessage] = useState('');
    const [deliveryBusyOrderId, setDeliveryBusyOrderId] = useState(null);
    const [cancelBusyOrderId, setCancelBusyOrderId] = useState(null);
    const [deliveryMessage, setDeliveryMessage] = useState('');
    const [proofFiles, setProofFiles] = useState({});
    const [proofMessages, setProofMessages] = useState({});
    const [proofBusyOrderId, setProofBusyOrderId] = useState(null);
    const selectedOrderId = window.location.pathname.split('/')[2];

    async function confirmDelivery(order) {
        if (!window.confirm('Konfirmasi bahwa pesanan ini sudah sampai dan diterima?')) {
            return;
        }

        setDeliveryBusyOrderId(order.id);
        setDeliveryMessage('');

        try {
            const payload = await requestJson(`/api/v1/orders/${order.id}/received`, { method: 'PATCH' });
            setOrders((currentOrders) => currentOrders.map((currentOrder) => (
                currentOrder.id === order.id ? payload.data : currentOrder
            )));
            setDeliveryMessage(`Pesanan ${order.order_number} dikonfirmasi telah diterima dan statusnya diperbarui untuk admin.`);
        } catch (error) {
            setDeliveryMessage(error.message);
        } finally {
            setDeliveryBusyOrderId(null);
        }
    }
    async function cancelOrder(order) {
        const confirmText = order.payment_status === 'paid'
            ? `Batalkan pesanan ${order.order_number}? Pengembalian dana akan diproses ke nomor WhatsApp pengirim ${order.customer_phone}.`
            : `Batalkan pesanan ${order.order_number}?`;

        if (!window.confirm(confirmText)) {
            return;
        }

        setCancelBusyOrderId(order.id);
        setDeliveryMessage('');

        try {
            const payload = await requestJson(`/api/v1/orders/${order.id}/cancel`, { method: 'PATCH' });
            setOrders((currentOrders) => currentOrders.map((currentOrder) => (
                currentOrder.id === order.id ? payload.data : currentOrder
            )));
            setDeliveryMessage(order.payment_status === 'paid'
                ? `Pesanan ${order.order_number} dibatalkan. Pengembalian dana akan diproses ke nomor WhatsApp pengirim ${order.customer_phone}.`
                : `Pesanan ${order.order_number} berhasil dibatalkan.`);
        } catch (error) {
            setDeliveryMessage(error.message);
        } finally {
            setCancelBusyOrderId(null);
        }
    }

    async function submitPaymentProof(event, order) {
        event.preventDefault();
        const file = proofFiles[order.id];

        if (!file) {
            setProofMessages((current) => ({ ...current, [order.id]: 'Pilih foto atau file bukti pembayaran terlebih dahulu.' }));
            return;
        }

        const formData = new FormData();
        formData.append('payment_proof', file);
        setProofBusyOrderId(order.id);
        setProofMessages((current) => ({ ...current, [order.id]: '' }));

        try {
            const payload = await requestFormData(`/api/v1/orders/${order.id}/payment-proof`, {
                method: 'POST',
                body: formData,
            });
            setOrders((current) => current.map((item) => item.id === order.id ? payload.data : item));
            setProofFiles((current) => ({ ...current, [order.id]: null }));
            setProofMessages((current) => ({ ...current, [order.id]: 'Bukti terkirim. Admin akan memeriksanya sebelum mengonfirmasi pembayaran.' }));
        } catch (error) {
            setProofMessages((current) => ({ ...current, [order.id]: error.message }));
        } finally {
            setProofBusyOrderId(null);
        }
    }
    useEffect(() => {
        const endpoint = selectedOrderId
            ? `/api/v1/orders/${selectedOrderId}/receipt`
            : '/api/v1/orders';

        requestJson(endpoint)
            .then((payload) => {
                if (selectedOrderId) {
                    setReceipt(payload.data);
                } else {
                    setOrders(payload.data);
                }
                setStatus('ready');
            })
            .catch((error) => {
                setMessage(error.message);
                setStatus('error');
            });
    }, [selectedOrderId]);

    if (status === 'loading') {
        return <main className="grid min-h-screen place-items-center bg-[#f7f8f2] text-sm text-[#637065]">Memuat pesanan…</main>;
    }

    if (status === 'error') {
        return <main className="mx-auto grid min-h-screen max-w-xl place-items-center bg-[#f7f8f2] px-5 text-center text-[#1b3024]"><div><p className="font-semibold">{message}</p><a href="/pesanan" className="mt-5 inline-block rounded-full bg-[#173d2a] px-5 py-3 text-sm font-semibold text-white">Kembali ke pesanan</a></div></main>;
    }

    if (receipt) {
        return (
            <main className="min-h-screen bg-[#f7f8f2] px-5 py-8 text-[#1b3024] sm:py-12 print:bg-white print:py-0">
                <article className="mx-auto max-w-2xl rounded-3xl border border-[#e5e9da] bg-white p-6 shadow-sm sm:p-10 print:border-0 print:p-0 print:shadow-none">
                    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-[#dfe4d7] pb-6">
                        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#71825e]">Toko Amad</p><h1 className="mt-2 text-2xl font-semibold">Struk pembayaran</h1><p className="mt-2 text-sm text-[#788478]">{receipt.order_number}</p></div>
                        <span className="rounded-full bg-[#eaf1df] px-3 py-1.5 text-xs font-semibold text-[#315b3c]">LUNAS</span>
                    </header>
                    <section className="grid gap-4 border-b border-dashed border-[#dfe4d7] py-6 text-sm sm:grid-cols-2">
                        <div><p className="text-xs text-[#899187]">Pelanggan</p><p className="mt-1 font-semibold">{receipt.customer_name}</p><p className="text-[#788478]">{receipt.customer_email}</p></div>
                        <div><p className="text-xs text-[#899187]">Tanggal pembayaran</p><p className="mt-1 font-semibold">{receipt.paid_at ? new Date(receipt.paid_at).toLocaleString('id-ID') : '—'}</p></div>
                        <div><p className="text-xs text-[#899187]">Alamat pengiriman</p><p className="mt-1 leading-6">{receipt.shipping_address}</p></div>
                        <div><p className="text-xs text-[#899187]">Metode pembayaran</p><p className="mt-1 font-semibold">{paymentMethodLabels[receipt.payment_method] ?? receipt.payment_method}</p></div>
                    </section>
                    <section className="space-y-3 border-b border-dashed border-[#dfe4d7] py-6">
                        {receipt.items?.map((item) => <div key={`${receipt.id}-${item.product_id}`} className="flex justify-between gap-4 text-sm"><span>{item.product_name} × {item.quantity}</span><span className="shrink-0 font-medium">{formatPrice(item.line_total)}</span></div>)}
                    </section>
                    <section className="space-y-2 py-6 text-sm">
                        <div className="flex justify-between"><span className="text-[#788478]">Subtotal</span><span>{formatPrice(receipt.subtotal)}</span></div>
                        <div className="flex justify-between"><span className="text-[#788478]">Biaya pengiriman</span><span>{formatPrice(receipt.shipping_fee ?? 0)}</span></div>
                        <div className="flex justify-between border-t border-[#eef0e8] pt-3 text-base font-bold"><span>Total dibayar</span><span>{formatPrice(receipt.total)}</span></div>
                    </section>
                    {receipt.notes && <p className="border-t border-dashed border-[#dfe4d7] py-4 text-sm"><span className="font-semibold">Catatan:</span> {receipt.notes}</p>}
                    <footer className="border-t border-dashed border-[#dfe4d7] pt-5 text-center text-xs text-[#899187]">Terima kasih telah berbelanja di Toko Amad.</footer>
                    <div className="mt-7 flex flex-wrap justify-center gap-3 print:hidden"><button onClick={() => window.print()} className="rounded-full bg-[#173d2a] px-5 py-3 text-sm font-semibold text-white">Cetak struk</button><a href="/pesanan" className="rounded-full border border-[#dfe4d7] px-5 py-3 text-sm font-semibold">Kembali ke pesanan</a></div>
                </article>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-[#f7f8f2] px-5 py-8 text-[#1b3024] sm:py-12">
            <div className="mx-auto max-w-4xl">
                <header className="mb-7 flex items-center justify-between gap-4"><div><a href="/" className="text-sm font-semibold text-[#53704d]">← Toko Amad</a><h1 className="mt-2 text-3xl font-semibold">Pesanan saya</h1></div><a href="/" className="rounded-full bg-[#173d2a] px-4 py-2.5 text-sm font-semibold text-white">Belanja lagi</a></header>
                {deliveryMessage && <p role="status" className="mb-4 rounded-xl border border-[#e5e9da] bg-white px-4 py-3 text-sm text-[#315b3c]">{deliveryMessage}</p>}
                {orders.length === 0 ? <p className="rounded-2xl border border-[#e5e9da] bg-white p-8 text-center text-sm text-[#788478]">Belum ada pesanan.</p> : <div className="space-y-4">{orders.map((order) => <article key={order.id} className="rounded-2xl border border-[#e5e9da] bg-white p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{order.order_number}</h2><p className="mt-1 text-xs text-[#899187]">{new Date(order.created_at).toLocaleString('id-ID')}</p></div><span className="rounded-full bg-[#f0f3e9] px-3 py-1.5 text-xs font-semibold">{orderStatusLabels[order.status] ?? order.status}</span></div><div className="mt-4 rounded-xl bg-[#f7f8f2] p-3"><p className="mb-2 text-xs font-semibold text-[#53704d]">Pelacakan pesanan</p><div className="flex flex-wrap gap-2">{['pending','confirmed','processing','shipped','completed'].map((step, index) => { const steps = ['pending','confirmed','processing','shipped','completed']; const activeIndex = steps.indexOf(order.status); const done = activeIndex >= index; return <span key={step} className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${done ? 'bg-[#dce9c4] text-[#315b3c]' : 'bg-white text-[#899187]'}`}>{done ? '✓ ' : ''}{orderStatusLabels[step]}</span>; })}</div>{order.status === 'cancelled' && <p className="mt-2 text-xs font-semibold text-[#9a4e35]">Pesanan dibatalkan</p>}<p className="mt-3 text-xs text-[#899187]">Alamat pengiriman</p><p className="mt-1 text-sm leading-5">{order.shipping_address}</p><a href={getDeliveryMapUrl(order.shipping_address)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex text-xs font-semibold text-[#315b3c]">Buka rute di Google Maps ↗</a></div><div className="mt-4 flex flex-wrap justify-between gap-3 border-t border-[#eef0e8] pt-4 text-sm"><span className="text-[#788478]">Pembayaran: {order.payment_status === 'paid' ? 'Lunas' : order.payment_status === 'proof_submitted' ? 'Bukti terkirim · menunggu pemeriksaan' : order.payment_status === 'proof_rejected' ? 'Bukti perlu diperbaiki' : 'Menunggu pembayaran'} · {paymentMethodLabels[order.payment_method] ?? order.payment_method ?? '—'}</span><strong>{order.total === null ? `Subtotal ${formatPrice(order.subtotal)}` : formatPrice(order.total)}</strong></div><div className="mt-3 flex flex-wrap items-center gap-3">{order.payment_status === 'paid' && <a href={`/pesanan/${order.id}`} className="inline-flex rounded-full bg-[#173d2a] px-4 py-2.5 text-sm font-semibold text-white">Lihat struk</a>}{['pending', 'confirmed', 'processing'].includes(order.status) && <button type="button" onClick={() => void cancelOrder(order)} disabled={cancelBusyOrderId === order.id} className="rounded-full border border-[#ead7ce] px-4 py-2.5 text-sm font-semibold text-[#8b5945] disabled:opacity-60">{cancelBusyOrderId === order.id ? 'Membatalkan…' : 'Batalkan pesanan'}</button>}{order.status === 'shipped' && <button type="button" onClick={() => void confirmDelivery(order)} disabled={deliveryBusyOrderId === order.id} className="rounded-full bg-[#dce9c4] px-4 py-2.5 text-sm font-semibold text-[#173d2a] disabled:opacity-60">{deliveryBusyOrderId === order.id ? 'Memperbarui…' : 'Pesanan sudah sampai tujuan'}</button>}</div>{order.status === 'completed' && <p className="mt-3 text-xs text-[#53704d]">Pesanan ini sudah ditandai selesai. Terima kasih!</p>}{order.status === 'cancelled' && order.payment_status === 'paid' && <p role="status" className="mt-3 rounded-xl bg-[#fff4ed] p-3 text-sm text-[#85452e]">Pesanan dibatalkan. Pengembalian dana akan diproses ke nomor WhatsApp pengirim {order.customer_phone}.</p>}{order.payment_status !== 'paid' && order.payment_method !== 'cash_on_delivery' && paymentAccounts[order.payment_method] && order.total !== null && <section className="mt-4 rounded-xl bg-[#f7f8f2] p-4"><p className="text-sm font-semibold">Transfer {paymentAccounts[order.payment_method].name}</p><p className="mt-1 font-bold text-[#173d2a]">{paymentAccounts[order.payment_method].number}</p><p className="mt-1 text-sm">Total pembayaran: <strong>{formatPrice(order.total)}</strong></p><p className="mt-1 text-xs text-[#788478]">Atas nama: <strong>{paymentAccounts[order.payment_method].accountHolder}</strong></p>{order.payment_status === 'proof_rejected' && <div className="mt-3 rounded-lg border border-[#f0d7a7] bg-[#fff9eb] p-3 text-xs text-[#765c32]"><strong>Bukti perlu diunggah ulang.</strong><p className="mt-1">{order.payment_proof_rejection_note || 'Silakan periksa bukti dan kirim kembali.'}</p></div>}{order.has_payment_proof && order.payment_status !== 'proof_rejected' && <p className="mt-2 text-xs font-medium text-[#53704d]">Bukti sudah dikirim untuk diperiksa admin.</p>}<form onSubmit={(event) => void submitPaymentProof(event, order)} className="mt-3 flex flex-col items-start gap-2 sm:flex-row sm:items-end"><label className="min-w-0 flex-1 text-xs font-medium">{order.has_payment_proof ? 'Ganti/unggah ulang bukti' : 'Unggah bukti pembayaran'}<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => setProofFiles((current) => ({ ...current, [order.id]: event.target.files?.[0] ?? null }))} className="mt-1 block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:font-semibold" /></label><button disabled={proofBusyOrderId === order.id || !proofFiles[order.id]} className="rounded-full bg-[#173d2a] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{proofBusyOrderId === order.id ? 'Mengunggah…' : 'Kirim bukti'}</button></form>{proofMessages[order.id] && <p role="status" className="mt-2 text-xs text-[#53704d]">{proofMessages[order.id]}</p>}<p className="mt-2 text-xs text-[#899187]">Format JPG, PNG, atau WebP · Maksimal 5 MB. Struk tersedia setelah admin mengonfirmasi pembayaran.</p></section>}{order.payment_status !== 'paid' && <p className="mt-3 text-xs text-[#899187]">{order.payment_method === 'cash_on_delivery' ? 'Pembayaran COD dikonfirmasi admin setelah diterima.' : 'Struk tersedia setelah pembayaran dikonfirmasi oleh Toko Amad.'}</p>}</article>)}</div>}
            </div>
        </main>
    );
}

export default OrdersApp;
