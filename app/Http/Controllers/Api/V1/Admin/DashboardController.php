<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Product;
use Illuminate\Http\JsonResponse;

class DashboardController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $today = now()->toDateString();

        $pendingOrders = Order::query()->where('status', 'pending');
        $proofsToReview = Order::query()->where('payment_status', 'proof_submitted')->where('status', '!=', 'cancelled');
        $shippingToSet = Order::query()->whereNull('total')->whereNotIn('status', ['shipped', 'completed', 'cancelled']);

        $urgentTasks = collect([
            [
                'key' => 'new_orders',
                'title' => 'Pesanan baru menunggu konfirmasi',
                'count' => (clone $pendingOrders)->count(),
                'orders' => (clone $pendingOrders)->latest()->limit(3)->get(['id', 'order_number', 'customer_name', 'created_at']),
            ],
            [
                'key' => 'payment_proofs',
                'title' => 'Bukti pembayaran perlu diperiksa',
                'count' => (clone $proofsToReview)->count(),
                'orders' => (clone $proofsToReview)->latest()->limit(3)->get(['id', 'order_number', 'customer_name', 'created_at']),
            ],
            [
                'key' => 'shipping_fee',
                'title' => 'Biaya pengiriman belum ditetapkan',
                'count' => (clone $shippingToSet)->count(),
                'orders' => (clone $shippingToSet)->latest()->limit(3)->get(['id', 'order_number', 'customer_name', 'created_at']),
            ],
        ])->filter(fn (array $task) => $task['count'] > 0)->values();

        return response()->json([
            'data' => [
                'orders_today' => Order::query()->whereDate('created_at', $today)->count(),
                'new_orders' => (clone $pendingOrders)->count(),
                'processing_orders' => Order::query()->where('status', 'processing')->count(),
                'active_products' => Product::query()->where('is_active', true)->count(),
                'sales_today' => (float) Order::query()->where('payment_status', 'paid')->whereDate('paid_at', $today)->sum('total'),
                'urgent_tasks' => $urgentTasks,
            ],
        ]);
    }
}
