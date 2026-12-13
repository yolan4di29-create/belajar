import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import AdminApp, { AdminErrorBoundary } from './admin';
import OrdersApp from './orders';
import ProfileApp from './profile';
import { formatPrice, requestJson } from './api';
import { paymentAccounts, paymentMethods } from './payment';
import NotificationBell from './notifications';
import NotificationsPage from './notification-page';

const productColors = ['bg-[#e9f0df]', 'bg-[#f2ead9]', 'bg-[#e1ede7]', 'bg-[#f5e8dc]'];
const promoSlides = [
    {
        eyebrow: 'PROMO UNTUK PETANI BATANG HARI',
        title: 'Belanja pertama, lebih hemat.',
        description: 'Nikmati diskon spesial dan gratis ongkir untuk pembelian pertamamu.',
        image: '/images/promo-first-order.jpg',
    },
    {
        eyebrow: 'KHUSUS PEMBELIAN PERTAMA',
        title: 'Ongkir gratis untuk pesanan pertamamu.',
        description: 'Belanja kebutuhan tani pilihan dengan pengiriman khusus wilayah Kabupaten Batang Hari.',
        image: '/images/promo-free-shipping.png',
    },
];
const categoryImageBySlug = {
    'alat-tani': '/images/category-tools.jpg',
    benih: '/images/category-seeds.jpeg',
    pestisida: '/images/category-pesticide.jpg',
    pupuk: '/images/category-fertilizer.jpg',
};

