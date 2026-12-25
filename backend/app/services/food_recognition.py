"""Honest AI Food Image Recognition Service.

Uses a real Vision AI API (Gemini or OpenAI) ONLY when an API key is explicitly configured
in environment variables (`GEMINI_API_KEY` / `GOOGLE_API_KEY` or `OPENAI_API_KEY`).

NEVER returns fabricated food detections when no vision provider is configured.
Instead, verifies the uploaded image with Pillow and returns an honest
`vision_unavailable_manual_assist` response with catalog matches and meal templates
so users can visually verify and edit their meal honestly.
"""

import base64
import io
import json
import re
from typing import Dict, List, Optional, Tuple
import httpx
from PIL import Image, ImageStat
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models.diet import FoodItem
from app.services.nutrition_calculator import compute_item_nutrition

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB


def get_vision_status() -> Dict:
    preferred = settings.FOOD_VISION_PROVIDER
    has_gemini = bool(settings.GEMINI_API_KEY)
    has_openai = bool(settings.OPENAI_API_KEY)

    if preferred == "openai" and has_openai:
        return {"configured": True, "provider": "openai", "model": settings.FOOD_VISION_MODEL or "gpt-4o-mini"}
    if preferred == "gemini" and has_gemini:
        return {"configured": True, "provider": "gemini", "model": settings.FOOD_VISION_MODEL or "gemini-3-flash-preview"}
    if has_gemini:
        return {"configured": True, "provider": "gemini", "model": settings.FOOD_VISION_MODEL or "gemini-3-flash-preview"}
    if has_openai:
        return {"configured": True, "provider": "openai", "model": settings.FOOD_VISION_MODEL or "gpt-4o-mini"}
    return {
        "configured": False,
        "provider": None,
        "model": None,
        "note": (
            "No Vision AI API key (GEMINI_API_KEY or OPENAI_API_KEY) is configured on the server. "
            "Assisted Catalog Mode is active: upload/capture your meal photo and confirm items manually "
            "using our centralized IFCT 2017 / USDA food database."
        ),
    }


def validate_and_prepare_image(image_bytes: bytes) -> Tuple[bytes, Dict]:
    if not image_bytes:
        raise ValueError("Image file is empty.")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Image exceeds the 8 MB limit.")
    try:
        img = Image.open(io.BytesIO(image_bytes))
        img.verify()
        img = Image.open(io.BytesIO(image_bytes))
    except Exception as exc:
        raise ValueError("Uploaded file is not a valid image (JPEG, PNG, or WebP).") from exc

    fmt = (img.format or "").upper()
    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise ValueError(f"Unsupported image format '{fmt}'. Please upload JPEG, PNG, or WebP.")

    rgb = img.convert("RGB")
    width, height = rgb.size
    stat = ImageStat.Stat(rgb.convert("L"))
    mean_brightness = round(stat.mean[0], 1)

    quality_notes = []
    if width < 320 or height < 240:
        quality_notes.append("Image resolution is low; portion estimation may have higher uncertainty.")
    if mean_brightness < 45:
        quality_notes.append("Photo appears dark; better lighting improves food identification.")
    elif mean_brightness > 225:
        quality_notes.append("Photo appears overexposed; check bright items carefully.")

    # Downscale for efficient API upload without storing user photos on disk
    max_dim = 1024
    if max(rgb.size) > max_dim:
        rgb.thumbnail((max_dim, max_dim))
    out = io.BytesIO()
    rgb.save(out, format="JPEG", quality=85)
    return out.getvalue(), {
        "original_format": fmt,
        "width": width,
        "height": height,
        "mean_brightness": mean_brightness,
        "quality_notes": quality_notes,
        "size_bytes": len(image_bytes),
    }


