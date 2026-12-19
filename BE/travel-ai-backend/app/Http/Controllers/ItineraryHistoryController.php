<?php

namespace App\Http\Controllers;

use App\Models\Itinerary;
use Illuminate\Http\Request;

class ItineraryHistoryController extends Controller
{
    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'budget_category' => ['nullable', 'string', 'max:100'],
            'total_cost' => ['nullable', 'string', 'max:100'],
            'duration' => ['nullable', 'string', 'max:100'],
            'itinerary' => ['required', 'array'],
        ]);

        $user = $request->user();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Pengguna belum login.',
            ], 401);
        }

        $saved = Itinerary::create([
            'user_id' => $user->id,
            'title' => $validated['title'],
            'budget_category' =>
                $validated['budget_category'] ?? null,
            'total_cost' => $validated['total_cost'] ?? null,
            'duration' => $validated['duration'] ?? null,
            'itinerary' => $validated['itinerary'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Itinerary berhasil disimpan.',
            'itinerary_id' => $saved->id,
            'data' => $saved,
        ], 201);
    }

    public function index(Request $request)
    {
        $history = Itinerary::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->get([
                'id',
                'user_id',
                'title',
                'budget_category',
                'total_cost',
                'duration',
                'itinerary',
                'created_at',
                'updated_at',
            ]);

        return response()->json([
            'success' => true,
            'data' => $history,
        ]);
    }

    public function destroy(Request $request, $id)
    {
        $itinerary = Itinerary::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $itinerary->delete();

        return response()->json([
            'success' => true,
            'message' => 'Itinerary berhasil dihapus.',
        ]);
    }
}
