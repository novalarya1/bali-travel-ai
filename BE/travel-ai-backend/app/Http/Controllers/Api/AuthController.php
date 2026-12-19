<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    // Masa berlaku token (jam)
    private const TOKEN_HOURS = 3;

    /**
     * Registrasi Pengguna Baru
     */
    public function register(Request $request)
    {
        $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'password' => 'required|string|min:8',
        ]);

        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            'role' => 'user', // Default role untuk registrasi mandiri
        ]);

        [$token, $expiresAt] = $this->issueToken($user);

        return response()->json([
            'success' => true,
            'message' => 'Registrasi berhasil',
            'access_token' => $token,
            'token' => $token, // Menjaga kompatibilitas dengan frontend React
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt->toISOString(),
            'user' => $user
        ], 201);
    }

    /**
     * Login Pengguna
     */
    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required',
        ]);

        $user = User::where('email', $request->email)->first();

        // Mengembalikan HTTP 401 Unauthorized jika kredensial tidak cocok
        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Email atau kata sandi yang Anda masukkan salah.'
            ], 401);
        }

        [$token, $expiresAt] = $this->issueToken($user);

        return response()->json([
            'success' => true,
            'message' => 'Login berhasil',
            'access_token' => $token,
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt->toISOString(),
            'user' => $user
        ]);
    }

    /**
     * Logout Pengguna (Menghapus Token Aktif)
     */
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'success' => true,
            'message' => 'Berhasil logout'
        ]);
    }

    /**
     * Mendapatkan Data User Terautentikasi
     */
    public function me(Request $request)
    {
        return response()->json([
            'success' => true,
            'user' => $request->user()
        ]);
    }

    /**
     * Buat token yang kedaluwarsa otomatis setelah TOKEN_HOURS jam.
     */
    private function issueToken(User $user): array
    {
        $expiresAt = now()->addHours(self::TOKEN_HOURS);

        $token = $user->createToken('auth_token', ['*'], $expiresAt)->plainTextToken;

        return [$token, $expiresAt];
    }
}