import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Camera,
  Upload,
  ScanLine,
  Sparkles,
  Trash2,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Calculator,
  X,
  Info,
  RefreshCw,
} from 'lucide-react';
import { FoodImage } from '../components/diet/FoodImage';
import { ErrorBanner } from '../components/ui/StateViews';

const MEAL_SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export const FoodCamera = () => {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const [visionStatus, setVisionStatus] = useState(null);
  const [mealSlot, setMealSlot] = useState('Lunch');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [logging, setLogging] = useState(false);

  // Searchable food catalog for manual additions / corrections
  const [catalog, setCatalog] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddPicker, setShowAddPicker] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      axios.get('/api/nutrition/recognition-status').catch(() => ({ data: { configured: false } })),
      axios.get('/api/diet/foods').catch(() => ({ data: { foods: [] } })),
    ]).then(([statusRes, foodRes]) => {
      if (!active) return;
      setVisionStatus(statusRes.data);
      setCatalog(foodRes.data?.foods || []);
    });
    return () => {
      active = false;
      stopCamera();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError('');
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch (err) {
      setCameraError(
        'Camera access denied or unavailable. You can still upload a meal photo from your device below.'
      );
    }
  };

  const analyzeFile = async (file) => {
    if (!file) return;
    setError('');
    setSuccessMsg('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));

    const formData = new FormData();
    formData.append('file', file);
    formData.append('meal_slot', mealSlot);

    setAnalyzing(true);
    try {
      const res = await axios.post('/api/nutrition/recognize-food', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setAnalysisResult(res.data);
      const detected = (res.data?.detected_items || []).map((it, idx) => ({
        uid: `${Date.now()}-${idx}`,
        food_id: it.matched_db_food ? it.food_id : null,
        food_name: it.matched_db_food ? it.food_name : (it.detected_label || it.food_name),
        image_url: it.matched_db_food ? (it.image_url || '') : '',
        matched_db_food: Boolean(it.matched_db_food),
        base_serving_grams: it.base_serving_grams || it.quantity_grams || 100,
        quantity_grams: it.quantity_grams || 100,
        calories: it.calories || 0,
        protein_g: it.protein_g || 0,
        carbs_g: it.carbs_g || 0,
        fats_g: it.fats_g || 0,
        fiber_g: it.fiber_g || 0,
        confidence: it.confidence ?? null,
        uncertainty_pct: it.uncertainty_pct ?? 15,
        cooking_method_note: it.cooking_method_note || '',
        source: res.data?.recognition_mode === 'vision_ai' ? 'ai_camera' : 'manual',
        base_macros: {
          calories: it.calories || 0,
          protein_g: it.protein_g || 0,
          carbs_g: it.carbs_g || 0,
          fats_g: it.fats_g || 0,
          fiber_g: it.fiber_g || 0,
          grams: it.quantity_grams || 100,
        },
      }));
      setItems(detected);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to process meal image.');
    } finally {
      setAnalyzing(false);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          stopCamera();
          const file = new File([blob], 'captured-meal.jpg', { type: 'image/jpeg' });
          analyzeFile(file);
        }
      },
      'image/jpeg',
      0.88
    );
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      stopCamera();
      analyzeFile(file);
    }
    e.target.value = '';
  };

  const updateItemGrams = (uid, nextGramsRaw) => {
    const nextGrams = Math.max(5, Math.min(2000, Number(nextGramsRaw) || 0));
    setItems((prev) =>
      prev.map((item) => {
        if (item.uid !== uid) return item;
        const baseG = Math.max(1, item.base_macros.grams);
        const ratio = nextGrams / baseG;
        return {
          ...item,
          quantity_grams: nextGrams,
          calories: Math.round(item.base_macros.calories * ratio),
          protein_g: Number((item.base_macros.protein_g * ratio).toFixed(1)),
          carbs_g: Number((item.base_macros.carbs_g * ratio).toFixed(1)),
          fats_g: Number((item.base_macros.fats_g * ratio).toFixed(1)),
          fiber_g: Number((item.base_macros.fiber_g * ratio).toFixed(1)),
        };
      })
    );
  };

  const updateItemName = (uid, nextName) => {
    setItems((prev) => prev.map((it) => (it.uid === uid ? { ...it, food_name: nextName } : it)));
  };

  const removeItem = (uid) => {
    setItems((prev) => prev.filter((it) => it.uid !== uid));
  };

  const addCatalogFood = (food, overrideGrams = null) => {
    const baseG = Number(food.serving_grams || 100);
    const grams = overrideGrams || baseG;
    const ratio = grams / Math.max(1, baseG);
    setItems((prev) => [
      ...prev,
      {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        food_id: food.id,
        food_name: food.name,
        image_url: food.image_url || '',
        base_serving_grams: baseG,
        quantity_grams: grams,
        calories: Math.round(Number(food.calories || 0) * ratio),
        protein_g: Number((Number(food.protein_g || 0) * ratio).toFixed(1)),
        carbs_g: Number((Number(food.carbs_g || 0) * ratio).toFixed(1)),
        fats_g: Number((Number(food.fats_g || 0) * ratio).toFixed(1)),
        fiber_g: Number((Number(food.fiber_g || 0) * ratio).toFixed(1)),
        confidence: null,
        uncertainty_pct: 15,
        cooking_method_note: 'Selected from verified food catalog',
        source: 'manual',
        base_macros: {
          calories: Number(food.calories || 0),
          protein_g: Number(food.protein_g || 0),
          carbs_g: Number(food.carbs_g || 0),
          fats_g: Number(food.fats_g || 0),
          fiber_g: Number(food.fiber_g || 0),
          grams: baseG,
        },
      },
    ]);
    setShowAddPicker(false);
    setSearchQuery('');
  };

  const applyTemplate = (tpl) => {
    const mapped = (tpl.items || []).map((it, idx) => ({
      uid: `tpl-${Date.now()}-${idx}`,
      food_id: it.food_id,
      food_name: it.food_name,
      image_url: it.image_url || '',
      base_serving_grams: it.base_serving_grams || it.quantity_grams || 100,
      quantity_grams: it.quantity_grams || 100,
      calories: it.calories || 0,
      protein_g: it.protein_g || 0,
      carbs_g: it.carbs_g || 0,
      fats_g: it.fats_g || 0,
      fiber_g: it.fiber_g || 0,
      confidence: null,
      uncertainty_pct: 15,
      cooking_method_note: it.portion_description || 'User-selected starter template',
      source: 'manual',
      base_macros: {
        calories: it.calories || 0,
        protein_g: it.protein_g || 0,
        carbs_g: it.carbs_g || 0,
        fats_g: it.fats_g || 0,
        fiber_g: it.fiber_g || 0,
        grams: it.quantity_grams || 100,
      },
    }));
    setItems(mapped);
    setMealSlot(tpl.meal_slot || mealSlot);
    setSuccessMsg(`Loaded template "${tpl.name}". Adjust quantities below to match your plate.`);
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog.slice(0, 12);
    return catalog
      .filter((f) => f.name.toLowerCase().includes(q) || f.cuisine?.toLowerCase().includes(q))
      .slice(0, 16);
  }, [catalog, searchQuery]);

  const totals = useMemo(() => {
    return items.reduce(
      (acc, it) => ({
        calories: acc.calories + Number(it.calories || 0),
        protein_g: Number((acc.protein_g + Number(it.protein_g || 0)).toFixed(1)),
        carbs_g: Number((acc.carbs_g + Number(it.carbs_g || 0)).toFixed(1)),
        fats_g: Number((acc.fats_g + Number(it.fats_g || 0)).toFixed(1)),
        fiber_g: Number((acc.fiber_g + Number(it.fiber_g || 0)).toFixed(1)),
      }),
      { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0, fiber_g: 0 }
    );
  }, [items]);

  const sendToCalculator = () => {
    const payload = items.map((it) => ({
      food_id: it.food_id || null,
      food_name: it.food_name,
      image_url: it.image_url,
      quantity_grams: it.quantity_grams,
      meal_slot: mealSlot,
      source: it.source === 'ai_camera' ? 'ai_camera' : 'manual',
      custom_item: it.food_id
        ? null
        : {
            food_name: it.food_name,
            base_serving_grams: it.quantity_grams,
            calories: it.calories,
            protein_g: it.protein_g,
            carbs_g: it.carbs_g,
            fats_g: it.fats_g,
            fiber_g: it.fiber_g,
          },
    }));
    sessionStorage.setItem('fittrack_calc_import', JSON.stringify(payload));
    navigate('/nutrition-calculator', { state: { importedItems: payload, origin: 'food-camera' } });
  };

  const logDirectly = async () => {
    if (!items.length) return;
    setLogging(true);
    setError('');
    try {
      const payload = {
        source: items.some((i) => i.source === 'ai_camera') ? 'ai_camera' : 'manual',
        items: items.map((it) => ({
          food_id: it.food_id || undefined,
          quantity_grams: it.quantity_grams,
          meal_slot: mealSlot,
          source: it.source === 'ai_camera' ? 'ai_camera' : 'manual',
          notes: it.cooking_method_note || 'Logged via Food Camera',
          custom_item: it.food_id
            ? undefined
            : {
                food_name: it.food_name,
                base_serving_grams: it.quantity_grams,
                calories: it.calories,
                protein_g: it.protein_g,
                carbs_g: it.carbs_g,
                fats_g: it.fats_g,
                fiber_g: it.fiber_g,
              },
        })),
      };
      const res = await axios.post('/api/nutrition/log-meal', payload);
      setSuccessMsg(
        `Logged ${res.data.count} item(s) (~${res.data.logged_calories} kcal) into ${mealSlot} and synced with your Dashboard!`
      );
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to log meal items.');
    } finally {
      setLogging(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 ft-fade-in">
      {/* Header */}
      <div className="ft-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 mb-2">
            <ScanLine className="w-3.5 h-3.5" />
            <span>AI Food Camera</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 dark:text-white tracking-tight">
            Food Recognition & Portion Estimator
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Capture or upload a meal photo (Indian & international dishes), adjust portions, and send directly to the Nutrition Calculator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Meal slot"
            value={mealSlot}
            onChange={(e) => setMealSlot(e.target.value)}
            className="ft-input px-3 py-2 text-sm font-semibold"
          >
            {MEAL_SLOTS.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => navigate('/nutrition-calculator')}
            className="ft-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <Calculator className="w-4 h-4 text-teal-500" />
            <span>Nutrition Calc</span>
          </button>
        </div>
      </div>

      {/* Honest Provider Status Banner */}
      {visionStatus && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 text-sm ${
            visionStatus.configured
              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-700/60 text-amber-900 dark:text-amber-200'
          }`}
        >
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="font-bold">
              {visionStatus.configured
                ? `Live Vision AI Active: ${visionStatus.provider} (${visionStatus.model})`
                : 'Assisted Catalog Mode — No Vision AI API Key Configured'}
            </div>
            <p className="text-xs mt-0.5 opacity-90">
              {visionStatus.configured
                ? 'Uploaded photos are analyzed in memory and matched to our IFCT 2017 / USDA food database. Always verify estimated quantities before logging.'
                : visionStatus.note}
            </p>
          </div>
        </div>
      )}

      {/* Uncertainty Disclaimer */}
      <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
        <span>
          <strong>Nutrition Estimate Notice:</strong> Photo recognition cannot measure exact nutrition. Calories and macros depend on exact portion weight, cooking oil/ghee, sauces, and preparation methods. Review and edit every item before saving.
        </span>
      </div>

      <ErrorBanner message={error} />
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Capture / Upload */}
        <div className="lg:col-span-5 space-y-4">
          <div className="ft-card p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-teal-500" />
              <span>Capture or Upload Meal Photo</span>
            </h2>

            <div className="relative rounded-2xl overflow-hidden bg-navy-950 border border-slate-200 dark:border-slate-800 aspect-[4/3] flex items-center justify-center">
              {cameraActive ? (
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              ) : previewUrl ? (
                <img src={previewUrl} alt="Uploaded meal preview" className="w-full h-full object-cover" />
              ) : (
                <div className="text-center p-6 text-slate-400">
                  <ScanLine className="w-10 h-10 mx-auto mb-2 text-teal-400/70" />
                  <p className="text-sm font-semibold text-slate-200">Ready for your meal photo</p>
                  <p className="text-xs text-slate-400 mt-1">Supports JPEG, PNG, WebP up to 8 MB</p>
                </div>
              )}
              {analyzing && (
                <div className="absolute inset-0 bg-navy-950/75 backdrop-blur-sm flex flex-col items-center justify-center text-white">
                  <RefreshCw className="w-7 h-7 animate-spin text-teal-400 mb-2" />
                  <span className="text-sm font-bold">Analyzing meal photo...</span>
                </div>
              )}
            </div>
            <canvas ref={canvasRef} className="hidden" />

            {cameraError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{cameraError}</p>
            )}

            <div className="flex flex-wrap gap-2.5">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="flex-1 ft-btn-primary py-2.5 px-4 text-sm inline-flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span>Open Camera</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={capturePhoto}
                    className="flex-1 ft-btn-primary py-2.5 px-4 text-sm inline-flex items-center justify-center gap-2"
                  >
                    <ScanLine className="w-4 h-4" />
                    <span>Capture & Analyze</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="ft-btn-secondary py-2.5 px-3 text-sm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 ft-btn-secondary py-2.5 px-4 text-sm inline-flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4 text-purple-500" />
                <span>Upload Image</span>
              </button>
            </div>

            {analysisResult?.image_meta && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 space-y-1">
                <div>
                  Verified image: {analysisResult.image_meta.width}×{analysisResult.image_meta.height}{' '}
                  ({analysisResult.image_meta.original_format}) · Brightness {analysisResult.image_meta.mean_brightness}
                </div>
                {(analysisResult.image_meta.quality_notes || []).map((n, i) => (
                  <div key={i} className="text-amber-600 dark:text-amber-400">• {n}</div>
                ))}
              </div>
            )}
          </div>

          {/* Starter templates (honestly labeled as user-selected!) */}
          {(analysisResult?.quick_templates?.length > 0 || catalog.length > 0) && (
            <div className="ft-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Quick Starter Plates (User-Selected)
                </h3>
              </div>
              {analysisResult?.quick_templates?.length > 0 ? (
                <div className="space-y-2">
                  {analysisResult.quick_templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-teal-500/60 transition flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-navy-900 dark:text-white truncate">{tpl.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{tpl.items.length} editable items</p>
                      </div>
                      <Sparkles className="w-4 h-4 text-teal-500 shrink-0" />
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const names = [
                      ['Whole Wheat Chapati', 80],
                      ['Dal Tadka', 150],
                      ['Steamed White Rice', 150],
                      ['Fresh Cucumber Tomato Salad', 50],
                    ];
                    let found = 0;
                    names.forEach(([prefix, g]) => {
                      const match = catalog.find((f) => f.name.toLowerCase().startsWith(prefix.toLowerCase()));
                      if (match) {
                        addCatalogFood(match, g);
                        found++;
                      }
                    });
                    if (found > 0) {
                      setSuccessMsg('Loaded example Indian Thali plate (2 Chapatis, 150g Dal, 150g Rice, 50g Salad). Edit portions to match your meal.');
                    }
                  }}
                  className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-teal-500/60 transition flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold text-navy-900 dark:text-white">
                      Example: Classic Indian Thali
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      2 Chapatis (80g) · 150g Dal · 150g Rice · 50g Salad
                    </p>
                  </div>
                  <Plus className="w-4 h-4 text-teal-500 shrink-0" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Detected / Editable Items & Totals */}
        <div className="lg:col-span-7 space-y-4">
          <div className="ft-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-navy-900 dark:text-white">
                Confirmed Meal Items ({items.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddPicker((v) => !v)}
                className="ft-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-teal-500" />
                <span>Add / Correct from Catalog</span>
              </button>
            </div>

            {showAddPicker && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Indian or international foods (e.g., Chapati, Dal, Rice, Egg)..."
                    className="ft-input w-full pl-9 pr-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {filteredCatalog.map((food) => (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => addCatalogFood(food)}
                      className="flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-slate-700 hover:border-teal-500/60 text-left transition"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                        <FoodImage src={food.image_url} alt={food.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-navy-900 dark:text-white truncate">{food.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {Math.round(food.calories)} kcal · {food.serving_grams}g
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {items.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl bg-slate-50/60 dark:bg-slate-900/30 px-4">
                <p className="text-sm font-bold text-navy-900 dark:text-white">No meal items added yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  {analysisResult?.message ||
                    'Capture or upload a food photo, choose a starter plate, or click "Add / Correct from Catalog" to build your meal estimate.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.uid}
                    className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-center gap-3"
                  >
                    <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
                      {item.image_url ? (
                        <FoodImage src={item.image_url} alt={item.food_name} className="w-full h-full object-cover" />
                      ) : (
                        <ScanLine className="w-6 h-6 text-teal-500/80" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={item.food_name}
                          aria-label="Food item name"
                          onChange={(e) => updateItemName(item.uid, e.target.value)}
                          className="ft-input px-2.5 py-1 text-xs sm:text-sm font-bold flex-1 min-w-[140px]"
                        />
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={5}
                            max={2000}
                            value={item.quantity_grams}
                            aria-label={`Quantity in grams for ${item.food_name}`}
                            onChange={(e) => updateItemGrams(item.uid, e.target.value)}
                            className="ft-input w-20 px-2 py-1 text-xs font-bold text-right"
                          />
                          <span className="text-xs font-semibold text-slate-500">g</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.uid)}
                          aria-label={`Remove ${item.food_name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
                        <span className="text-navy-900 dark:text-white">{item.calories} kcal</span>
                        <span className="text-teal-600 dark:text-teal-400">P: {item.protein_g}g</span>
                        <span className="text-purple-600 dark:text-purple-400">C: {item.carbs_g}g</span>
                        <span className="text-amber-600 dark:text-amber-400">F: {item.fats_g}g</span>
                        <span className="text-slate-500 dark:text-slate-400">Fib: {item.fiber_g}g</span>
                        {item.confidence != null && (
                          <span className="px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300">
                            {Math.round(item.confidence * 100)}% conf · ±{item.uncertainty_pct}%
                          </span>
                        )}
                      </div>
                      {item.cooking_method_note && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">{item.cooking_method_note}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Totals & Action Bar */}
            {items.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Est. Calories</div>
                    <div className="text-base font-extrabold text-navy-900 dark:text-white">{totals.calories}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/40">
                    <div className="text-[10px] font-bold uppercase text-teal-600 dark:text-teal-400">Protein</div>
                    <div className="text-base font-extrabold text-teal-700 dark:text-teal-300">{totals.protein_g}g</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40">
                    <div className="text-[10px] font-bold uppercase text-purple-600 dark:text-purple-400">Carbs</div>
                    <div className="text-base font-extrabold text-purple-700 dark:text-purple-300">{totals.carbs_g}g</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                    <div className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">Fats</div>
                    <div className="text-base font-extrabold text-amber-700 dark:text-amber-300">{totals.fats_g}g</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 col-span-2 sm:col-span-1">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Fiber</div>
                    <div className="text-base font-extrabold text-navy-900 dark:text-white">{totals.fiber_g}g</div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={sendToCalculator}
                    className="flex-1 ft-btn-primary py-3 px-4 text-sm inline-flex items-center justify-center gap-2"
                  >
                    <Calculator className="w-4 h-4" />
                    <span>Send to Nutrition Calculator</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={logging}
                    onClick={logDirectly}
                    className="flex-1 ft-btn-secondary py-3 px-4 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>{logging ? 'Logging...' : `Log to ${mealSlot}`}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
