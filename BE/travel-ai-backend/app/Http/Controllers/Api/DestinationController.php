<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Destination;
use App\Services\Rag\RagService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class DestinationController extends Controller
{
    private function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'regency' => 'nullable|string|max:100',
            'category_id' => 'nullable|integer|exists:categories,id',
            'ticket_price' => 'nullable|numeric|min:0',
        ];
    }

    /**
     * Menampilkan daftar semua destinasi (Publik & Admin).
     */
    public function index(Request $request)
    {
        $query = Destination::query()->with('category');

        if ($request->filled('category_id')) {
            $query->where('category_id', $request->category_id);
        }

        if ($request->filled('regency')) {
            $query->where('regency', $request->regency);
        }

        if ($request->filled('search')) {
            $search = $request->search;

            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                ->orWhere('regency', 'like', "%{$search}%");
            });
        }

        $paginator = $query->latest('id')->paginate(25);

        return response()->json([
            'success' => true,
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
        ]);
    }

    /**
     * Menyimpan destinasi baru (Khusus Admin).
     */
    public function store(Request $request)
    {
        $validated = $request->validate($this->rules());

        $destination = Destination::create($validated);

        try {
            app(RagService::class)->syncDestination($destination);
        } catch (\Throwable $e) {
            Log::warning('Gagal sinkronisasi chunk/embedding destinasi baru.', [
                'destination_id' => $destination->id,
                'message' => $e->getMessage(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Destinasi berhasil ditambahkan.',
            'data' => $destination->load('category'),
        ], 201);
    }

    /**
     * Menampilkan detail satu destinasi (Publik & Admin).
     */
    public function show($id)
    {
        $destination = Destination::with('category')->find($id);

        if (!$destination) {
            return response()->json([
                'success' => false,
                'message' => 'Destinasi tidak ditemukan.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $destination,
        ]);
    }

    /**
     * Memperbarui data destinasi (Khusus Admin).
     */
    public function update(Request $request, $id)
    {
        $destination = Destination::find($id);

        if (!$destination) {
            return response()->json([
                'success' => false,
                'message' => 'Destinasi tidak ditemukan.',
            ], 404);
        }

        $destination->update($request->validate($this->rules()));

        try {
            app(RagService::class)->syncDestination($destination);
        } catch (\Throwable $e) {
            Log::warning('Gagal sinkronisasi chunk/embedding destinasi diperbarui.', [
                'destination_id' => $destination->id,
                'message' => $e->getMessage(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Data destinasi berhasil diperbarui.',
            'data' => $destination->load('category'),
        ]);
    }

    /**
     * Menghapus data destinasi (Khusus Admin).
     */
    public function destroy($id)
    {
        $destination = Destination::find($id);

        if (!$destination) {
            return response()->json([
                'success' => false,
                'message' => 'Destinasi tidak ditemukan.',
            ], 404);
        }

        $destinationId = (int) $destination->id;
        $destination->delete();

        try {
            app(RagService::class)->deleteDestinationChunks($destinationId);
        } catch (\Throwable $e) {
            Log::warning('Gagal menghapus chunk/embedding destinasi.', [
                'destination_id' => $destinationId,
                'message' => $e->getMessage(),
            ]);
        }

        return response()->json([
            'success' => true,
            'message' => 'Destinasi berhasil dihapus.',
        ]);
    }

    /**
     * Mendapatkan daftar kategori (Publik).
     */
    public function categories()
    {
        return response()->json([
            'success' => true,
            'data' => Category::select('id', 'name')->orderBy('name')->get(),
        ]);
    }

    /**
     * Update state  dari destinasi (Khusus Admin).
     */
    public function stats()
    {
        $budayaAlam = Destination::whereHas('category', function ($q) {
            $q->where('name', 'like', 'Alam%')
            ->orWhere('name', 'like', 'Budaya%');
        })->count();

        return response()->json([
            'success' => true,
            'data' => [
                'total' => Destination::count(),
                'budaya_alam' => $budayaAlam,
                'last_updated' => Destination::max('updated_at'),
            ],
        ]);
    }
}