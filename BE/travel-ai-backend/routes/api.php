<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AdminChatController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DestinationController;
use App\Http\Controllers\Api\ItineraryController;
use App\Http\Controllers\Api\ChatController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\ItineraryHistoryController;

/*
|--------------------------------------------------------------------------
| Public Routes (Guest)
|--------------------------------------------------------------------------
*/

// Autentikasi
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);

// Destinasi publik
Route::get('/destinations', [DestinationController::class, 'index']);
Route::get('/destinations/categories', [DestinationController::class, 'categories']);
Route::get('/destinations/{id}', [DestinationController::class, 'show']);

// AI Services
Route::post('/generate-itinerary', [ItineraryController::class, 'generate']);
Route::post('/chat', [ChatController::class, 'sendMessage']);

/*
|--------------------------------------------------------------------------
| Protected Routes (Sanctum)
|--------------------------------------------------------------------------
*/

Route::middleware('auth:sanctum')->group(function () {

    // Profil pengguna
    Route::get('/user', function (Request $request) {
        return $request->user();
    });

    // Autentikasi
    Route::post('/logout', [AuthController::class, 'logout']);

    /*
    |--------------------------------------------------------------------------
    | Itinerary History
    |--------------------------------------------------------------------------
    */

    Route::get('/itinerary-history', [
        ItineraryHistoryController::class,
        'index',
    ]);

    Route::post('/itinerary-history', [
        ItineraryHistoryController::class,
        'store',
    ]);

    Route::delete('/itinerary-history/{id}', [
        ItineraryHistoryController::class, 
        'destroy'
    ]);

    // Chat pengguna ke admin
    Route::get('/admin-chat', [AdminChatController::class, 'index']);
    Route::get('/admin-chat/unread', [AdminChatController::class, 'unread']);
    Route::post('/admin-chat', [AdminChatController::class, 'store']);

    /*
    |--------------------------------------------------------------------------
    | Admin Routes
    |--------------------------------------------------------------------------
    */
    
    Route::prefix('admin')->group(function () {

        // CRUD Users
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::get('/users/{id}', [UserController::class, 'show']);
        Route::put('/users/{id}', [UserController::class, 'update']);
        Route::delete('/users/{id}', [UserController::class, 'destroy']);

        // Kategori destinasi (untuk filter dan form)
        Route::get('/destination-categories', [DestinationController::class, 'categories']);
        
        // Statistik destinasi (khusus admin)
        Route::get('/destination-stats', [DestinationController::class, 'stats']);

        // CRUD Destinations
        Route::get('/destinations', [DestinationController::class, 'index']);
        Route::post('/destinations', [DestinationController::class, 'store']);
        Route::get('/destinations/{id}', [DestinationController::class, 'show']);
        Route::put('/destinations/{id}', [DestinationController::class, 'update']);
        Route::delete('/destinations/{id}', [DestinationController::class, 'destroy']);

        // Inbox chat admin
        Route::get('/chat-conversations', [AdminChatController::class, 'conversations']);
        Route::get('/chat/{userId}', [AdminChatController::class, 'show']);
        Route::post('/chat/{userId}', [AdminChatController::class, 'reply']);
    });
});