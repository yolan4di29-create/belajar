<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use App\Support\StoreNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        return OrderResource::collection(
            Order::query()
                ->where('user_id', $request->user()->id)
                ->with('items')
                ->latest()
                ->paginate(20),
        );
    }

    public function submitPaymentProof(Request $request, Order $order): OrderResource
    {
        $validated = $request->validate([
            'payment_proof' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $ownedOrder = Order::query()
            ->where('user_id', $request->user()->id)
            ->findOrFail($order->id);

        if ($ownedOrder->payment_status === 'paid' || $ownedOrder->status === 'cancelled') {
            throw ValidationException::withMessages([
                'payment_proof' => ['Bukti pembayaran tidak dapat dikirim untuk pesanan ini.'],
            ]);
        }

        if ($ownedOrder->payment_method === 'cash_on_delivery') {
            throw ValidationException::withMessages([
                'payment_proof' => ['Pesanan COD tidak memerlukan unggah bukti transfer.'],
            ]);
        }

        if ($ownedOrder->total === null) {
            throw ValidationException::withMessages([
                'payment_proof' => ['Tunggu admin menetapkan biaya kirim dan total pesanan sebelum membayar.'],
            ]);
        }

        $oldPath = $ownedOrder->payment_proof_path;
        $newPath = $validated['payment_proof']->store('payment-proofs', 'local');

        $ownedOrder->update([
            'payment_proof_path' => $newPath,
            'payment_status' => 'proof_submitted',
            'payment_proof_rejection_note' => null,
        ]);

        StoreNotifier::admins('Bukti pembayaran masuk', 'Pelanggan mengirim bukti pembayaran untuk diperiksa.', '/admin', $ownedOrder->order_number);

        if ($oldPath !== null) {
            Storage::disk('local')->delete($oldPath);
        }

        return new OrderResource($ownedOrder->load('items'));
    }
    public function confirmDelivery(Request $request, Order $order): OrderResource
    {
        $updatedOrder = DB::transaction(function () use ($request, $order): Order {
            $lockedOrder = Order::query()
                ->where('user_id', $request->user()->id)
                ->whereKey($order->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedOrder->status === 'completed') {
                return $lockedOrder->load('items');
            }

            if ($lockedOrder->status !== 'shipped') {
                throw ValidationException::withMessages([
                    'status' => ['Pesanan dapat dikonfirmasi setelah statusnya dikirim.'],
                ]);
            }

            $lockedOrder->update(['status' => 'completed']);

            return $lockedOrder->load('items');
        }, attempts: 3);

        StoreNotifier::admins('Pesanan diterima pelanggan', 'Pelanggan mengonfirmasi pesanan telah diterima.', '/admin', $updatedOrder->order_number);

        return new OrderResource($updatedOrder);
    }

    public function receipt(Request $request, Order $order): JsonResponse|OrderResource
    {
        $ownedOrder = Order::query()
            ->where('user_id', $request->user()->id)
            ->with('items')
            ->findOrFail($order->id);

        if ($ownedOrder->payment_status !== 'paid') {
            return response()->json([
                'message' => 'Struk tersedia setelah pembayaran dikonfirmasi oleh Toko Amad.',
            ], 409);
        }

        return new OrderResource($ownedOrder);
    }
}
