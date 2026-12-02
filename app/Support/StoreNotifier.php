<?php

namespace App\Support;

use App\Models\Order;
use App\Models\User;
use App\Notifications\StoreEventNotification;

class StoreNotifier
{
    public static function admins(string $title, string $message, string $url = '/admin', ?string $orderNumber = null): void
    {
        User::query()->where('is_admin', true)->get()->each(
            fn (User $admin) => $admin->notify(new StoreEventNotification($title, $message, $url, $orderNumber)),
        );
    }

    public static function customer(Order $order, string $title, string $message): void
    {
        $order->user?->notify(new StoreEventNotification($title, $message, '/pesanan', $order->order_number));
    }
}
