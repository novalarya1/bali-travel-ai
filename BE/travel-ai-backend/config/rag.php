<?php

return [
    // Ukuran maksimal tiap potongan teks (karakter) dan overlap antar chunk
    'chunk_size' => (int) env('RAG_CHUNK_SIZE', 500),
    'chunk_overlap' => (int) env('RAG_CHUNK_OVERLAP', 100),

    // Jumlah chunk paling relevan (Top-K) yang diambil per query
    'top_k' => (int) env('RAG_TOP_K', 10),

    // Minimum skor cosine similarity agar chunk dianggap relevan (0.0 - 1.0)
    'min_similarity' => (float) env('RAG_MIN_SIMILARITY', 0.2),

    // Provider utama: 'openai' (OpenAI/SumoPod), cadangan: 'gemini'
    'embedding_provider' => env('RAG_EMBEDDING_PROVIDER', 'openai'),

    // Konfigurasi OpenAI / SumoPod (utama)
    'openai_embedding_key' => env('RAG_OPENAI_EMBEDDING_KEY') ?: env('OPENAI_API_KEY'),
    'openai_embedding_url' => env('RAG_OPENAI_EMBEDDING_URL', 'https://ai.sumopod.com/v1/embeddings'),
    'openai_embedding_model' => env('RAG_OPENAI_EMBEDDING_MODEL', 'text-embedding-3-small'),

    // Konfigurasi Gemini (cadangan)
    'embedding_model' => env('RAG_EMBEDDING_MODEL', 'gemini-embedding-001'),
];
