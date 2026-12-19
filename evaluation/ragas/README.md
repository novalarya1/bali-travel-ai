# Panduan Pengujian RAG dengan RAGAS

Folder ini berisi pipeline evaluasi kuantitatif sistem RAG (**Chunking + Embedding + Cosine Similarity + LLM Generation**) menggunakan framework **RAGAS (Retrieval-Augmented Generation Assessment)**.

## Metrik yang Diukur

1. **Context Precision (`llm_context_precision_with_reference`)**
   Mengukur ketepatan peringkat chunk yang diambil (*retriever*) — apakah informasi yang relevan terhadap jawaban referensi (`reference`) berada di peringkat teratas.
2. **Context Recall (`context_recall`)**
   Mengukur kelengkapan informasi yang berhasil diambil oleh *retriever* dibandingkan dengan jawaban referensi (`reference`).
3. **Faithfulness (`faithfulness`)**
   Mengukur tingkat faktualitas jawaban AI (*response*) terhadap konteks yang diambil (`retrieved_contexts`) untuk mendeteksi halusinasi.
4. **Answer Relevancy (`answer_relevancy`)**
   Mengukur seberapa relevan dan tepat sasaran jawaban yang dihasilkan terhadap pertanyaan pengguna (`user_input`).

---

## Langkah Pengujian

### 1. Pastikan Database & Index Chunk Sudah Terisi

Di folder backend (`BE/travel-ai-backend`):

```powershell
cd "d:\Materi Penelitian\2301010278_Noval Arya Wahyudhi_Sempro\project\BE\travel-ai-backend"
php artisan migrate
php artisan rag:index
```

### 2. Ekspor Dataset Uji ke `eval_dataset.json`

Secara default, perintah berikut mengambil **10 itinerary terbaru dari tabel `itineraries`** di database PostgreSQL, mencocokkannya dengan `RagService::retrieve()` dari `document_chunks`, menyusun jawaban & referensi dari korpus database, lalu menimpanya ke `evaluation/ragas/eval_dataset.json`:

```powershell
php artisan rag:export-eval
```

*(Opsional: jika ingin memakai skenario buatan dari `testset.json`, gunakan `php artisan rag:export-eval --source=testset`, atau ubah jumlah sampel dengan `--limit=10`)*

### 3. Instal Dependensi Python RAGAS (Sekali Saja)

```powershell
cd "d:\Materi Penelitian\2301010278_Noval Arya Wahyudhi_Sempro\project\evaluation\ragas"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 4. Jalankan Evaluasi RAGAS

```powershell
python evaluate_ragas.py
```

Script ini otomatis membaca API key dari `BE/travel-ai-backend/.env` dan menghasilkan 3 file laporan di `evaluation/ragas/results/`:
- `ragas_scores.csv` — skor detail per kasus uji
- `ragas_report.xlsx` — tabel ringkasan + detail siap dimasukkan ke laporan/skripsi
- `ragas_summary.json` — statistik rata-rata (`mean`), `min`, `max`, dan standar deviasi (`std`)

### Opsi Tambahan

- Gunakan Gemini sebagai Judge LLM (jika ingin membandingkan penilai):
  ```powershell
  python evaluate_ragas.py --judge-llm gemini
  ```
- Batasi jumlah sampel saat uji coba:
  ```powershell
  python evaluate_ragas.py --limit 3
  ```