_MATCH_STOPWORDS = {
    "with", "and", "or", "in", "on", "of", "the", "for", "a", "an", "to", "by", "from",
    "fresh", "cooked", "steamed", "fried", "plain", "homemade", "home", "style", "indian",
    "maharashtrian", "classic", "traditional", "healthy", "light", "rich", "creamy", "spicy",
    "sweet", "hot", "cold", "dry", "soft", "crispy", "roasted", "boiled", "grilled", "baked",
    "mix", "mixed", "medium", "large", "small", "whole", "piece", "pieces", "slice", "slices",
    "bowl", "cup", "plate", "katori", "serving", "gravy", "sauce", "curry", "masala", "tadka",
    "garnished", "simmered", "topped", "side", "special", "deluxe", "regular",
}


def _meaningful_tokens(text: str) -> set:
    return {t for t in re.findall(r"[a-z]+", (text or "").lower()) if len(t) >= 3 and t not in _MATCH_STOPWORDS}


def _match_food_in_db(db_foods: List[FoodItem], label: str) -> Optional[FoodItem]:
    q = (label or "").strip().lower()
    if not q:
        return None
    # Common Indian & international aliases (only exact/full label matches)
    aliases = {
        "roti": "whole wheat chapati",
        "chapati": "whole wheat chapati",
        "chapatis": "whole wheat chapati",
        "phulka": "whole wheat chapati",
        "dal": "dal tadka",
        "daal": "dal tadka",
        "yellow dal": "dal tadka",
        "lentil": "dal tadka",
        "rice": "steamed white rice",
        "white rice": "steamed white rice",
        "chawal": "steamed white rice",
        "salad": "fresh cucumber tomato salad",
        "kachumber": "fresh cucumber tomato salad",
        "curd": "plain curd",
        "dahi": "plain curd",
        "yogurt": "plain curd",
        "idli": "idli with sambar",
        "egg": "boiled whole egg",
        "eggs": "boiled whole egg",
        "boiled egg": "boiled whole egg",
        "boiled eggs": "boiled whole egg",
        "chicken breast": "grilled chicken breast",
        "oats": "oatmeal",
        "oatmeal": "oatmeal",
        "banana": "banana",
        "poha": "kanda poha",
    }
    target = aliases.get(q, q)

    q_meaningful = _meaningful_tokens(target)
    if not q_meaningful:
        return None

    best_food = None
    best_score = 0.0
    for food in db_foods:
        name = (food.name or "").lower()
        # 1. Exact/strong substring match (only when label itself is specific, >= 4 chars)
        if len(target) >= 4 and (target in name or name in target):
            # Guard against matching a short generic word inside a very long dish name
            f_meaningful = _meaningful_tokens(name)
            coverage = len(q_meaningful & f_meaningful) / max(1, len(q_meaningful))
            if coverage >= 0.8 or target == name:
                score = 100.0 - abs(len(name) - len(target)) * 0.5
                if score > best_score:
                    best_score = score
                    best_food = food
            continue

        # 2. Meaningful token overlap (NO stop words like "with", "and", "fresh"!)
        f_meaningful = _meaningful_tokens(name)
        if not f_meaningful:
            continue
        common = q_meaningful & f_meaningful
        if not common:
            continue
        overlap_q = len(common) / len(q_meaningful)
        overlap_f = len(common) / len(f_meaningful)
        # Require at least 2 meaningful words in common OR very high coverage of a short name
        if len(common) >= 2 and overlap_q >= 0.5 and overlap_f >= 0.4:
            score = (overlap_q * 45.0) + (overlap_f * 45.0)
            if score > best_score:
                best_score = score
                best_food = food
        elif len(common) == 1 and overlap_q >= 0.9 and overlap_f >= 0.5:
            score = (overlap_q * 35.0) + (overlap_f * 35.0)
            if score > best_score:
                best_score = score
                best_food = food

    return best_food if best_score >= 55.0 else None


