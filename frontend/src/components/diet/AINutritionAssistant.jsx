import React, { useState } from 'react';
import axios from 'axios';
import { Bot, Send, Sparkles, PlusCircle, Info } from 'lucide-react';
import { FoodImage } from './FoodImage';

const QUICK_PROMPTS = [
  'What should I eat after my workout?',
  'Explain nutrition values of Paneer Bhurji',
  'How is my water and fiber intake today?',
  'What meals are remaining today?',
  'Suggest high-protein Indian meals',
  "Replace today's breakfast",
  'Suggest vegetarian alternatives',
];

function renderFormattedReply(text) {
  if (!text) return null;
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="text-white font-extrabold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const AINutritionAssistant = ({ dashboard = null, onViewRecipe, onLogCustomFood }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      reply:
        'Hi! I am your FitTrack AI Nutrition Assistant. Ask me about your remaining daily targets, food nutritional breakdowns, post-workout meals, hydration, or Indian meal swaps.',
      suggested_foods: [],
    },
  ]);

  const askQuestion = async (text) => {
    const q = (text ?? question).trim();
    if (!q || loading) return;
    setMessages((prev) => [...prev, { role: 'user', reply: q }]);
    if (!text) setQuestion('');
    setLoading(true);
    try {
      const res = await axios.post('/api/diet/assistant', { question: q });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          reply: res.data.reply,
          suggested_foods: res.data.suggested_foods || [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          reply: 'Unable to reach the AI Nutrition engine right now. Please try again.',
          suggested_foods: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-card rounded-3xl p-5 md:p-6 border border-slate-800 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">AI Nutrition Assistant</h2>
            <p className="text-xs text-slate-400">Powered by your live profile, allergies, workout schedule & food catalog</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 bg-slate-900 px-3 py-1 rounded-full border border-slate-800">
          <Info className="w-3.5 h-3.5 text-cyan-400" /> Fitness guidance only (non-medical)
        </span>
      </div>

      {/* Quick Prompts & Live Context */}
      {dashboard && (
        <div className="rounded-2xl bg-slate-900/75 border border-slate-800 px-4 py-2.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span className="font-extrabold text-cyan-400 uppercase tracking-wider text-[10px]">Live Context:</span>
          <span>
            Remaining: <strong className="text-white">{dashboard.consumed?.remaining_calories ?? 0} kcal</strong>
          </span>
          <span>•</span>
          <span>
            Protein Left: <strong className="text-emerald-400">{Math.max(0, +((dashboard.targets?.protein_g || 0) - (dashboard.consumed?.protein_g || 0)).toFixed(1))}g</strong>
          </span>
          <span>•</span>
          <span>
            Fiber Left: <strong className="text-amber-300">{Math.max(0, +((dashboard.targets?.fiber_g || 0) - (dashboard.consumed?.fiber_g || 0)).toFixed(1))}g</strong>
          </span>
          <span>•</span>
          <span>
            Water: <strong className="text-blue-400">{dashboard.water?.water_ml ?? 0} / {dashboard.water?.water_target ?? 3000} ml</strong>
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => askQuestion(p)}
            className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-cyan-950/60 border border-slate-700 hover:border-cyan-600/60 text-xs font-semibold text-cyan-200 transition flex items-center gap-1.5"
          >
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>{p}</span>
          </button>
        ))}
      </div>

      {/* Conversation Feed */}
      <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-3xl rounded-2xl px-4 py-3 text-xs md:text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-cyan-600 text-white font-semibold'
                  : 'bg-slate-900/90 border border-slate-800 text-slate-200'
              }`}
            >
              {m.role === 'assistant' ? renderFormattedReply(m.reply) : m.reply}
            </div>

            {m.suggested_foods && m.suggested_foods.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 w-full max-w-3xl">
                {m.suggested_foods.map((f) => (
                  <div key={f.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex gap-3 items-center">
                    <FoodImage src={f.image_url} alt={f.name} dietType={f.diet_type} className="w-16 h-16 rounded-xl shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs font-extrabold text-white truncate">{f.name}</div>
                      <div className="text-[11px] text-cyan-300 font-bold">
                        {f.calories} kcal • P:{f.protein_g}g • ₹{f.estimated_cost_inr}
                      </div>
                      <div className="flex gap-2 pt-0.5">
                        <button
                          onClick={() => onViewRecipe?.(f)}
                          className="text-[10px] font-bold text-slate-300 hover:text-white underline"
                        >
                          Details
                        </button>
                        <button
                          onClick={() => onLogCustomFood?.(f)}
                          className="text-[10px] font-extrabold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-0.5"
                        >
                          <PlusCircle className="w-3 h-3" /> Log Today
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="text-xs text-cyan-400 font-bold animate-pulse">Analyzing your nutrition profile...</div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask your AI nutritionist (e.g., Suggest a veg Maharashtrian dinner)..."
          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-xs md:text-sm text-white focus:outline-none focus:border-cyan-500"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-extrabold text-xs flex items-center gap-2"
        >
          <Send className="w-4 h-4" />
          <span>Ask AI</span>
        </button>
      </form>
    </div>
  );
};
