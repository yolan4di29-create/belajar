import React, { useEffect, useState } from 'react';
import { formatPrice, requestFormData, requestJson } from './api';
import { paymentMethodLabels } from './payment';
import NotificationBell from './notifications';

const emptyProduct = {
    category_id: '',
    name: '',
    sku: '',
    description: '',
    brand: '',
    expires_at: '',
    usage_instructions: '',
    price: '',
    stock: '0',
    unit: '1 kg',
    image_url: '',
    is_active: true,
};

const allowedOrderTransitions = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['processing', 'cancelled'],
    processing: ['shipped', 'cancelled'],
    shipped: ['completed'],
    completed: [],
    cancelled: [],
};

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

function escapeReceiptText(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[character]);
}

function printOrderReceipt(order) {
    const receiptWindow = window.open('', '_blank', 'width=900,height=700');

    if (!receiptWindow) {
        window.alert('Izinkan pop-up untuk mencetak kwitansi.');
        return;
    }

    const itemRows = (order.items ?? []).map((item) => `
        <tr><td>${escapeReceiptText(item.product_name)} × ${escapeReceiptText(item.quantity)}</td><td>${escapeReceiptText(formatPrice(item.line_total))}</td></tr>
    `).join('');
    const paymentMethod = paymentMethodLabels[order.payment_method] ?? order.payment_method ?? '—';
    const paymentStatus = order.payment_status === 'paid'
        ? 'Lunas'
        : order.payment_method === 'cash_on_delivery'
            ? 'COD · dibayar saat barang diterima'
            : order.payment_status === 'proof_submitted'
                ? 'Bukti pembayaran menunggu pemeriksaan'
                : order.payment_status === 'proof_rejected'
                    ? 'Bukti pembayaran perlu diperbaiki'
                    : 'Menunggu pembayaran';
    const shippingFee = order.shipping_fee === null ? 'Belum ditetapkan' : formatPrice(order.shipping_fee);
    const total = order.total === null ? 'Belum ditetapkan' : formatPrice(order.total);

    receiptWindow.document.open();
    receiptWindow.document.write(`<!doctype html>
        <html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Kwitansi ${escapeReceiptText(order.order_number)}</title>
        <style>
            * { box-sizing: border-box; } body { margin: 0; padding: 36px; color: #1b3024; font: 14px/1.5 Arial, sans-serif; }
            main { max-width: 760px; margin: 0 auto; } header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #173d2a; padding-bottom: 20px; }
            h1 { margin: 0 0 4px; font-size: 26px; } h2 { margin: 24px 0 8px; font-size: 16px; } p { margin: 3px 0; }
            .muted { color: #637065; } .badge { align-self: flex-start; border: 1px solid #dfe4d7; border-radius: 999px; padding: 6px 12px; font-weight: 700; }
            .details { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 24px; margin-top: 22px; } table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { padding: 10px 4px; border-bottom: 1px solid #e5e9da; text-align: left; } th:last-child, td:last-child { text-align: right; }
            .totals { width: min(100%, 360px); margin: 18px 0 0 auto; } .total-line { display: flex; justify-content: space-between; gap: 16px; padding: 5px 0; }
            .grand-total { border-top: 2px solid #173d2a; margin-top: 6px; padding-top: 10px; font-size: 17px; font-weight: 700; }
            footer { margin-top: 36px; border-top: 1px solid #e5e9da; padding-top: 14px; text-align: center; color: #637065; }
            .print-button { display: block; margin: 24px auto 0; padding: 10px 18px; border: 0; border-radius: 999px; background: #173d2a; color: white; font-weight: 700; cursor: pointer; }
            @media print { body { padding: 0; } .print-button { display: none; } } @media (max-width: 520px) { body { padding: 18px; } .details { grid-template-columns: 1fr; } }
        </style></head><body><main>
            <header><div><p class="muted">TOKO AMAD</p><h1>Kwitansi transaksi</h1><p class="muted">${escapeReceiptText(order.order_number)}</p></div><span class="badge">${escapeReceiptText(orderStatusLabels[order.status] ?? order.status)}</span></header>
            <section class="details"><div><p class="muted">Pelanggan</p><strong>${escapeReceiptText(order.customer_name)}</strong><p>${escapeReceiptText(order.customer_phone)}</p><p>${escapeReceiptText(order.customer_email)}</p></div>
            <div><p class="muted">Tanggal transaksi</p><strong>${escapeReceiptText(order.created_at ? new Date(order.created_at).toLocaleString('id-ID') : '—')}</strong><p class="muted">Metode: ${escapeReceiptText(paymentMethod)}</p><p class="muted">Pembayaran: ${escapeReceiptText(paymentStatus)}</p></div>
            <div><p class="muted">Alamat pengiriman</p><p>${escapeReceiptText(order.shipping_address)}</p></div></section>
            <h2>Rincian barang</h2><table><thead><tr><th>Produk dan jumlah</th><th>Jumlah harga</th></tr></thead><tbody>${itemRows || '<tr><td colspan="2">Tidak ada rincian barang</td></tr>'}</tbody></table>
            <section class="totals"><div class="total-line"><span>Subtotal produk</span><strong>${escapeReceiptText(formatPrice(order.subtotal))}</strong></div>
            <div class="total-line"><span>Biaya pengiriman</span><strong>${escapeReceiptText(shippingFee)}</strong></div><div class="total-line grand-total"><span>Total pesanan</span><strong>${escapeReceiptText(total)}</strong></div></section>
            ${order.notes ? `<p style="margin-top:20px"><strong>Catatan:</strong> ${escapeReceiptText(order.notes)}</p>` : ''}
            <footer>Kwitansi transaksi Toko Amad</footer><button class="print-button" onclick="window.print()">Cetak kwitansi</button>
        </main></body></html>`);
    receiptWindow.document.close();
    receiptWindow.focus();
    receiptWindow.print();
}