VISION_PROMPT = """Identify EVERY visible food item in this meal photo (Indian and international dishes).
Estimate realistic cooked portion weight in grams for each item.
Return STRICT JSON ONLY with this structure:
{
  "items": [
    {
      "food_name": "Whole Wheat Chapati",
      "estimated_grams": 80,
      "portion_description": "2 medium chapatis",
      "confidence": 0.85,
      "uncertainty_pct": 15,
      "cooking_method_note": "dry roasted tawa roti",
      "calories_estimate": 230,
      "protein_g_estimate": 7,
      "carbs_g_estimate": 42,
      "fats_g_estimate": 3.6,
      "fiber_g_estimate": 6
    }
  ],
  "overall_note": "Brief honest note on portion uncertainty, hidden oil/ghee, or obscured items."
}
Do NOT invent foods that are not clearly visible. If no food is visible, return {"items": [], "overall_note": "No food items clearly detected."}."""


def _parse_json_from_text(text: str) -> Dict:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?", "", cleaned).strip()
        cleaned = re.sub(r"```$", "", cleaned).strip()
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        raise ValueError("Vision provider returned non-JSON response.")
    return json.loads(match.group(0))


async def _call_gemini_vision(jpeg_bytes: bytes, model: str) -> Dict:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": VISION_PROMPT},
                    {
                        "inline_data": {
                            "mime_type": "image/jpeg",
                            "data": base64.b64encode(jpeg_bytes).decode("ascii"),
                        }
                    },
                ]
            }
        ],
        "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"},
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            url,
            headers={"x-goog-api-key": settings.GEMINI_API_KEY},
            json=payload,
        )
        resp.raise_for_status()
        data = resp.json()
    text = (
        data.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "")
    )
    return _parse_json_from_text(text)


async def _call_openai_vision(jpeg_bytes: bytes, model: str) -> Dict:
    url = "https://api.openai.com/v1/chat/completions"
    b64 = base64.b64encode(jpeg_bytes).decode("ascii")
    payload = {
        "model": model,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": VISION_PROMPT},
                    {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{b64}"}},
                ],
            }
        ],
    }
    headers = {"Authorization": f"Bearer {settings.OPENAI_API_KEY}"}
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
    text = data["choices"][0]["message"]["content"]
    return _parse_json_from_text(text)


def _get_quick_templates(db_foods: List[FoodItem]) -> List[Dict]:
    """Provide honest, user-selectable starter templates (never labeled as auto-detected)."""
    def find(prefix: str):
        for f in db_foods:
            if f.name.lower().startswith(prefix.lower()):
                return f
        return None

    thali_specs = [
        ("Whole Wheat Chapati", 80, "2 medium chapatis"),
        ("Dal Tadka", 150, "1 katori dal"),
        ("Steamed White Rice", 150, "1 bowl rice"),
        ("Fresh Cucumber Tomato Salad", 50, "1 small salad bowl"),
    ]
    thali_items = []
    for name, grams, desc in thali_specs:
        f = find(name)
        if f:
            calc = compute_item_nutrition(food=f, quantity_grams=grams, meal_slot="Lunch", source="manual")
            calc["portion_description"] = desc
            thali_items.append(calc)

    bf_specs = [
        ("Oatmeal", 200, "1 bowl cooked oats"),
        ("Banana", 118, "1 medium banana"),
        ("Boiled Whole Egg", 100, "2 boiled eggs"),
    ]
    bf_items = []
    for name, grams, desc in bf_specs:
        f = find(name)
        if f:
            calc = compute_item_nutrition(food=f, quantity_grams=grams, meal_slot="Breakfast", source="manual")
            calc["portion_description"] = desc
            bf_items.append(calc)

    templates = []
    if thali_items:
        templates.append({"id": "indian-thali", "name": "Classic Indian Thali (2 Chapati + Dal + Rice + Salad)", "meal_slot": "Lunch", "items": thali_items})
    if bf_items:
        templates.append({"id": "protein-breakfast", "name": "Balanced Breakfast (Oats + Banana + 2 Eggs)", "meal_slot": "Breakfast", "items": bf_items})
    return templates


