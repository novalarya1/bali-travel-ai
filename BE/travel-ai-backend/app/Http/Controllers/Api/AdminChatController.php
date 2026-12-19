<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AdminMessage;
use App\Models\User;
use Illuminate\Http\Request;

class AdminChatController extends Controller
{
    private function authorizeAdmin(Request $request): void
    {
        $user = $request->user();

        abort_unless(
            $user && ($user->role === 'admin' || $user->email === 'admin@travel.ai'),
            403,
            'Hanya admin yang dapat mengakses fitur ini.'
        );
    }

    private function thread(int $userId)
    {
        return AdminMessage::where('user_id', $userId)
            ->orderBy('id')
            ->limit(200)
            ->get(['id', 'sender', 'message', 'created_at']);
    }

    /* ===================== SISI PENGGUNA ===================== */

    public function index(Request $request)
    {
        $userId = $request->user()->id;

        AdminMessage::where('user_id', $userId)
            ->where('sender', 'admin')
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json(['success' => true, 'data' => $this->thread($userId)]);
    }

    public function unread(Request $request)
    {
        $count = AdminMessage::where('user_id', $request->user()->id)
            ->where('sender', 'admin')
            ->whereNull('read_at')
            ->count();

        return response()->json(['success' => true, 'count' => $count]);
    }

    public function store(Request $request)
    {
        $data = $request->validate(['message' => 'required|string|max:2000']);

        $message = AdminMessage::create([
            'user_id' => $request->user()->id,
            'sender' => 'user',
            'message' => trim($data['message']),
        ]);

        return response()->json([
            'success' => true,
            'data' => $message->only(['id', 'sender', 'message', 'created_at']),
        ], 201);
    }

    /* ======================= SISI ADMIN ======================= */

    public function conversations(Request $request)
    {
        $this->authorizeAdmin($request);

        $rows = AdminMessage::query()
            ->selectRaw(
                "user_id, MAX(id) as last_id,
                 SUM(CASE WHEN sender = 'user' AND read_at IS NULL THEN 1 ELSE 0 END) as unread"
            )
            ->groupBy('user_id')
            ->orderByDesc('last_id')
            ->get();

        $last = AdminMessage::whereIn('id', $rows->pluck('last_id'))->get()->keyBy('id');
        $users = User::whereIn('id', $rows->pluck('user_id'))->get(['id', 'name', 'email'])->keyBy('id');

        $data = $rows->map(fn ($r) => [
            'user_id' => $r->user_id,
            'name' => $users[$r->user_id]->name ?? 'Pengguna',
            'email' => $users[$r->user_id]->email ?? '',
            'last_message' => $last[$r->last_id]->message ?? '',
            'last_at' => $last[$r->last_id]->created_at ?? null,
            'unread' => (int) $r->unread,
        ]);

        return response()->json(['success' => true, 'data' => $data]);
    }

    public function show(Request $request, $userId)
    {
        $this->authorizeAdmin($request);

        AdminMessage::where('user_id', $userId)
            ->where('sender', 'user')
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json(['success' => true, 'data' => $this->thread((int) $userId)]);
    }

    public function reply(Request $request, $userId)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate(['message' => 'required|string|max:2000']);

        User::findOrFail($userId);

        $message = AdminMessage::create([
            'user_id' => $userId,
            'sender' => 'admin',
            'message' => trim($data['message']),
        ]);

        return response()->json([
            'success' => true,
            'data' => $message->only(['id', 'sender', 'message', 'created_at']),
        ], 201);
    }
}