function App() {
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [catalogStatus, setCatalogStatus] = useState('loading');
    const [currentUser, setCurrentUser] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCategorySlug, setSelectedCategorySlug] = useState('all');
    const [activePromoIndex, setActivePromoIndex] = useState(0);

    useEffect(() => {
        const promoTimer = window.setInterval(() => {
            setActivePromoIndex((currentIndex) => (currentIndex + 1) % promoSlides.length);
        }, 5000);

        return () => window.clearInterval(promoTimer);
    }, []);

    useEffect(() => {
        async function loadCatalog() {
            try {
                const [categoryResponse, productResponse] = await Promise.all([
                    fetch('/api/v1/categories'),
                    fetch('/api/v1/products'),
                ]);

                if (!categoryResponse.ok || !productResponse.ok) {
                    throw new Error('Katalog belum dapat dimuat.');
                }

                const [categoryPayload, productPayload] = await Promise.all([
                    categoryResponse.json(),
                    productResponse.json(),
                ]);

                setCategories(categoryPayload.data);
                setProducts(productPayload.data);
                setCatalogStatus('ready');
            } catch {
                setCatalogStatus('error');
            }
        }

        loadCatalog();
    }, []);

    useEffect(() => {
        requestJson('/api/v1/auth/session')
            .then((payload) => {
                if (payload.user?.is_admin) {
                    window.location.replace('/admin');

                    return;
                }

                setCurrentUser(payload.user);

                if (new URLSearchParams(window.location.search).get('checkout') === '1') {
                    setIsCartOpen(true);
                    setCheckoutOpen(true);
                }
            })
            .catch(() => setCurrentUser(null));
    }, []);

    const [cart, setCart] = useState({ items: [], item_count: 0, subtotal: 0 });
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [cartBusy, setCartBusy] = useState(false);
    const [cartMessage, setCartMessage] = useState('');
    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const [checkoutBusy, setCheckoutBusy] = useState(false);
    const [checkoutMessage, setCheckoutMessage] = useState('');
    const [orderConfirmation, setOrderConfirmation] = useState(null);
    const [checkoutForm, setCheckoutForm] = useState({
        shipping_address: '',
        phone: '',
        payment_method: 'bri_transfer',
        notes: '',
    });

    const filteredProducts = products.filter((product) => {
        const normalizedSearchTerm = searchTerm.trim().toLocaleLowerCase('id-ID');
        const matchesCategory = selectedCategorySlug === 'all' || product.category?.slug === selectedCategorySlug;
        const matchesSearch = normalizedSearchTerm === '' || [product.name, product.description, product.category?.name]
            .some((value) => value?.toLocaleLowerCase('id-ID').includes(normalizedSearchTerm));

        return matchesCategory && matchesSearch;
    });

    useEffect(() => {
        requestJson('/api/v1/cart')
            .then((cartData) => {
                setCart(cartData);

                if (new URLSearchParams(window.location.search).get('cart') === '1') {
                    setIsCartOpen(true);
                }
            })
            .catch((error) => setCartMessage(error.message));
    }, []);

    async function sendCartRequest(url, options = {}) {
        const { openAfterSave, ...requestOptions } = options;
        setCartBusy(true);
        setCartMessage('');

        try {
            const updatedCart = await requestJson(url, requestOptions);
            setCart(updatedCart);

            if (openAfterSave) {
                setOrderConfirmation(null);
                setCheckoutOpen(false);
                setIsCartOpen(true);
            }
        } catch (error) {
            setCartMessage(error.message);
        } finally {
            setCartBusy(false);
        }
    }

    function changeCartQuantity(item, amount) {
        const nextQuantity = item.quantity + amount;

        if (nextQuantity < 1) {
            return sendCartRequest(`/api/v1/cart/items/${item.product_id}`, { method: 'DELETE' });
        }

        return sendCartRequest(`/api/v1/cart/items/${item.product_id}`, {
            method: 'PATCH',
            body: JSON.stringify({ quantity: nextQuantity }),
        });
    }

    function closeCart() {
        setIsCartOpen(false);
        setOrderConfirmation(null);
        setCheckoutOpen(false);
        setCheckoutMessage('');
    }

    async function submitCheckout(event) {
        event.preventDefault();
        setCheckoutBusy(true);
        setCheckoutMessage('');

        try {
            const payload = await requestJson('/api/v1/checkout', {
                method: 'POST',
                body: JSON.stringify(checkoutForm),
            });

            setOrderConfirmation(payload.order);
            setProducts((currentProducts) => currentProducts.map((product) => {
                const purchasedItem = cart.items.find((item) => item.product_id === product.id);

                return purchasedItem
                    ? { ...product, stock: Math.max(product.stock - purchasedItem.quantity, 0) }
                    : product;
            }));
            setCart({ items: [], item_count: 0, subtotal: 0 });
            setCheckoutForm({ shipping_address: '', phone: '', payment_method: 'bri_transfer', notes: '' });
            setCheckoutOpen(false);
        } catch (error) {
            setCheckoutMessage(error.message);
        } finally {
            setCheckoutBusy(false);
        }
    }

    async function logoutCustomer() {
        try {
            await requestJson('/api/v1/auth/logout', { method: 'POST' });
            setCurrentUser(null);
        } catch {
            setCartMessage('Belum berhasil keluar. Coba lagi.');
        }
    }

    return (
        <div className="min-h-screen bg-[#f7f8f2] text-[#1b3024]">
            <div className="bg-[#173d2a] px-4 py-2 text-center text-xs font-medium tracking-wide text-white sm:text-sm">
                Teman tumbuh untuk kebun dan sawah Anda <span className="mx-2 text-[#c9d8a7]">•</span> Kirim khusus Kabupaten Batang Hari
            </div>
            <header className="sticky top-0 z-40 border-b border-[#e8e9df] bg-[#fbfcf8]">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-5 lg:px-8">
                    <a href="/" className="flex shrink-0 items-center gap-3" aria-label="Toko Amad beranda">
                        <img src="/images/toko-amad-logo.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
                        <span><strong className="block text-lg leading-tight tracking-tight">Toko Amad</strong><small className="text-xs text-[#788478]">Sahabat tumbuh petani</small></span>
                    </a>
                    <label className="hidden max-w-xl flex-1 items-center gap-3 rounded-full border border-[#e5e8dc] bg-white px-5 py-3 text-sm text-[#899187] md:flex">
                        <span>⌕</span><input className="w-full bg-transparent outline-none placeholder:text-[#899187]" placeholder="Cari pupuk, pestisida, atau kebutuhan tani..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
                        <button type="button" onClick={() => document.getElementById('produk')?.scrollIntoView({ behavior: 'smooth' })} className="rounded-full bg-[#eff3e9] px-4 py-2 font-semibold text-[#315b3c]">Cari</button>
                    </label>
                    <div className="flex items-center gap-3">
                        {currentUser ? <><NotificationBell /><a href="/pesanan" className="rounded-full px-2 py-2 text-sm font-semibold text-[#315b3c]">Pesanan saya</a><a href="/profil" aria-label={`Buka profil ${currentUser.name}`} title={currentUser.name} className="max-w-16 truncate rounded-full px-1 py-2 text-xs font-semibold text-[#315b3c] hover:bg-[#eff3e9] sm:max-w-32 sm:px-2 sm:text-sm">{currentUser.name}</a><button onClick={() => void logoutCustomer()} className="rounded-full px-3 py-2 text-sm font-semibold text-[#315b3c]">Keluar</button></> : <a href="/login" className="hidden rounded-full px-4 py-2 text-sm font-semibold text-[#315b3c] sm:block">Masuk</a>}
                        <button onClick={() => setIsCartOpen(true)} className="flex items-center gap-2 rounded-full border border-[#e5e8dc] bg-white px-4 py-2.5 text-sm font-semibold"><span>🛒</span><span className="hidden sm:inline">Keranjang</span><span className="grid h-5 w-5 place-items-center rounded-full bg-[#dce9c4] text-[11px]">{cart.item_count}</span></button>
                    </div>
                </div>
                <nav className="mx-auto flex max-w-7xl gap-7 overflow-x-auto px-5 pb-4 text-sm font-medium text-[#637065] lg:px-8">
                    <a className="whitespace-nowrap text-[#245239]" href="#beranda">Beranda</a><a className="whitespace-nowrap" href="#kategori">Kategori</a><a className="whitespace-nowrap" href="#produk">Produk pilihan</a><a className="whitespace-nowrap" href="#tentang">Tentang kami</a>
                </nav>
            </header>

            <main id="beranda" className="mx-auto max-w-7xl px-5 pb-16 pt-7 lg:px-8 lg:pt-10">
                <section className="relative overflow-hidden rounded-[2rem] bg-[#173d2a] px-7 py-12 text-white sm:px-12 lg:px-16 lg:py-16">
                    <div className="absolute -right-12 -top-24 h-80 w-80 rounded-full border border-white/10" />
                    <div className="absolute -right-2 -top-14 h-64 w-64 rounded-full border border-white/10" />
                    <div className="absolute -bottom-32 right-48 h-72 w-72 rounded-full bg-[#8aab60]/20 blur-3xl" />
                    <div className="relative max-w-2xl">
                        <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold tracking-wide text-[#e0ebd1]"><span>✳</span> KEBUTUHAN TANI, LEBIH DEKAT</span>
                        <h1 className="mt-6 text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">Rawat tanaman hari ini,<br className="hidden sm:block" /> panen lebih berarti.</h1>
                        <p className="mt-5 max-w-lg text-base leading-7 text-[#d3dfd0]">Temukan pupuk dan perlindungan tanaman pilihan untuk mendukung setiap langkah tumbuh di kebun Anda.</p>
                        <div className="mt-8 flex flex-wrap gap-3"><a href="#produk" className="rounded-full bg-[#dce9c4] px-6 py-3.5 text-sm font-bold text-[#173d2a] transition hover:bg-white">Jelajahi produk <span className="ml-2">→</span></a><a href="#kategori" className="rounded-full border border-white/30 px-6 py-3.5 text-sm font-semibold text-white">Lihat kategori</a></div>
                        <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-xs text-[#d3dfd0]"><span>✓ Produk pilihan</span><span>✓ Belanja mudah</span><span>✓ Dukungan ramah</span></div>
                    </div>
                    <div className="relative mt-10 flex justify-center lg:absolute lg:bottom-0 lg:right-12 lg:mt-0 lg:h-full lg:w-[38%] lg:items-center">
                        <div className="h-48 w-48 overflow-hidden rounded-full bg-[#dce9c4] shadow-2xl shadow-black/20 ring-4 ring-white/20 sm:h-56 sm:w-56"><img src="/images/home-hero.jpg" alt="Petani sedang menanam di lahan pertanian" className="h-full w-full object-cover object-center" /></div>
                        <span className="absolute bottom-0 right-0 rounded-2xl bg-[#fbfcf8] px-4 py-3 text-sm font-semibold text-[#315b3c] shadow-lg sm:right-8 lg:bottom-12">Mulai dari kebutuhan tanaman 🌿</span>
                    </div>
                </section>

                {catalogStatus === 'error' && <p role="alert" className="mt-8 rounded-2xl border border-[#e9c9b8] bg-[#fff4ed] px-5 py-4 text-sm text-[#85452e]">Katalog belum dapat dimuat. Pastikan server Laravel dan database MySQL berjalan.</p>}

                <section aria-label="Promo Toko Amad" aria-roledescription="carousel" className="relative mt-6 overflow-hidden rounded-3xl border border-[#e2e9d8] bg-[#eef3e6] px-6 py-7 sm:mt-8 sm:px-9 sm:py-8">
                    <div className="flex items-center justify-between gap-5">
                        <div key={activePromoIndex} aria-live="polite" className="min-w-0" style={{ animation: 'promoFadeIn 500ms ease-out' }}>
                            <p className="text-[10px] font-bold tracking-[.16em] text-[#71825e] sm:text-xs">{promoSlides[activePromoIndex].eyebrow}</p>
                            <h2 className="mt-2 max-w-2xl text-2xl font-semibold tracking-tight text-[#173d2a] sm:text-3xl">{promoSlides[activePromoIndex].title}</h2>
                            <p className="mt-2 max-w-xl text-sm leading-6 text-[#667367]">{promoSlides[activePromoIndex].description}</p>
                            <a href="#produk" className="mt-4 inline-flex rounded-full bg-[#173d2a] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#315b3c]">Belanja sekarang <span className="ml-2">→</span></a>
                        </div>
                        <span aria-hidden="true" className="hidden h-24 w-24 shrink-0 overflow-hidden rounded-full bg-white shadow-sm sm:block sm:h-28 sm:w-28"><img src={promoSlides[activePromoIndex].image} alt="" className="h-full w-full object-cover" /></span>
                    </div>
                    <div className="mt-5 flex items-center justify-between">
                        <div className="flex gap-2" role="group" aria-label="Pilih promo">
                            {promoSlides.map((slide, index) => <button key={slide.eyebrow} type="button" onClick={() => setActivePromoIndex(index)} aria-label={`Tampilkan promo ${index + 1}`} aria-pressed={activePromoIndex === index} className={`h-2 rounded-full transition-all ${activePromoIndex === index ? 'w-7 bg-[#315b3c]' : 'w-2 bg-[#bdcbb0]'}`} />)}
                        </div>
                        <p className="text-[10px] text-[#788478]">Gratis ongkir berlaku di Kabupaten Batang Hari.</p>
                    </div>
                </section>


                <section id="kategori" className="pt-14">
                    <div className="mb-6 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#71825e]">Belanja lebih mudah</p><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Cari berdasarkan kategori</h2></div><a href="#produk" className="hidden text-sm font-semibold text-[#315b3c] sm:block">Lihat semua →</a></div>
                    {catalogStatus === 'loading' ? <p className="rounded-2xl border border-[#e9eadf] bg-white p-5 text-sm text-[#788478]">Memuat kategori…</p> : categories.length === 0 ? <p className="rounded-2xl border border-[#e9eadf] bg-white p-5 text-sm text-[#788478]">Belum ada kategori aktif.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">{categories.map((category) => <a href="#produk" onClick={() => setSelectedCategorySlug(category.slug)} key={category.id} className="group flex items-center gap-3 rounded-2xl border border-[#e9eadf] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#c8d5b8] hover:shadow-md sm:gap-4 sm:p-5"><span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#f0f3e9] text-2xl transition group-hover:bg-[#e5edd8]">{categoryImageBySlug[category.slug] ? <img src={categoryImageBySlug[category.slug]} alt="" className="h-full w-full object-cover" /> : category.icon || '🌱'}</span><span><strong className="block text-sm font-semibold">{category.name}</strong><small className="mt-1 block text-[11px] text-[#899187] sm:text-xs">{category.description}</small></span></a>)}</div>}
                </section>

                <section id="produk" className="pt-14">
                    <div className="mb-6 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#71825e]">Rekomendasi untuk Anda</p><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Produk pilihan</h2></div><button onClick={() => { setSelectedCategorySlug('all'); setSearchTerm(''); }} className="text-sm font-semibold text-[#315b3c]">Lihat semua →</button></div>
                    {catalogStatus === 'loading' ? <p className="rounded-2xl border border-[#e9eadf] bg-white p-5 text-sm text-[#788478]">Memuat produk…</p> : products.length === 0 ? <p className="rounded-2xl border border-[#e9eadf] bg-white p-5 text-sm text-[#788478]">Belum ada produk aktif.</p> : filteredProducts.length === 0 ? <p className="rounded-2xl border border-[#e9eadf] bg-white p-5 text-sm text-[#788478]">Tidak ada produk yang cocok dengan pencarian ini.</p> : <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-4 sm:gap-5">{filteredProducts.map((product, index) => <article key={product.id} className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#e9eadf] bg-white transition hover:-translate-y-1 hover:shadow-lg"><div className={`relative grid aspect-[4/3] w-full shrink-0 place-items-center overflow-hidden ${productColors[index % productColors.length]}`}>{product.image_url ? <img src={product.image_url} alt={product.name} className="h-full w-full object-contain p-2 sm:p-3" /> : <span className="text-7xl drop-shadow-sm sm:text-8xl">{product.category?.icon || '🌱'}</span>}<span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold text-[#53704d] shadow-sm sm:text-xs">{product.stock > 0 ? `Stok ${product.stock}` : 'Stok habis'}</span><button onClick={() => void sendCartRequest('/api/v1/cart/items', { method: 'POST', body: JSON.stringify({ product_id: product.id }), openAfterSave: true })} disabled={cartBusy || product.stock < 1} aria-label={`Tambah ${product.name} ke keranjang`} className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full border border-white/80 bg-[#173d2a] text-xl font-semibold text-white shadow-md transition hover:scale-105 hover:bg-[#315b3c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#173d2a] disabled:cursor-not-allowed disabled:opacity-50">{product.stock > 0 ? '+' : '−'}</button></div><div className="flex flex-1 flex-col p-3.5 sm:p-4"><p className="text-[11px] text-[#899187] sm:text-xs">Kemasan {product.unit}</p><h3 className="mt-1 line-clamp-2 min-h-10 text-sm font-semibold leading-5 sm:text-base">{product.name}</h3><a href={`/produk/${encodeURIComponent(product.slug)}`} className="mt-2 inline-flex text-xs font-semibold text-[#315b3c] hover:underline">Detail produk →</a><p className="mt-auto pt-3 text-sm font-bold text-[#245239] sm:text-base">{formatPrice(product.price)}</p></div></article>)}</div>}
                </section>

                <section id="tentang" className="mt-14 rounded-xl border border-[#e5e9da] bg-[#f5f7f5] p-6 shadow-sm sm:p-10">
                    <div className="flex items-center gap-4">
                        <img src="/images/toko-amad-logo.png" alt="Logo Toko Amad" className="h-10 w-10 shrink-0 object-contain" />
                        <h2 className="text-2xl font-bold tracking-tight text-[#1b3024]">Tentang Kami</h2>
                    </div>
                    <p className="mt-4 text-sm leading-[1.6] text-[#555555]">Toko Amad hadir membantu kebutuhan pertanian Anda. Gunakan pupuk dan pestisida sesuai label serta petunjuk penggunaan, dan simpan produk jauh dari jangkauan anak-anak serta hewan peliharaan.</p>
                    <div className="my-6 h-px w-full bg-[#e0e0e0]" role="separator" aria-orientation="horizontal" />
                    <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 xl:grid-cols-4 xl:gap-10">
                        <div>
                            <h3 className="text-base font-semibold text-[#315b3c]">Hubungi Kami</h3>
                            <div className="mt-3 flex flex-col items-start gap-3 text-sm leading-[1.6]">
                                <a className="inline-flex items-center gap-2 font-medium text-[#218c4b] transition-colors hover:text-[#176b38] hover:underline" href="https://wa.me/6282176170579" target="_blank" rel="noreferrer">
                                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="currentColor"><path d="M12.04 2a9.87 9.87 0 0 0-8.48 14.92L2 22l5.25-1.38A9.95 9.95 0 1 0 12.04 2Zm0 18.08a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-3.12.82.83-3.04-.2-.31a8.17 8.17 0 1 1 6.92 3.84Zm4.48-6.12c-.25-.13-1.48-.73-1.71-.81-.23-.08-.4-.13-.56.13-.17.25-.65.81-.8.98-.15.17-.3.19-.55.06-.25-.13-1.06-.39-2.02-1.25-.75-.67-1.26-1.49-1.41-1.74-.15-.25-.02-.39.11-.52.11-.11.25-.29.38-.44.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.36-.77-1.86-.2-.49-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.09s.9 2.42 1.02 2.59c.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.61.19 1.16.16 1.6.1.49-.07 1.48-.61 1.69-1.2.21-.59.21-1.09.15-1.2-.06-.1-.23-.16-.48-.29Z" /></svg>
                                    <span>+62 82176170579</span>
                                </a>
                                <a className="inline-flex items-center gap-2 font-medium text-[#218c4b] transition-colors hover:text-[#176b38] hover:underline" href="https://instagram.com/amadtoko" target="_blank" rel="noreferrer">
                                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.7" r=".8" fill="currentColor" stroke="none" /></svg>
                                    <span>@amadtoko</span>
                                </a>
                            </div>
                        </div>
                        <div>
                            <h3 className="text-base font-semibold text-[#315b3c]">Metode Pembayaran</h3>
                            <div className="mt-3 grid grid-cols-2 gap-3">
                                <div className="flex h-12 items-center justify-center rounded-lg border border-[#e6e9e5] bg-white px-3"><img src="/images/payment-bri.png" alt="BRI" loading="lazy" className="h-8 w-full object-contain" /></div>
                                <div className="flex h-12 items-center justify-center rounded-lg border border-[#e6e9e5] bg-white px-3"><img src="/images/payment-seabank.webp" alt="SeaBank" loading="lazy" className="h-8 w-full object-contain" /></div>
                                <div className="flex h-12 items-center justify-center rounded-lg border border-[#e6e9e5] bg-white px-3"><img src="/images/payment-dana.png" alt="DANA" loading="lazy" className="h-8 w-full object-contain" /></div>
                                <div className="flex h-12 items-center justify-center rounded-lg border border-[#e6e9e5] bg-white px-3"><img src="/images/payment-gopay.png" alt="GoPay" loading="lazy" className="h-8 w-full object-contain" /></div>
                            </div>
                        </div>
                        <div>
                            <h3 className="text-base font-semibold text-[#315b3c]">Alamat Toko</h3>
                            <a className="mt-3 inline-flex items-start gap-2 text-sm leading-[1.6] text-[#555555] transition-colors hover:text-[#218c4b] hover:underline" href="https://maps.app.goo.gl/XsFJhimVFu6BHRNU7" target="_blank" rel="noreferrer">
                                <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-[#218c4b]" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
                                <span>Jl. Jambi - Muara Bulian, Kabupaten Batanghari, Jambi, Indonesia</span>
                            </a>
                        </div>
                        <div>
                            <h3 className="text-base font-semibold text-[#315b3c]">Jam Operasional</h3>
                            <p className="mt-3 text-sm leading-[1.6] text-[#555555]">Senin–Minggu<br /><span className="font-semibold text-[#315b3c]">08.00–16.00</span></p>
                        </div>
                    </div>
                </section>
            </main>
            {isCartOpen && <div className="fixed inset-0 z-50 flex justify-end bg-black/40"><button aria-label="Tutup keranjang" className="absolute inset-0 cursor-default" onClick={closeCart} /><aside role="dialog" aria-modal="true" aria-labelledby="cart-title" className="relative flex h-full w-full max-w-md flex-col bg-[#fbfcf8] shadow-2xl"><div className="flex items-center justify-between border-b border-[#e8e9df] px-6 py-5"><div><h2 id="cart-title" className="text-xl font-semibold">{orderConfirmation ? 'Pesanan berhasil' : checkoutOpen ? 'Checkout' : 'Keranjang'}</h2><p className="mt-1 text-sm text-[#788478]">{orderConfirmation ? 'Terima kasih sudah berbelanja.' : checkoutOpen ? 'Lengkapi alamat dan pembayaran.' : `${cart.item_count} barang dipilih`}</p></div><button onClick={closeCart} aria-label="Tutup keranjang" className="grid h-10 w-10 place-items-center rounded-full bg-[#eff3e9] text-xl">×</button></div>{orderConfirmation ? <div className="grid flex-1 place-items-center px-8 text-center"><div><span className="text-5xl">✅</span><h3 className="mt-4 text-lg font-semibold">Pesanan sudah dicatat</h3><p className="mt-2 text-sm text-[#788478]">Nomor pesanan</p><p className="mt-1 font-bold text-[#245239]">{orderConfirmation.order_number}</p><p className="mt-4 text-sm">Subtotal produk: <strong>{formatPrice(orderConfirmation.subtotal)}</strong></p><p className="mt-2 max-w-xs text-xs leading-5 text-[#788478]">Toko Amad akan mengonfirmasi biaya pengiriman dan pembayaran. Struk dapat dicetak setelah pembayaran dikonfirmasi.</p><a href="/pesanan" className="mt-5 inline-block rounded-full bg-[#173d2a] px-5 py-3 text-sm font-semibold text-white">Lihat pesanan saya</a></div></div> : checkoutOpen && !currentUser ? <div className="grid flex-1 place-items-center px-8 text-center"><div><span className="text-5xl">🔐</span><h3 className="mt-4 text-lg font-semibold">Masuk untuk checkout</h3><p className="mt-2 text-sm text-[#788478]">Keranjang Anda tetap tersimpan. Masuk atau daftar sebagai pelanggan untuk melanjutkan.</p><a href="/login?redirect=checkout" className="mt-5 inline-block rounded-full bg-[#173d2a] px-6 py-3 text-sm font-semibold text-white">Masuk / daftar</a><button onClick={() => setCheckoutOpen(false)} className="mt-3 block w-full py-2 text-sm font-semibold text-[#53704d]">Kembali ke keranjang</button></div></div> : checkoutOpen ? <form id="checkout-form" onSubmit={submitCheckout} className="flex-1 space-y-4 overflow-y-auto p-5">{checkoutMessage && <p role="alert" className="rounded-xl bg-[#fff4ed] p-3 text-sm text-[#85452e]">{checkoutMessage}</p>}<label className="block text-sm font-medium">Alamat pengiriman<textarea required name="shipping_address" value={checkoutForm.shipping_address} onChange={(event) => setCheckoutForm({ ...checkoutForm, shipping_address: event.target.value })} minLength="10" maxLength="1000" rows="4" className="mt-2 w-full resize-y rounded-xl border border-[#dfe4d7] bg-white px-4 py-3 outline-none focus:border-[#66845b]" /></label>{!currentUser.phone ? <label className="block text-sm font-medium">Nomor telepon / WhatsApp<input required type="tel" inputMode="tel" autoComplete="tel" maxLength="30" placeholder="Contoh: 081234567890" value={checkoutForm.phone} onChange={(event) => setCheckoutForm({ ...checkoutForm, phone: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] bg-white px-4 py-3 outline-none focus:border-[#66845b]" /><small className="mt-1 block font-normal text-[#899187]">Nomor ini akan disimpan ke akun agar tidak perlu diisi lagi.</small></label> : <p className="rounded-xl bg-[#eef2e7] p-3 text-xs text-[#667367]">Nomor WhatsApp untuk pesanan: <strong>{currentUser.phone}</strong></p>}<label className="block text-sm font-medium">Metode pembayaran<select required name="payment_method" value={checkoutForm.payment_method} onChange={(event) => setCheckoutForm({ ...checkoutForm, payment_method: event.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe4d7] bg-white px-4 py-3">{paymentMethods.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}<option value="cash_on_delivery">Tunai saat barang diterima (COD)</option></select></label><div className="rounded-xl bg-[#eef2e7] p-4 text-xs leading-5 text-[#667367]">Nomor rekening dan instruksi transfer baru ditampilkan di Pesanan Saya setelah Toko Amad menetapkan ongkir dan total akhir.</div><label className="block text-sm font-medium">Catatan <span className="font-normal text-[#899187]">(opsional)</span><textarea name="notes" value={checkoutForm.notes} onChange={(event) => setCheckoutForm({ ...checkoutForm, notes: event.target.value })} maxLength="1000" rows="2" className="mt-2 w-full resize-y rounded-xl border border-[#dfe4d7] bg-white px-4 py-3 outline-none focus:border-[#66845b]" /></label><p className="rounded-xl bg-[#eef2e7] p-3 text-xs leading-5 text-[#667367]">Pembayaran dikonfirmasi oleh Toko Amad. Struk tersedia di halaman Pesanan Saya setelah pembayaran diterima.</p></form> : cartMessage ? <p role="alert" className="m-5 rounded-xl bg-[#fff4ed] p-3 text-sm text-[#85452e]">{cartMessage}</p> : cart.items.length === 0 ? <div className="grid flex-1 place-items-center px-8 text-center"><div><span className="text-5xl">🧺</span><p className="mt-4 font-semibold">Keranjang masih kosong</p><p className="mt-2 text-sm text-[#788478]">Pilih produk untuk mulai berbelanja.</p></div></div> : <div className="flex-1 space-y-4 overflow-y-auto p-5">{cart.items.map((item) => <article key={item.product_id} className="flex gap-4 rounded-2xl border border-[#e9eadf] bg-white p-3"><div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#edf1e5] text-3xl">{item.image_url ? <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" /> : '🌱'}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><div><h3 className="font-semibold leading-5">{item.name}</h3><p className="mt-1 text-xs text-[#788478]">{formatPrice(item.price)} / {item.unit}</p></div><button onClick={() => void sendCartRequest(`/api/v1/cart/items/${item.product_id}`, { method: 'DELETE' })} disabled={cartBusy} className="text-xs font-semibold text-[#8b5945]">Hapus</button></div><div className="mt-3 flex items-center justify-between"><div className="flex items-center gap-2"><button onClick={() => void changeCartQuantity(item, -1)} disabled={cartBusy} aria-label="Kurangi jumlah" className="grid h-8 w-8 place-items-center rounded-full border border-[#e5e8dc] disabled:opacity-50">−</button><span className="min-w-5 text-center text-sm font-semibold">{item.quantity}</span><button onClick={() => void changeCartQuantity(item, 1)} disabled={cartBusy || item.quantity >= item.stock} aria-label="Tambah jumlah" className="grid h-8 w-8 place-items-center rounded-full border border-[#e5e8dc] disabled:opacity-50">+</button></div><strong className="text-sm">{formatPrice(item.line_total)}</strong></div>{item.quantity > item.stock && <p className="mt-2 text-xs text-[#9a4e35]">Stok tersisa {item.stock}. Sesuaikan jumlah sebelum checkout.</p>}</div></article>)}</div>}{!orderConfirmation && <div className="border-t border-[#e8e9df] bg-white p-5"><div className="flex justify-between text-sm"><span className="text-[#788478]">Subtotal produk</span><strong>{formatPrice(cart.subtotal)}</strong></div><p className="mt-2 text-xs leading-5 text-[#899187]">Biaya pengiriman dikonfirmasi oleh Toko Amad.</p>{checkoutOpen && currentUser ? <div className="mt-4 flex gap-3"><button type="button" onClick={() => { setCheckoutOpen(false); setCheckoutMessage(''); }} className="flex-1 rounded-full border border-[#dfe4d7] px-4 py-3 text-sm font-semibold">Kembali</button><button form="checkout-form" type="submit" disabled={checkoutBusy} className="flex-1 rounded-full bg-[#173d2a] px-4 py-3 text-sm font-bold text-white disabled:opacity-60">{checkoutBusy ? 'Menyimpan…' : 'Buat pesanan'}</button></div> : !checkoutOpen ? <button onClick={() => { if (!currentUser) { window.location.assign('/login?redirect=checkout'); return; } setCheckoutOpen(true); setCartMessage(''); }} disabled={cart.items.length === 0 || cartBusy} className="mt-4 w-full rounded-full bg-[#173d2a] px-5 py-3.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Lanjut ke checkout</button> : null}</div>}{orderConfirmation && <div className="border-t border-[#e8e9df] bg-white p-5"><button onClick={closeCart} className="w-full rounded-full bg-[#173d2a] px-5 py-3.5 text-sm font-bold text-white">Selesai</button></div>}</aside></div>}
            <footer className="border-t border-[#e8e9df] bg-[#fbfcf8]"><div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 text-xs text-[#788478] sm:flex-row sm:items-center sm:justify-between lg:px-8"><span>© 2026 Toko Amad. Sahabat tumbuh petani.</span><span>Pupuk • Perlindungan tanaman • Perlengkapan tani</span></div></footer>
        </div>
    );
}

function ProductDetailPage() {
    const slug = window.location.pathname.split('/').filter(Boolean).at(-1) ?? '';
    const [product, setProduct] = useState(null);
    const [status, setStatus] = useState('loading');
    const [cartBusy, setCartBusy] = useState(false);
    const [cartMessage, setCartMessage] = useState('');

    useEffect(() => {
        let isCurrent = true;

        fetch(`/api/v1/products/${encodeURIComponent(slug)}`)
            .then((response) => {
                if (!response.ok) {
                    throw new Error('Produk tidak ditemukan atau sudah tidak tersedia.');
                }

                return response.json();
            })
            .then((payload) => {
                if (isCurrent) {
                    setProduct(payload.data);
                    setStatus('ready');
                }
            })
            .catch(() => {
                if (isCurrent) {
                    setStatus('error');
                }
            });

        return () => {
            isCurrent = false;
        };
    }, [slug]);

    async function addToCart() {
        setCartBusy(true);
        setCartMessage('');

        try {
            await requestJson('/api/v1/cart/items', {
                method: 'POST',
                body: JSON.stringify({ product_id: product.id }),
            });
            setCartMessage('Produk berhasil ditambahkan ke keranjang.');
        } catch (error) {
            setCartMessage(error.message);
        } finally {
            setCartBusy(false);
        }
    }

    return (
        <div className="min-h-screen overflow-x-hidden bg-[#f7f8f2] text-[#1b3024]">
            <header className="border-b border-[#e8e9df] bg-[#fbfcf8]">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 lg:px-8">
                    <a href="/" className="flex items-center gap-3" aria-label="Kembali ke beranda Toko Amad">
                        <img src="/images/toko-amad-logo.png" alt="" className="h-10 w-10 object-contain" />
                        <span><strong className="block text-lg leading-tight">Toko Amad</strong><small className="text-xs text-[#788478]">Sahabat tumbuh petani</small></span>
                    </a>
                    <a href="/?cart=1" className="rounded-full border border-[#dfe4d7] bg-white px-4 py-2.5 text-sm font-semibold text-[#315b3c]">Keranjang</a>
                </div>
            </header>
            <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
                <a href="/#produk" className="text-sm font-semibold text-[#53704d] hover:underline">← Kembali ke produk</a>
                {status === 'loading' && <p className="mt-8 rounded-2xl border border-[#e5e9da] bg-white p-6 text-sm text-[#788478]">Memuat detail produk…</p>}
                {status === 'error' && <div role="alert" className="mt-8 rounded-2xl border border-[#e9c9b8] bg-[#fff4ed] p-6 text-sm text-[#85452e]">Produk tidak ditemukan atau sudah tidak tersedia. <a href="/#produk" className="font-semibold underline">Kembali ke katalog</a></div>}
                {status === 'ready' && product && <>
                    <nav aria-label="Breadcrumb" className="mt-6 text-xs text-[#899187]"><a href="/" className="hover:underline">Beranda</a><span className="mx-2">/</span><a href="/#produk" className="hover:underline">Produk</a><span className="mx-2">/</span><span className="text-[#53704d]">{product.name}</span></nav>
                    <section className="mt-5 grid min-w-0 gap-8 rounded-3xl border border-[#e5e9da] bg-white p-5 shadow-sm sm:p-8 lg:grid-cols-2 lg:gap-12">
                        <div className="grid aspect-square min-w-0 max-h-[560px] place-items-center overflow-hidden rounded-2xl bg-[#eef3e6]">
                            {product.image_url ? <img src={product.image_url} alt={product.name} className="h-full w-full object-contain p-4 sm:p-8" /> : <span className="text-8xl">{product.category?.icon || '🌱'}</span>}
                        </div>
                        <div className="flex flex-col py-1 sm:py-3">
                            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#71825e]">{product.category?.name || 'Produk Toko Amad'}</p>
                            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{product.name}</h1>
                            <p className="mt-4 text-2xl font-bold text-[#245239]">{formatPrice(product.price)} <span className="text-sm font-medium text-[#788478]">/ {product.unit}</span></p>
                            <p className={`mt-4 inline-flex w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${product.stock > 0 ? 'bg-[#eef3e6] text-[#315b3c]' : 'bg-[#fff1e8] text-[#8b5945]'}`}>{product.stock > 0 ? `Stok tersedia: ${product.stock}` : 'Stok sedang habis'}</p>
                            {product.brand && <p className="mt-5 text-sm text-[#637065]"><strong className="text-[#1b3024]">Merek:</strong> {product.brand}</p>}
                            <div className="mt-7 border-t border-[#eef0e8] pt-6">
                                <h2 className="text-base font-semibold">Deskripsi produk</h2>
                                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#637065]">{product.description || 'Belum ada deskripsi untuk produk ini.'}</p>
                            </div>
                            {product.usage_instructions && <div className="mt-6 rounded-2xl bg-[#f7f8f2] p-4 sm:p-5"><h2 className="text-sm font-semibold">Petunjuk penggunaan</h2><p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#637065]">{product.usage_instructions}</p></div>}
                            {product.expires_at && <p className="mt-5 text-sm text-[#637065]"><strong className="text-[#1b3024]">Tanggal kedaluwarsa:</strong> {new Date(`${product.expires_at}T00:00:00`).toLocaleDateString('id-ID')}</p>}
                            <div className="mt-auto pt-8">
                                <button type="button" onClick={() => void addToCart()} disabled={cartBusy || product.stock < 1} className="w-full rounded-full bg-[#173d2a] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#315b3c] disabled:cursor-not-allowed disabled:opacity-50">{cartBusy ? 'Menambahkan…' : 'Tambah ke keranjang'}</button>
                                {cartMessage && <p role="status" className="mt-3 rounded-xl bg-[#eef3e6] p-3 text-sm text-[#315b3c]">{cartMessage} {cartMessage.startsWith('Produk berhasil') && <a href="/?cart=1" className="font-semibold underline">Buka keranjang</a>}</p>}
                            </div>
                        </div>
                    </section>
                </>}
            </main>
        </div>
    );
}

const currentPath = window.location.pathname;
const isAuthenticationPage = ['/admin', '/login', '/register'].includes(currentPath);
const isOrdersPage = currentPath === '/pesanan' || currentPath.startsWith('/pesanan/');
const isProfilePage = currentPath === '/profil';
const isNotificationsPage = currentPath === '/notifikasi';
const isProductDetailPage = currentPath.startsWith('/produk/');

const appContainer = document.getElementById('app');
const appRoot = window.__tokoAmadReactRoot ?? createRoot(appContainer);
window.__tokoAmadReactRoot = appRoot;
appRoot.render(isAuthenticationPage ? <AdminErrorBoundary><AdminApp /></AdminErrorBoundary> : isProfilePage ? <ProfileApp /> : isNotificationsPage ? <NotificationsPage /> : isOrdersPage ? <OrdersApp /> : isProductDetailPage ? <ProductDetailPage /> : <App />);
