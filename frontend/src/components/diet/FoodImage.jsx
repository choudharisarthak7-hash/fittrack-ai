import React, { useState } from 'react';
import { Utensils } from 'lucide-react';

export const FoodImage = ({ src, alt, dietType = 'Veg', className = 'w-full h-44 object-cover' }) => {
  const [errored, setErrored] = useState(false);

  const badgeColor =
    dietType === 'Non-Veg'
      ? 'border-rose-500 text-rose-400 bg-rose-950/90'
      : dietType === 'Eggetarian'
      ? 'border-amber-500 text-amber-400 bg-amber-950/90'
      : 'border-emerald-500 text-emerald-400 bg-emerald-950/90';

  return (
    <div className={`relative overflow-hidden bg-slate-800 ${className}`}>
      {src && !errored ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setErrored(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-cyan-950 text-cyan-400 p-4">
          <Utensils className="w-8 h-8 mb-1 opacity-80" />
          <span className="text-[11px] font-bold text-slate-300 text-center line-clamp-2">{alt}</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent pointer-events-none" />
      <span
        className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold border backdrop-blur-sm ${badgeColor}`}
      >
        {dietType}
      </span>
    </div>
  );
};
