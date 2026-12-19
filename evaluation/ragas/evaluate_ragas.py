"""
Evaluasi Kualitas Sistem RAG (Retrieval-Augmented Generation) menggunakan RAGAS.

Metrik yang diukur:
1. Context Precision (LLMContextPrecisionWithReference)
2. Context Recall    (LLMContextRecall)
3. Faithfulness      (Faithfulness)
4. Answer Relevancy  (ResponseRelevancy)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from ragas import EvaluationDataset, RunConfig, evaluate
from ragas.embeddings import LangchainEmbeddingsWrapper
from ragas.llms import LangchainLLMWrapper
from ragas.metrics import (
    Faithfulness,
    LLMContextPrecisionWithReference,
    LLMContextRecall,
    ResponseRelevancy,
)


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ENV_PATH = PROJECT_ROOT / "BE" / "travel-ai-backend" / ".env"
DEFAULT_DATASET_PATH = Path(__file__).resolve().parent / "eval_dataset.json"
DEFAULT_OUTPUT_DIR = Path(__file__).resolve().parent / "results"


def load_backend_env(env_path: Path) -> None:
    if env_path.is_file():
        load_dotenv(dotenv_path=env_path, override=False)


def build_judge_llm(provider: str):
    if provider == "auto":
        provider = "openai"

    if provider == "openai":
        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key:
            raise RuntimeError("OPENAI_API_KEY (SumoPod) belum tersedia di .env atau environment.")

        model = os.getenv("RAGAS_LLM_MODEL") or os.getenv("SUMOPOD_MODEL", "deepseek-v4.1-flash:netra")
        base_url = os.getenv("RAGAS_OPENAI_BASE_URL", "https://ai.sumopod.com/v1")

        chat = ChatOpenAI(
            model=model,
            api_key=api_key,
            base_url=base_url,
            temperature=0,
            timeout=120,
            max_retries=2,
        )
        return LangchainLLMWrapper(chat), f"sumopod ({model})"

    if provider == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI

        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY belum tersedia di .env atau environment.")

        model = os.getenv("RAGAS_GEMINI_MODEL", "gemini-2.5-flash")
        chat = ChatGoogleGenerativeAI(
            model=model,
            google_api_key=api_key,
            temperature=0,
        )
        return LangchainLLMWrapper(chat), f"gemini ({model})"

    raise ValueError(f"Judge LLM provider tidak dikenal: {provider}")


def build_judge_embeddings(provider: str):
    if provider == "auto":
        provider = "openai"

    if provider == "gemini":
        from langchain_google_genai import GoogleGenerativeAIEmbeddings

        api_key = os.getenv("RAGAS_GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise RuntimeError("RAGAS_GEMINI_API_KEY / GEMINI_API_KEY belum tersedia untuk judge embeddings.")

        model = os.getenv("RAG_EMBEDDING_MODEL", "gemini-embedding-001")
        model_name = model if model.startswith("models/") else f"models/{model}"
        emb = GoogleGenerativeAIEmbeddings(
            model=model_name,
            google_api_key=api_key,
        )
        return LangchainEmbeddingsWrapper(emb), f"gemini ({model})"

    if provider == "openai":
        api_key = os.getenv("RAG_OPENAI_EMBEDDING_KEY") or os.getenv("OPENAI_API_KEY")
        if not api_key:
            raise RuntimeError("RAG_OPENAI_EMBEDDING_KEY / OPENAI_API_KEY (SumoPod) belum tersedia untuk judge embeddings.")

        emb_url = os.getenv("RAG_OPENAI_EMBEDDING_URL", "https://ai.sumopod.com/v1/embeddings").rstrip("/")
        if emb_url.endswith("/embeddings"):
            base_url = emb_url.rsplit("/embeddings", 1)[0]
        else:
            base_url = emb_url
        model = os.getenv("RAG_OPENAI_EMBEDDING_MODEL", "text-embedding-3-small")

        emb = OpenAIEmbeddings(
            model=model,
            api_key=api_key,
            base_url=base_url,
            check_embedding_ctx_length=False,
        )
        return LangchainEmbeddingsWrapper(emb), f"sumopod ({model})"

    raise ValueError(f"Judge embedding provider tidak dikenal: {provider}")


def load_samples(dataset_path: Path, limit: int = 0) -> list[dict]:
    if not dataset_path.is_file():
        raise FileNotFoundError(
            f"File dataset tidak ditemukan: {dataset_path}\n"
            "Jalankan terlebih dahulu di folder BE/travel-ai-backend:\n"
            "  php artisan rag:export-eval"
        )

    with dataset_path.open("r", encoding="utf-8") as f:
        raw = json.load(f)

    if not isinstance(raw, list) or not raw:
        raise ValueError("Dataset JSON harus berupa array objek yang tidak kosong.")

    if limit > 0:
        raw = raw[:limit]

    normalized = []
    for i, row in enumerate(raw, start=1):
        user_input = str(row.get("user_input", "")).strip()
        response = str(row.get("response", "")).strip()
        reference = str(row.get("reference", "")).strip()
        contexts = [str(c).strip() for c in (row.get("retrieved_contexts") or []) if str(c).strip()]

        if not user_input or not response or not reference:
            raise ValueError(f"Baris ke-{i} memiliki user_input, response, atau reference yang kosong.")

        normalized.append(
            {
                "user_input": user_input,
                "retrieved_contexts": contexts if contexts else ["(Tidak ada chunk konteks yang ditemukan)"],
                "response": response,
                "reference": reference,
            }
        )

    return normalized


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluasi RAG Bali Travel AI menggunakan RAGAS")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET_PATH, help="Path file eval_dataset.json")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR, help="Direktori output hasil evaluasi")
    parser.add_argument("--env", type=Path, default=DEFAULT_ENV_PATH, help="Path file .env backend Laravel")
    parser.add_argument("--judge-llm", choices=["auto", "openai", "gemini"], default="openai", help="Provider LLM penilai RAGAS (default: openai/SumoPod)")
    parser.add_argument("--judge-embed", choices=["auto", "openai", "gemini"], default="openai", help="Provider embedding penilai RAGAS (default: openai/SumoPod)")
    parser.add_argument("--max-workers", type=int, default=2, help="Jumlah worker paralel evaluasi RAGAS")
    parser.add_argument("--limit", type=int, default=0, help="Batasi jumlah sampel (0 = semua)")
    args = parser.parse_args()

    load_backend_env(args.env)

    print("=== Evaluasi RAGAS — Bali Travel AI ===")
    samples = load_samples(args.dataset, limit=args.limit)
    print(f"Jumlah sampel uji : {len(samples)}")

    evaluator_llm, llm_label = build_judge_llm(args.judge_llm)
    evaluator_embeddings, embed_label = build_judge_embeddings(args.judge_embed)
    print(f"Judge LLM         : {llm_label}")
    print(f"Judge Embeddings  : {embed_label}")

    try:
        evaluator_embeddings.embed_query("uji koneksi embedding")
    except Exception as exc:
        print(f"\n[PERINGATAN] Judge Embeddings ({embed_label}) gagal dipanggil: {exc}")
        print(
            "Metrik 'answer_relevancy' membutuhkan embedding dan berpotensi menghasilkan NaN.\n"
            "Jika terkena batas kuota harian Gemini (429 RESOURCE_EXHAUSTED), tunggu hingga reset kuota "
            "atau set RAGAS_GEMINI_API_KEY / RAG_OPENAI_EMBEDDING_KEY yang masih memiliki kuota.\n"
        )

    dataset = EvaluationDataset.from_list(samples)
    metrics = [
        LLMContextPrecisionWithReference(llm=evaluator_llm),
        LLMContextRecall(llm=evaluator_llm),
        Faithfulness(llm=evaluator_llm),
        ResponseRelevancy(llm=evaluator_llm, embeddings=evaluator_embeddings),
    ]

    run_config = RunConfig(
        timeout=180,
        max_retries=3,
        max_wait=60,
        max_workers=max(1, args.max_workers),
    )

    print("\nMenjalankan evaluasi metrik RAGAS (Context Precision, Context Recall, Faithfulness, Answer Relevancy)...")
    result = evaluate(
        dataset=dataset,
        metrics=metrics,
        run_config=run_config,
        raise_exceptions=False,
    )

    df = result.to_pandas()
    args.output_dir.mkdir(parents=True, exist_ok=True)

    csv_path = args.output_dir / "ragas_scores.csv"
    xlsx_path = args.output_dir / "ragas_report.xlsx"
    summary_path = args.output_dir / "ragas_summary.json"

    df.to_csv(csv_path, index=False, encoding="utf-8-sig")

    metric_cols = [
        c
        for c in [
            "llm_context_precision_with_reference",
            "context_recall",
            "faithfulness",
            "answer_relevancy",
        ]
        if c in df.columns
    ]

    summary_metrics = {}
    for col in metric_cols:
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        summary_metrics[col] = {
            "mean": round(float(series.mean()), 4) if not series.empty else None,
            "min": round(float(series.min()), 4) if not series.empty else None,
            "max": round(float(series.max()), 4) if not series.empty else None,
            "std": round(float(series.std(ddof=0)), 4) if not series.empty else None,
            "valid_count": int(series.count()),
        }

    summary_payload = {
        "evaluated_at": datetime.now().isoformat(timespec="seconds"),
        "dataset_path": str(args.dataset),
        "sample_count": len(df),
        "judge_llm": llm_label,
        "judge_embeddings": embed_label,
        "metrics": summary_metrics,
    }

    with summary_path.open("w", encoding="utf-8") as f:
        json.dump(summary_payload, f, indent=2, ensure_ascii=False)

    summary_df = pd.DataFrame(
        [
            {"Metrik": name, **vals}
            for name, vals in summary_metrics.items()
        ]
    )
    with pd.ExcelWriter(xlsx_path, engine="openpyxl") as writer:
        summary_df.to_excel(writer, sheet_name="Ringkasan", index=False)
        df.to_excel(writer, sheet_name="Detail Per Sampel", index=False)

    print("\n=== Ringkasan Skor RAGAS ===")
    if not summary_df.empty:
        print(summary_df.to_string(index=False))
    else:
        print(result)

    print("\nHasil tersimpan di:")
    print(f"- CSV     : {csv_path}")
    print(f"- Excel   : {xlsx_path}")
    print(f"- Summary : {summary_path}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
