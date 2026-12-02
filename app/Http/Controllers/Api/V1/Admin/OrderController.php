<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use App\Models\Product;
use App\Support\StoreNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return OrderResource::collection(
            Order::query()->with('items')->latest()->paginate(20),
        );
    }

    public function updateStatus(Request $request, Order $order): OrderResource
    {
        $validated = $request->validate([
            'status' => ['required', 'string', 'in:pending,confirmed,processing,shipped,completed,cancelled'],
        ]);

        $updatedOrder = DB::transaction(function () use ($order, $validated): Order {
            $lockedOrder = Order::query()
                ->whereKey($order->id)
                ->lockForUpdate()
                ->firstOrFail();

            $allowedTransitions = [
                'pending' => ['confirmed', 'cancelled'],
                'confirmed' => ['processing', 'cancelled'],
                'processing' => ['shipped', 'cancelled'],
                'shipped' => ['completed'],
                'completed' => [],
                'cancelled' => [],
            ];

            if (! in_array($validated['status'], $allowedTransitions[$lockedOrder->status] ?? [], true)) {
                throw ValidationException::withMessages([
                    'status' => ['Perubahan status pesanan tidak dapat dilakukan.'],
                ]);
            }

            if (in_array($validated['status'], ['processing', 'shipped'], true)
                && $lockedOrder->payment_method !== 'cash_on_delivery'
                && $lockedOrder->payment_status !== 'paid') {
                throw ValidationException::withMessages([
                    'status' => ['Konfirmasi pembayaran terlebih dahulu sebelum pesanan diproses atau dikirim.'],
                ]);
            }
            if ($validated['status'] === 'cancelled' && $lockedOrder->payment_status === 'paid') {
                throw ValidationException::withMessages([
                    'status' => ['Pesanan yang sudah dibayar perlu proses pengembalian dana sebelum dibatalkan.'],
                ]);
            }

            if ($validated['status'] === 'cancelled') {
                $items = $lockedOrder->items()
                    ->orderBy('product_id')
                    ->get(['product_id', 'quantity']);
                $products = Product::query()
                    ->whereIn('id', $items->pluck('product_id'))
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');

                foreach ($items as $item) {
                    $product = $products->get($item->product_id);

                    if ($product !== null) {
                        $product->increment('stock', $item->quantity);
                    }
                }
            }

            $lockedOrder->update(['status' => $validated['status']]);

            return $lockedOrder->load('items');
        }, attempts: 3);

        $statusLabels = ['pending' => 'menunggu konfirmasi', 'confirmed' => 'dikonfirmasi', 'processing' => 'sedang diproses', 'shipped' => 'sedang dikirim', 'completed' => 'selesai', 'cancelled' => 'dibatalkan'];
        StoreNotifier::customer($updatedOrder, 'Status pesanan diperbarui', 'Status pesanan '.$updatedOrder->order_number.' sekarang '.($statusLabels[$updatedOrder->status] ?? $updatedOrder->status).'.');

        return new OrderResource($updatedOrder);
    }

    public function confirmPayment(Order $order): OrderResource
    {
        $updatedOrder = DB::transaction(function () use ($order): Order {
            $lockedOrder = Order::query()
                ->whereKey($order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedOrder->payment_status === 'paid') {
                return $lockedOrder->load('items');
            }

            if ($lockedOrder->payment_method !== 'cash_on_delivery' && blank($lockedOrder->payment_proof_path)) {
                throw ValidationException::withMessages([
                    'payment' => ['Periksa bukti pembayaran pelanggan sebelum mengonfirmasi pembayaran.'],
                ]);
            }

            if ($lockedOrder->status === 'cancelled' || $lockedOrder->total === null) {
                throw ValidationException::withMessages([
                    'payment' => ['Pembayaran hanya dapat dikonfirmasi untuk pesanan aktif dengan total yang sudah ditetapkan.'],
                ]);
            }

            $lockedOrder->update([
                'payment_status' => 'paid',
                'paid_at' => now(),
            ]);

            return $lockedOrder->load('items');
        }, attempts: 3);

        StoreNotifier::customer($updatedOrder, 'Pembayaran dikonfirmasi', 'Pembayaran pesanan '.$updatedOrder->order_number.' telah dikonfirmasi oleh Toko Amad.');

        return new OrderResource($updatedOrder);
    }

    public function reviewPaymentProof(Request $request, Order $order): OrderResource
    {
        $validated = $request->validate([
            'rejection_note' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        if (blank($order->payment_proof_path) || $order->payment_status === 'paid' || $order->status === 'cancelled') {
            throw ValidationException::withMessages(['payment' => ['Bukti tidak dapat diminta ulang untuk pesanan ini.']]);
        }

        $order->update([
            'payment_status' => 'proof_rejected',
            'payment_proof_rejection_note' => $validated['rejection_note'],
        ]);

        StoreNotifier::customer($order, 'Bukti pembayaran perlu diperbaiki', 'Admin meminta unggah ulang bukti pembayaran untuk '.$order->order_number.'. Alasan: '.$validated['rejection_note']);

        return new OrderResource($order->load('items'));
    }

    public function salesReport(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
        ]);

        $query = Order::query()->where('payment_status', 'paid')->whereNotNull('paid_at');
        if (! empty($validated['date_from'])) $query->whereDate('paid_at', '>=', $validated['date_from']);
        if (! empty($validated['date_to'])) $query->whereDate('paid_at', '<=', $validated['date_to']);
        $summary = (clone $query)->selectRaw('COUNT(*) as order_count, COALESCE(SUM(total), 0) as revenue, COALESCE(AVG(total), 0) as average_order')->first();
        $daily = (clone $query)->selectRaw('DATE(paid_at) as date, COUNT(*) as order_count, SUM(total) as revenue')->groupByRaw('DATE(paid_at)')->orderByRaw('DATE(paid_at) desc')->limit(31)->get();

        return response()->json(['data' => ['order_count' => (int) $summary->order_count, 'revenue' => (float) $summary->revenue, 'average_order' => (float) $summary->average_order, 'daily' => $daily]]);
    }

    public function paymentProof(Order $order)
    {
        abort_if(blank($order->payment_proof_path), 404);

        $path = Storage::disk('local')->path($order->payment_proof_path);
        abort_unless(is_file($path), 404);

        return response()->file($path, [
            'Content-Type' => mime_content_type($path) ?: 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function updateShippingFee(Request $request, Order $order): OrderResource
    {
        $validated = $request->validate([
            'shipping_fee' => ['required', 'numeric', 'min:0'],
        ]);

        $updatedOrder = DB::transaction(function () use ($order, $validated): Order {
            $lockedOrder = Order::query()
                ->whereKey($order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedOrder->payment_status === 'paid' || in_array($lockedOrder->status, ['shipped', 'completed', 'cancelled'], true)) {
                throw ValidationException::withMessages([
                    'shipping_fee' => ['Biaya kirim tidak dapat diubah untuk status pesanan ini.'],
                ]);
            }

            $subtotalInCents = (int) round((float) $lockedOrder->subtotal * 100);
            $shippingFeeInCents = (int) round((float) $validated['shipping_fee'] * 100);

            $lockedOrder->update([
                'shipping_fee' => number_format($shippingFeeInCents / 100, 2, '.', ''),
                'total' => number_format(($subtotalInCents + $shippingFeeInCents) / 100, 2, '.', ''),
            ]);

            return $lockedOrder->load('items');
        }, attempts: 3);

        StoreNotifier::customer($updatedOrder, 'Biaya kirim sudah ditetapkan', 'Biaya kirim dan total untuk pesanan '.$updatedOrder->order_number.' sudah tersedia. Silakan periksa pesanan Anda.');

        return new OrderResource($updatedOrder);
    }
}
