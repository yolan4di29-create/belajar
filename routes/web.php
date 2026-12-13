<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::view('/produk/{slug}', 'welcome')->name('products.show');
Route::view('/admin', 'welcome')->name('admin.home');
Route::view('/login', 'welcome')->name('login');
Route::view('/register', 'welcome')->name('register');
Route::view('/profil', 'welcome')->middleware('auth')->name('profile.show');
Route::view('/pesanan', 'welcome')->middleware('auth')->name('orders.index');
Route::view('/pesanan/{order}', 'welcome')->middleware('auth')->name('orders.receipt');
Route::view('/notifikasi', 'welcome')->middleware('auth')->name('notifications.index');