async def recognize_meal_from_image(
    db: Session,
    image_bytes: bytes,
    meal_slot: str = "Lunch",
) -> Dict:
    jpeg_bytes, image_meta = validate_and_prepare_image(image_bytes)
    db_foods = db.query(FoodItem).order_by(FoodItem.name.asc()).all()
    status = get_vision_status()
    templates = _get_quick_templates(db_foods)

    base_disclaimer = (
        "Image-based nutrition values are always estimates. Actual calories and macros vary based on "
        "exact portion weight, added oil/ghee, ingredients, and cooking methods. Please review and adjust before logging."
    )

    if not status["configured"]:
        return {
            "recognition_mode": "vision_unavailable_manual_assist",
            "requires_api_key": True,
            "provider": None,
            "image_meta": image_meta,
            "detected_items": [],
            "message": (
                "Automatic image recognition requires a Vision AI API key (GEMINI_API_KEY or OPENAI_API_KEY) "
                "on the backend. No food items were fabricated. Use the verified food catalog or quick starter "
                "templates below to confirm the items in your photo."
            ),
            "disclaimer": base_disclaimer,
            "quick_templates": templates,
        }

    try:
        if status["provider"] == "gemini":
            parsed = await _call_gemini_vision(jpeg_bytes, status["model"])
        else:
            parsed = await _call_openai_vision(jpeg_bytes, status["model"])
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code if exc.response is not None else "error"
        return {
            "recognition_mode": "vision_provider_error",
            "requires_api_key": False,
            "provider": status["provider"],
            "image_meta": image_meta,
            "detected_items": [],
            "message": f"Vision provider ({status['provider']}) returned HTTP {code}. Please retry or add items manually from the catalog.",
            "disclaimer": base_disclaimer,
            "quick_templates": templates,
        }
    except Exception:
        return {
            "recognition_mode": "vision_provider_error",
            "requires_api_key": False,
            "provider": status["provider"],
            "image_meta": image_meta,
            "detected_items": [],
            "message": f"Vision provider ({status['provider']}) request failed. Please retry or add items manually from the catalog.",
            "disclaimer": base_disclaimer,
            "quick_templates": templates,
        }

    detected_items = []
    for raw in parsed.get("items", []) or []:
        label = str(raw.get("food_name") or "").strip()
        est_grams = float(raw.get("estimated_grams") or 100.0)
        matched = _match_food_in_db(db_foods, label)
        if matched:
            calc = compute_item_nutrition(
                food=matched,
                quantity_grams=est_grams,
                meal_slot=meal_slot,
                source="ai_camera",
            )
            calc["detected_label"] = label
            calc["matched_db_food"] = True
        else:
            calc = compute_item_nutrition(
                custom_item={
                    "food_name": label or "Detected Food Item",
                    "quantity_grams": est_grams,
                    "calories": raw.get("calories_estimate", 0),
                    "protein_g": raw.get("protein_g_estimate", 0),
                    "carbs_g": raw.get("carbs_g_estimate", 0),
                    "fats_g": raw.get("fats_g_estimate", 0),
                    "fiber_g": raw.get("fiber_g_estimate", 0),
                    "nutrition_source": f"{status['provider']} Vision Estimate (unmatched in DB)",
                },
                quantity_grams=est_grams,
                meal_slot=meal_slot,
                source="ai_camera",
            )
            calc["detected_label"] = label
            calc["matched_db_food"] = False

        calc["portion_description"] = raw.get("portion_description") or f"~{round(est_grams)}g"
        calc["confidence"] = round(max(0.0, min(1.0, float(raw.get("confidence", 0.65)))), 2)
        calc["uncertainty_pct"] = round(max(5.0, min(60.0, float(raw.get("uncertainty_pct", 20)))))
        calc["cooking_method_note"] = raw.get("cooking_method_note") or ""
        detected_items.append(calc)

    return {
        "recognition_mode": "vision_ai",
        "requires_api_key": False,
        "provider": status["provider"],
        "model": status["model"],
        "image_meta": image_meta,
        "detected_items": detected_items,
        "overall_note": parsed.get("overall_note") or "",
        "message": (
            f"Detected {len(detected_items)} item(s) using {status['provider']} ({status['model']}). "
            "Review quantities and cooking methods before logging."
        ),
        "disclaimer": base_disclaimer,
        "quick_templates": templates,
    }