export class AdminErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error) {
        console.error('Admin panel render error:', error);
    }

    render() {
        if (this.state.error) {
            return <main className="grid min-h-screen place-items-center bg-[#f7f8f2] px-5 text-[#1b3024]"><section role="alert" className="w-full max-w-xl rounded-3xl border border-[#ead8ce] bg-white p-7 shadow-sm"><h1 className="text-xl font-bold">Panel admin gagal dimuat</h1><p className="mt-2 text-sm text-[#788478]">Terjadi kendala saat membuka data panel. Pesan teknis:</p><pre className="mt-4 overflow-x-auto whitespace-pre-wrap rounded-xl bg-[#f7f8f2] p-4 text-xs text-[#85452e]">{this.state.error.message}</pre><button onClick={() => window.location.reload()} className="mt-5 rounded-full bg-[#173d2a] px-5 py-3 text-sm font-semibold text-white">Coba muat ulang</button></section></main>;
        }

        return this.props.children;
    }
}

function AdminDashboard({ admin, dashboard, onNavigate }) {
    const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const metrics = dashboard ? [
        { label: 'Pesanan hari ini', value: dashboard.orders_today, note: `${dashboard.new_orders} pesanan baru menunggu konfirmasi`, icon: '🧾' },
        { label: 'Sedang diproses', value: dashboard.processing_orders, note: 'Pesanan dengan status diproses', icon: '📦' },
        { label: 'Produk aktif', value: dashboard.active_products, note: 'Produk yang tampil di katalog', icon: '🌱' },
        { label: 'Penjualan hari ini', value: formatPrice(dashboard.sales_today), note: 'Dari pembayaran yang dikonfirmasi', icon: '💰' },
    ] : [];

    return <div className="space-y-7">
        <section className="overflow-hidden rounded-3xl bg-[#173d2a] p-6 text-white sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#dce9c4]">Ringkasan toko · {today}</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Selamat datang, {admin.name}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/75">Pantau pesanan, produk, dan aktivitas yang perlu ditangani hari ini.</p>
        </section>

        <section aria-label="Ringkasan kinerja toko" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map((metric) => <article key={metric.label} className="rounded-2xl border border-[#e5e9da] bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-[#637065]">{metric.label}</p><span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-[#eef3e6] text-lg">{metric.icon}</span></div><p className="mt-4 text-3xl font-bold tracking-tight text-[#173d2a]">{dashboard ? metric.value : '—'}</p><p className="mt-2 text-xs text-[#899187]">{dashboard ? metric.note : 'Memuat ringkasan…'}</p></article>)}
        </section>

        <section className="rounded-3xl border border-[#e5e9da] bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#9a6736]">Perlu perhatian</p><h2 className="mt-1 text-xl font-semibold">Tugas Mendesak</h2><p className="mt-1 text-sm text-[#788478]">Hal yang sebaiknya segera ditindaklanjuti.</p></div><button type="button" onClick={() => onNavigate('orders')} className="rounded-full border border-[#dfe4d7] px-4 py-2 text-xs font-semibold text-[#315b3c] hover:bg-[#f7f8f2]">Kelola pesanan →</button></div>
            {!dashboard ? <p className="mt-5 rounded-2xl bg-[#f7f8f2] p-5 text-sm text-[#788478]">Memuat tugas toko…</p> : dashboard.urgent_tasks.length === 0 ? <div className="mt-5 rounded-2xl bg-[#f4f7ee] p-6 text-center"><span aria-hidden="true" className="text-3xl">✓</span><p className="mt-2 font-semibold text-[#315b3c]">Semua tugas penting sudah ditangani.</p><p className="mt-1 text-sm text-[#788478]">Belum ada pesanan atau pembayaran yang menunggu tindakan.</p></div> : <div className="mt-5 grid gap-3 lg:grid-cols-3">{dashboard.urgent_tasks.map((task) => <article key={task.key} className="rounded-2xl border border-[#eee5d7] bg-[#fffdf8] p-4"><div className="flex items-start justify-between gap-3"><h3 className="text-sm font-semibold leading-5">{task.title}</h3><span className="grid h-8 min-w-8 place-items-center rounded-full bg-[#fff0d8] px-2 text-xs font-bold text-[#8c5a20]">{task.count}</span></div><div className="mt-3 space-y-2">{task.orders.map((order) => <p key={order.id} className="truncate border-t border-[#f0eadf] pt-2 text-xs text-[#637065]"><strong className="text-[#315b3c]">{order.order_number}</strong> · {order.customer_name}</p>)}</div><button type="button" onClick={() => onNavigate('orders')} className="mt-4 text-xs font-semibold text-[#315b3c] hover:underline">Tinjau tugas →</button></article>)}</div>}
        </section>

        <section className="flex flex-wrap gap-3"><button type="button" onClick={() => onNavigate('orders')} className="rounded-full bg-[#173d2a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#315b3c]">Buka daftar pesanan</button><button type="button" onClick={() => onNavigate('products')} className="rounded-full border border-[#dfe4d7] bg-white px-5 py-3 text-sm font-semibold text-[#315b3c] hover:bg-[#f7f8f2]">Kelola produk</button></section>
    </div>;
}

export default function AdminApp() {
    const [admin, setAdmin] = useState(null);
    const [checkingSession, setCheckingSession] = useState(true);
    const [loadingAdminData, setLoadingAdminData] = useState(false);
    const [login, setLogin] = useState({ email: '', password: '' });
    const [registration, setRegistration] = useState({ name: '', email: '', phone: '', password: '', password_confirmation: '' });
    const isRegistrationPage = window.location.pathname === '/register';
    const [activeTab, setActiveTab] = useState('dashboard');
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [orders, setOrders] = useState([]);
    const [dashboard, setDashboard] = useState(null);
    const [salesReport, setSalesReport] = useState(null);
    const today = new Date();
    const localDateValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const [reportDates, setReportDates] = useState({ date_from: localDateValue(new Date(today.getFullYear(), today.getMonth(), 1)), date_to: localDateValue(today) });
    const [rejectionNotes, setRejectionNotes] = useState({});
    const [shippingFeeDrafts, setShippingFeeDrafts] = useState({});
    const [productForm, setProductForm] = useState(emptyProduct);
    const [productImageFile, setProductImageFile] = useState(null);
    const [editingProductId, setEditingProductId] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const shouldResumeCheckout = new URLSearchParams(window.location.search).get('redirect') === 'checkout';

    async function loadAdminData() {
        const [productPayload, categoryPayload, orderPayload, dashboardPayload] = await Promise.all([
            requestJson('/api/v1/admin/products'),
            requestJson('/api/v1/categories'),
            requestJson('/api/v1/admin/orders'),
            requestJson('/api/v1/admin/dashboard'),
        ]);

        setProducts(productPayload.data);
        setCategories(categoryPayload.data);
        setOrders(orderPayload.data);
        setDashboard(dashboardPayload.data);
    }

    useEffect(() => {
        requestJson('/api/v1/auth/session')
            .then(async (payload) => {
                if (payload.authenticated && payload.user?.is_admin) {
                    if (window.location.pathname !== '/admin') {
                        window.location.replace('/admin');
                        return;
                    }

                    setAdmin(payload.user);
                    setLoadingAdminData(true);
                    await loadAdminData();
                } else if (payload.authenticated) {
                    window.location.replace(shouldResumeCheckout ? '/?checkout=1' : '/');
                }
            })
            .catch((error) => setMessage(error.message))
            .finally(() => {
                setCheckingSession(false);
                setLoadingAdminData(false);
            });
    }, []);

    useEffect(() => {
        if (!admin) {
            return undefined;
        }

        let isActive = true;
        const refreshAdminSummary = () => {
            Promise.all([
                requestJson('/api/v1/admin/orders'),
                requestJson('/api/v1/admin/dashboard'),
            ])
                .then(([ordersPayload, dashboardPayload]) => {
                    if (isActive) {
                        setOrders(ordersPayload.data);
                        setDashboard(dashboardPayload.data);
                    }
                })
                .catch(() => {});
        };
        const refreshTimer = window.setInterval(refreshAdminSummary, 15000);

        return () => {
            isActive = false;
            window.clearInterval(refreshTimer);
        };
    }, [admin]);
    async function handleLogin(event) {
        event.preventDefault();
        setBusy(true);
        setMessage('');

        try {
            const payload = await requestJson('/api/v1/auth/login', {
                method: 'POST',
                body: JSON.stringify(login),
            });

            if (!payload.user.is_admin) {
                window.location.assign(shouldResumeCheckout ? '/?checkout=1' : '/');
                return;
            }

            if (window.location.pathname !== '/admin') {
                window.location.assign('/admin');
                return;
            }

            setLoadingAdminData(true);
            setAdmin(payload.user);
            setLogin({ email: '', password: '' });
            await loadAdminData();
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
            setLoadingAdminData(false);
        }
    }

    async function handleRegistration(event) {
        event.preventDefault();
        setBusy(true);
        setMessage('');

        try {
            await requestJson('/api/v1/auth/register', {
                method: 'POST',
                body: JSON.stringify(registration),
            });
            window.location.assign(shouldResumeCheckout ? '/?checkout=1' : '/');
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function handleLogout() {
        setBusy(true);

        try {
            await requestJson('/api/v1/auth/logout', { method: 'POST' });
            setAdmin(null);
            setProducts([]);
            setOrders([]);
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
        }
    }

    function startEditing(product) {
        setEditingProductId(product.id);
        setProductImageFile(null);
        setProductForm({
            category_id: String(product.category_id),
            name: product.name,
            sku: product.sku ?? '',
            description: product.description ?? '',
            brand: product.brand ?? '',
            expires_at: product.expires_at ?? '',
            usage_instructions: product.usage_instructions ?? '',
            price: String(product.price),
            stock: String(product.stock),
            unit: product.unit,
            image_url: product.image_url ?? '',
            is_active: product.is_active,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function saveProduct(event) {
        event.preventDefault();
        setBusy(true);
        setMessage('');

        const body = {
            ...productForm,
            category_id: Number(productForm.category_id),
            sku: productForm.sku || null,
            description: productForm.description || null,
            brand: productForm.brand || null,
            expires_at: productForm.expires_at || null,
            usage_instructions: productForm.usage_instructions || null,
            price: Number(productForm.price),
            stock: Number(productForm.stock),
            image_url: productForm.image_url || null,
        };
        const url = editingProductId
            ? `/api/v1/admin/products/${editingProductId}`
            : '/api/v1/admin/products';

        try {
            const formData = new FormData();
            Object.entries(body).forEach(([key, value]) => {
                formData.append(key, value === null ? '' : key === 'is_active' ? (value ? '1' : '0') : String(value));
            });
            if (productImageFile) formData.append('image', productImageFile);
            if (editingProductId) formData.append('_method', 'PATCH');

            await requestFormData(url, { method: 'POST', body: formData });
            setProductForm(emptyProduct);
            setProductImageFile(null);
            setEditingProductId(null);
            setMessage('Produk berhasil disimpan.');
            await loadAdminData();
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function disableProduct(product) {
        if (!window.confirm(`Nonaktifkan ${product.name}?`)) {
            return;
        }

        setBusy(true);
        setMessage('');

        try {
            await requestJson(`/api/v1/admin/products/${product.id}`, { method: 'DELETE' });
            setMessage('Produk dinonaktifkan.');
            await loadAdminData();
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function updateOrderStatus(orderId, status) {
        setBusy(true);
        setMessage('');

        try {
            await requestJson(`/api/v1/admin/orders/${orderId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
            });
            setMessage('Status pesanan diperbarui.');
            await loadAdminData();
        } catch (error) {
            setMessage(error.message);
            await loadAdminData();
        } finally {
            setBusy(false);
        }
    }

    async function confirmPayment(orderId) {
        setBusy(true);
        setMessage('');

        try {
            await requestJson(`/api/v1/admin/orders/${orderId}/payment`, { method: 'PATCH' });
            setMessage('Pembayaran dikonfirmasi. Struk tersedia untuk pelanggan.');
            await loadAdminData();
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function requestNewProof(orderId) {
        const rejection_note = rejectionNotes[orderId]?.trim();
        if (!rejection_note) { setMessage('Isi alasan permintaan bukti ulang terlebih dahulu.'); return; }
        setBusy(true); setMessage('');
        try {
            await requestJson(`/api/v1/admin/orders/${orderId}/payment-proof/review`, { method: 'PATCH', body: JSON.stringify({ rejection_note }) });
            setMessage('Permintaan unggah ulang bukti dikirim ke pelanggan.');
            setRejectionNotes((current) => ({ ...current, [orderId]: '' }));
            await loadAdminData();
        } catch (error) { setMessage(error.message); } finally { setBusy(false); }
    }

    async function loadSalesReport(event) {
        event?.preventDefault(); setBusy(true); setMessage('');
        try { const query = new URLSearchParams(reportDates); const payload = await requestJson(`/api/v1/admin/sales-report?${query}`); setSalesReport(payload.data); }
        catch (error) { setMessage(error.message); } finally { setBusy(false); }
    }

    async function saveShippingFee(event, orderId) {
        event.preventDefault();
        setBusy(true);
        setMessage('');

        const order = orders.find((currentOrder) => currentOrder.id === orderId);
        const shippingFee = Number(shippingFeeDrafts[orderId] ?? order?.shipping_fee ?? 0);

        try {
            await requestJson(`/api/v1/admin/orders/${orderId}/shipping`, {
                method: 'PATCH',
                body: JSON.stringify({ shipping_fee: shippingFee }),
            });
            setMessage('Biaya kirim dan total pesanan diperbarui.');
            await loadAdminData();
        } catch (error) {
            setMessage(error.message);
        } finally {
            setBusy(false);
        }
    }
    if (checkingSession || (admin && loadingAdminData)) {
        return <main className="grid min-h-screen place-items-center bg-[#f7f8f2] px-5 text-[#1b3024]"><section role="status" aria-live="polite" className="flex w-full max-w-sm flex-col items-center rounded-3xl border border-[#e5e9da] bg-white px-8 py-10 text-center shadow-sm"><img src="/images/toko-amad-logo.png" alt="" className="h-14 w-14 object-contain" /><span className="mt-6 h-10 w-10 animate-spin rounded-full border-4 border-[#dce9c4] border-t-[#173d2a]" aria-hidden="true" /><p className="mt-5 text-base font-semibold">{checkingSession ? 'Memeriksa akses admin…' : 'Memuat panel toko…'}</p><p className="mt-2 text-sm text-[#788478]">Mohon tunggu sebentar.</p></section></main>;
    }

    if (!admin) {
        return (
            <main className="grid min-h-screen place-items-center bg-[#f7f8f2] px-5 py-10 text-[#1b3024]">
                <section className="w-full max-w-md rounded-3xl border border-[#e5e9da] bg-white p-7 shadow-sm sm:p-9">
                    <a href={isRegistrationPage ? '/login' : '/'} className="text-sm font-semibold text-[#53704d]">{isRegistrationPage ? '← Kembali ke halaman masuk' : '← Kembali ke Toko Amad'}</a>
                    <img src="/images/toko-amad-logo.png" alt="" className="mt-7 h-12 w-12 object-contain" />
                    <p className="mt-6 text-xs font-bold uppercase tracking-[.18em] text-[#71825e]">{isRegistrationPage ? 'Akun pelanggan' : 'Masuk ke Toko Amad'}</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight">{isRegistrationPage ? 'Buat akun pelanggan' : 'Masuk'}</h1>
                    {isRegistrationPage && <p className="mt-3 text-sm leading-6 text-[#788478]">Daftar untuk menyimpan akun dan mulai berbelanja.</p>}
                    {message && <p role="alert" className="mt-5 rounded-xl bg-[#fff4ed] p-3 text-sm text-[#85452e]">{message}</p>}
                    {isRegistrationPage ? <form onSubmit={handleRegistration} className="mt-6 space-y-4">
                        <label className="block text-sm font-medium">Nama lengkap<input required autoComplete="name" maxLength="255" value={registration.name} onChange={(event) => setRegistration({ ...registration, name: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                        <label className="block text-sm font-medium">Email<input required type="email" autoComplete="email" value={registration.email} onChange={(event) => setRegistration({ ...registration, email: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                        <label className="block text-sm font-medium">Nomor telepon / WhatsApp<input required type="tel" inputMode="tel" autoComplete="tel" maxLength="30" placeholder="Contoh: 081234567890" value={registration.phone} onChange={(event) => setRegistration({ ...registration, phone: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /><small className="mt-1 block font-normal text-[#899187]">Nomor ini disimpan di akun dan digunakan otomatis saat checkout.</small></label>
                        <label className="block text-sm font-medium">Kata sandi<input required type="password" minLength="8" autoComplete="new-password" value={registration.password} onChange={(event) => setRegistration({ ...registration, password: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                        <label className="block text-sm font-medium">Ulangi kata sandi<input required type="password" minLength="8" autoComplete="new-password" value={registration.password_confirmation} onChange={(event) => setRegistration({ ...registration, password_confirmation: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                        <button disabled={busy} className="w-full rounded-full bg-[#173d2a] px-5 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Membuat akun…' : 'Daftar sebagai pelanggan'}</button>
                    </form> : <><form onSubmit={handleLogin} className="mt-6 space-y-4">
                        <label className="block text-sm font-medium">Email<input required type="email" autoComplete="username" value={login.email} onChange={(event) => setLogin({ ...login, email: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                        <label className="block text-sm font-medium">Kata sandi<input required type="password" autoComplete="current-password" value={login.password} onChange={(event) => setLogin({ ...login, password: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /></label>
                        <button disabled={busy} className="w-full rounded-full bg-[#173d2a] px-5 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? <span className="inline-flex items-center justify-center gap-2"><span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Memeriksa…</span> : 'Masuk'}</button>
                    </form><p className="mt-5 text-center text-sm text-[#788478]">Belum punya akun? <a href={shouldResumeCheckout ? '/register?redirect=checkout' : '/register'} className="font-semibold text-[#315b3c]">Daftar sebagai pelanggan</a></p></>}
                </section>
            </main>
        );
    }

    return (
        <div className="min-h-screen bg-[#f7f8f2] text-[#1b3024]">
            <header className="border-b border-[#e5e9da] bg-white">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 lg:px-8">
                    <div><a href="/" className="text-xs font-semibold text-[#71825e]">← Toko Amad</a><h1 className="mt-1 text-2xl font-semibold">Panel Toko Amad</h1></div>
                    <div className="flex items-center gap-3"><span className="hidden text-sm text-[#788478] sm:inline">{admin.name}</span><NotificationBell /><button onClick={handleLogout} disabled={busy} className="rounded-full border border-[#dfe4d7] px-4 py-2 text-sm font-semibold">Keluar</button></div>
                </div>
                <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-5 pb-4 lg:px-8">{[['dashboard', 'Dashboard'], ['orders', 'Pesanan'], ['products', 'Produk'], ['reports', 'Laporan']].map(([tab, label]) => <button key={tab} onClick={() => { setActiveTab(tab); setMessage(''); }} className={`shrink-0 rounded-full px-5 py-2.5 text-sm font-semibold ${activeTab === tab ? 'bg-[#173d2a] text-white' : 'bg-[#f0f3e9] text-[#53704d]'}`}>{label}</button>)}</nav>
            </header>
            <main className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
                {message && <p role="status" className="mb-5 rounded-xl bg-[#eaf1df] px-4 py-3 text-sm text-[#315b3c]">{message}</p>}
                {activeTab === 'dashboard' ? <AdminDashboard admin={admin} dashboard={dashboard} onNavigate={(tab) => { setActiveTab(tab); setMessage(''); }} /> : activeTab === 'reports' ? <section className="rounded-3xl border border-[#e5e9da] bg-white p-5 sm:p-7"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Rekap pembayaran terkonfirmasi</p><h2 className="mt-1 text-xl font-semibold">Laporan penjualan</h2><form onSubmit={loadSalesReport} className="mt-5 flex flex-wrap items-end gap-3"><label className="text-sm">Dari<input type="date" value={reportDates.date_from} onChange={(event) => setReportDates({ ...reportDates, date_from: event.target.value })} className="mt-1 block rounded-xl border border-[#dfe4d7] px-3 py-2" /></label><label className="text-sm">Sampai<input type="date" value={reportDates.date_to} onChange={(event) => setReportDates({ ...reportDates, date_to: event.target.value })} className="mt-1 block rounded-xl border border-[#dfe4d7] px-3 py-2" /></label><button disabled={busy} className="rounded-full bg-[#173d2a] px-5 py-2.5 text-sm font-semibold text-white">{busy ? 'Memuat…' : 'Tampilkan laporan'}</button></form>{salesReport && <><div className="mt-6 grid gap-3 sm:grid-cols-3">{[['Total penjualan', formatPrice(salesReport.revenue)], ['Pesanan lunas', salesReport.order_count], ['Rata-rata pesanan', formatPrice(salesReport.average_order)]].map(([label, value]) => <div key={label} className="rounded-2xl bg-[#f7f8f2] p-4"><p className="text-xs text-[#788478]">{label}</p><p className="mt-2 text-lg font-bold">{value}</p></div>)}</div><h3 className="mt-6 font-semibold">Rincian harian</h3>{salesReport.daily.length ? <div className="mt-3 divide-y divide-[#eef0e8]">{salesReport.daily.map((day) => <div key={day.date} className="flex justify-between py-3 text-sm"><span>{new Date(`${day.date}T00:00:00`).toLocaleDateString('id-ID')}</span><span>{day.order_count} pesanan · <strong>{formatPrice(day.revenue)}</strong></span></div>)}</div> : <p className="mt-3 text-sm text-[#788478]">Belum ada pembayaran lunas pada rentang tanggal ini.</p>}</>}</section> : activeTab === 'products' ? <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                    <section className="h-fit rounded-3xl border border-[#e5e9da] bg-white p-5 sm:p-7"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Katalog</p><h2 className="mt-1 text-xl font-semibold">{editingProductId ? 'Edit produk' : 'Tambah produk'}</h2></div>{editingProductId && <button onClick={() => { setEditingProductId(null); setProductForm(emptyProduct); setProductImageFile(null); }} className="text-sm font-semibold text-[#53704d]">Batal</button>}</div>
                        <form onSubmit={saveProduct} className="mt-5 space-y-4"><label className="block text-sm font-medium">Nama produk<input required maxLength="180" value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3 outline-none focus:border-[#66845b]" /></label><label className="block text-sm font-medium">Kategori<select required value={productForm.category_id} onChange={(event) => setProductForm({ ...productForm, category_id: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] bg-white px-4 py-3"><option value="">Pilih kategori</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><div className="grid grid-cols-2 gap-3"><label className="block text-sm font-medium">Harga (Rp)<input required type="number" min="0" step="1" value={productForm.price} onChange={(event) => setProductForm({ ...productForm, price: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label><label className="block text-sm font-medium">Stok<input required type="number" min="0" step="1" value={productForm.stock} onChange={(event) => setProductForm({ ...productForm, stock: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label></div><div className="grid grid-cols-2 gap-3"><label className="block text-sm font-medium">Satuan<input required maxLength="40" value={productForm.unit} onChange={(event) => setProductForm({ ...productForm, unit: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label><label className="block text-sm font-medium">SKU <span className="font-normal text-[#899187]">(opsional)</span><input maxLength="255" value={productForm.sku} onChange={(event) => setProductForm({ ...productForm, sku: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label></div><label className="block text-sm font-medium">URL gambar <span className="font-normal text-[#899187]">(opsional)</span><input type="text" value={productForm.image_url} onChange={(event) => setProductForm({ ...productForm, image_url: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label><label className="block text-sm font-medium">Tambah gambar produk <span className="font-normal text-[#899187]">(opsional, JPG/PNG/WEBP maks. 5 MB)</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setProductImageFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full rounded-xl border border-[#dfe4d7] bg-white px-4 py-3 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#eaf1df] file:px-4 file:py-2 file:font-semibold file:text-[#315b3c]" />{productImageFile && <span className="mt-1 block text-xs text-[#71825e]">Dipilih: {productImageFile.name}</span>}</label><label className="block text-sm font-medium">Merek (opsional)<input maxLength="180" value={productForm.brand} onChange={(event) => setProductForm({ ...productForm, brand: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label><label className="block text-sm font-medium">Tanggal kedaluwarsa (opsional)<input type="date" value={productForm.expires_at} onChange={(event) => setProductForm({ ...productForm, expires_at: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label><label className="block text-sm font-medium">Petunjuk penggunaan<textarea rows="3" maxLength="10000" value={productForm.usage_instructions} onChange={(event) => setProductForm({ ...productForm, usage_instructions: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label><label className="block text-sm font-medium">Deskripsi<textarea maxLength="10000" rows="3" value={productForm.description} onChange={(event) => setProductForm({ ...productForm, description: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] px-4 py-3" /></label><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={productForm.is_active} onChange={(event) => setProductForm({ ...productForm, is_active: event.target.checked })} className="h-4 w-4 accent-[#315b3c]" />Tampilkan di katalog</label><button disabled={busy || categories.length === 0} className="w-full rounded-full bg-[#173d2a] px-5 py-3.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan…' : editingProductId ? 'Simpan perubahan' : 'Tambah produk'}</button></form>
                    </section>
                    <section>{products.some((product) => product.is_active && product.stock <= 5) && <div className="mb-4 rounded-2xl border border-[#f0d7a7] bg-[#fff9eb] p-4"><h3 className="font-semibold text-[#815b22]">Peringatan stok menipis</h3><div className="mt-2 space-y-1 text-sm text-[#765c32]">{products.filter((product) => product.is_active && product.stock <= 5).map((product) => <p key={product.id}>{product.name}: <strong>{product.stock} {product.unit}</strong></p>)}</div><p className="mt-2 text-xs text-[#8a744f]">Batas peringatan otomatis: stok 5 atau kurang.</p></div>}<div className="mb-4"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Daftar barang</p><h2 className="mt-1 text-xl font-semibold">Produk ({products.length})</h2></div><div className="space-y-3">{products.map((product) => <article key={product.id} className="flex flex-col gap-4 rounded-2xl border border-[#e5e9da] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{product.name}</h3><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${product.is_active ? 'bg-[#eaf1df] text-[#315b3c]' : 'bg-[#f3eee9] text-[#80604b]'}`}>{product.is_active ? 'Aktif' : 'Nonaktif'}</span></div><p className="mt-1 text-sm text-[#788478]">{product.category?.name} · {product.stock} {product.unit}{product.brand ? ` · ${product.brand}` : ''}</p>{product.expires_at && <p className="mt-1 text-xs text-[#899187]">Kedaluwarsa: {new Date(`${product.expires_at}T00:00:00`).toLocaleDateString('id-ID')}</p>}{product.usage_instructions && <p className="mt-1 line-clamp-2 text-xs text-[#788478]">Petunjuk: {product.usage_instructions}</p>}<p className="mt-1 text-sm font-semibold text-[#245239]">{formatPrice(product.price)}</p></div><div className="flex gap-2"><button onClick={() => startEditing(product)} className="rounded-full border border-[#dfe4d7] px-4 py-2 text-sm font-semibold">Edit</button>{product.is_active && <button onClick={() => void disableProduct(product)} disabled={busy} className="rounded-full border border-[#ead8ce] px-4 py-2 text-sm font-semibold text-[#8b5945]">Nonaktifkan</button>}</div></article>)}</div></section>
                </div> : <section><div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Transaksi terbaru</p><h2 className="mt-1 text-xl font-semibold">Pesanan ({orders.length})</h2></div>{orders.length === 0 ? <div className="rounded-2xl border border-[#e5e9da] bg-white p-8 text-center text-sm text-[#788478]">Belum ada pesanan.</div> : <div className="grid gap-4 lg:grid-cols-2">{orders.map((order) => <article key={order.id} className="rounded-2xl border border-[#e5e9da] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{order.order_number}</h3><p className="mt-1 text-sm text-[#788478]">{order.customer_name} · {order.customer_phone}</p><p className="mt-1 text-xs text-[#899187]">{order.created_at ? new Date(order.created_at).toLocaleString('id-ID') : ''}</p></div><select value={order.status} disabled={busy || allowedOrderTransitions[order.status]?.length === 0} onChange={(event) => void updateOrderStatus(order.id, event.target.value)} className="rounded-full border border-[#dfe4d7] bg-white px-3 py-2 text-xs font-semibold"><option value={order.status}>{orderStatusLabels[order.status] ?? order.status}</option>{(allowedOrderTransitions[order.status] ?? []).map((status) => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}</select></div><p className="mt-3 text-sm leading-5 text-[#637065]">{order.shipping_address}</p><a href={getDeliveryMapUrl(order.shipping_address)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex text-xs font-semibold text-[#315b3c]">Buka rute di Google Maps ↗</a><div className="mt-4 space-y-2 border-t border-[#eef0e8] pt-3">{order.items?.map((item) => <div key={`${order.id}-${item.product_id}`} className="flex justify-between gap-3 text-sm"><span>{item.product_name} × {item.quantity}</span><span className="shrink-0 font-medium">{formatPrice(item.line_total)}</span></div>)}</div><div className="mt-4 flex justify-between border-t border-[#eef0e8] pt-3 text-sm"><span>Subtotal produk</span><strong>{formatPrice(order.subtotal)}</strong></div>{!['shipped', 'completed', 'cancelled'].includes(order.status) && <form onSubmit={(event) => void saveShippingFee(event, order.id)} className="mt-3 flex items-end gap-2"><label className="min-w-0 flex-1 text-xs font-medium">Biaya kirim (Rp)<input type="number" min="0" step="1" value={shippingFeeDrafts[order.id] ?? order.shipping_fee ?? ''} onChange={(event) => setShippingFeeDrafts({ ...shippingFeeDrafts, [order.id]: event.target.value })} required className="mt-1 w-full rounded-lg border border-[#dfe4d7] px-3 py-2 text-sm" /></label><button disabled={busy} className="rounded-lg bg-[#173d2a] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Simpan ongkir</button></form>}{order.total !== null && <div className="mt-3 flex justify-between text-sm"><span>Total pesanan</span><strong>{formatPrice(order.total)}</strong></div>}<p className="mt-2 text-xs text-[#899187]">Pembayaran tetap dikonfirmasi langsung kepada pelanggan.</p><button type="button" onClick={() => printOrderReceipt(order)} className="mt-3 rounded-full border border-[#dfe4d7] bg-white px-4 py-2.5 text-sm font-semibold text-[#315b3c] hover:bg-[#f7f8f2]">Cetak kwitansi</button></article>)}</div>}</section>}
                {activeTab === 'orders' && orders.some((order) => order.payment_status !== 'paid' && order.total !== null && order.status !== 'cancelled') && <section className="mt-8 rounded-3xl border border-[#e5e9da] bg-white p-5 sm:p-7">
                    <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">Pembayaran</p><h2 className="mt-1 text-xl font-semibold">Konfirmasi pembayaran masuk</h2><p className="mt-2 text-sm text-[#788478]">Periksa bukti transfer sebelum mengonfirmasi. Pembayaran COD dapat dikonfirmasi setelah diterima.</p></div>
                    <div className="mt-4 space-y-3">{orders.filter((order) => order.payment_status !== 'paid' && order.total !== null && order.status !== 'cancelled').map((order) => <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f7f8f2] p-4">
                        <div><p className="font-semibold">{order.order_number}</p><p className="mt-1 text-xs text-[#788478]">{order.customer_name} · {paymentMethodLabels[order.payment_method] ?? order.payment_method} · {formatPrice(order.total)}</p><p className="mt-1 text-xs text-[#899187]">{order.payment_status === 'proof_submitted' ? 'Bukti pembayaran menunggu pemeriksaan' : order.payment_status === 'proof_rejected' ? 'Bukti diminta untuk diunggah ulang' : order.payment_method === 'cash_on_delivery' ? 'COD · menunggu pembayaran diterima' : 'Menunggu pelanggan mengirim bukti'}</p></div>
                        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">{order.has_payment_proof && <a href={`/api/v1/admin/orders/${order.id}/payment-proof`} target="_blank" rel="noreferrer" className="rounded-full border border-[#dfe4d7] bg-white px-4 py-2.5 text-xs font-semibold text-[#315b3c]">Lihat bukti</a>}{order.has_payment_proof && order.payment_method !== 'cash_on_delivery' && <div className="w-full basis-full"><textarea aria-label={`Alasan minta bukti ulang ${order.order_number}`} value={rejectionNotes[order.id] ?? ''} onChange={(event) => setRejectionNotes({ ...rejectionNotes, [order.id]: event.target.value })} placeholder="Alasan bukti perlu diperbaiki (misalnya nominal atau nama penerima tidak terlihat)" rows="2" className="w-full rounded-xl border border-[#dfe4d7] bg-white px-3 py-2 text-xs" /><button onClick={() => void requestNewProof(order.id)} disabled={busy || !(rejectionNotes[order.id]?.trim())} className="mt-2 rounded-full border border-[#dfe4d7] bg-white px-4 py-2 text-xs font-semibold text-[#815b22] disabled:opacity-50">Minta bukti ulang</button></div>}<button onClick={() => void confirmPayment(order.id)} disabled={busy || (order.payment_method !== 'cash_on_delivery' && !order.has_payment_proof)} className="rounded-full bg-[#173d2a] px-4 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Konfirmasi pembayaran</button></div>
                    </div>)}</div>
                </section>}
            </main>
        </div>
    );
}
