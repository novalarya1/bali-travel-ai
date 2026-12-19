import React from 'react';

export default function AdminModal({ title, errorMessage, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl relative">
        <h2 className="text-lg font-bold text-white mb-4">{title}</h2>

        {errorMessage && (
          <div className="mb-4 text-xs text-rose-400 bg-rose-500/10 p-3 rounded-xl border border-rose-500/20">
            {errorMessage}
          </div>
        )}

        {children}
      </div>
    </div>
  );
}