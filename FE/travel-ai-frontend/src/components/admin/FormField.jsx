import React from 'react';

const inputClass =
  'w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500';

export default function FormField({ label, as = 'input', children, ...props }) {
  return (
    <div>
      <label className="text-xs text-slate-400 block mb-1">{label}</label>

      {as === 'select' && (
        <select className={inputClass} {...props}>
          {children}
        </select>
      )}

      {as === 'textarea' && <textarea className={inputClass} {...props} />}

      {as === 'input' && <input className={inputClass} {...props} />}
    </div>
  );
}