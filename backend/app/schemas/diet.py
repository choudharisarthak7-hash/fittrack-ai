from pydantic import BaseModel, Field
from typing import Optional, List


class DietPreferencesUpdate(BaseModel):
    fitness_goal: Optional[str] = None
    weight: Optional[float] = Field(None, gt=25, lt=350)
    target_weight: Optional[float] = Field(None, gt=25, lt=350)
    height: Optional[float] = Field(None, gt=80, lt=260)
    age: Optional[int] = Field(None, gt=10, lt=110)
    activity_level: Optional[str] = None
    diet_preference: Optional[str] = None
    allergies: Optional[List[str]] = None
    dietary_restrictions: Optional[str] = None
    workout_schedule: Optional[str] = None
    budget_level: Optional[str] = None
    preferred_cuisine: Optional[str] = None
    water_target: Optional[int] = Field(None, ge=1000, le=8000)


class PortionUpdate(BaseModel):
    portion_multiplier: float = Field(..., ge=0.25, le=4.0)


class MealReplaceConfirm(BaseModel):
    new_food_id: int
    portion_multiplier: Optional[float] = Field(1.0, ge=0.25, le=4.0)


class CustomMealLogCreate(BaseModel):
    food_id: int
    meal_slot: str = "Snack"
    portion_multiplier: float = Field(1.0, ge=0.25, le=4.0)
    date: Optional[str] = None


class WeekGenerateRequest(BaseModel):
    week_start_date: Optional[str] = None
    force_regenerate: bool = True


class AssistantQuery(BaseModel):
    question: str = Field(..., min_length=2, max_length=600)
    date: Optional[str] = None


class WeightLogCreate(BaseModel):
    weight_kg: float = Field(..., gt=25, lt=350)
    date: Optional[str] = None


class WaterTargetUpdate(BaseModel):
    water_target: int = Field(..., ge=1000, le=8000)


class GroceryToggleRequest(BaseModel):
    week_start_date: Optional[str] = None
    ingredient_key: str = Field(..., min_length=1, max_length=255)
    category: str = Field("Nuts, Seeds & Pantry", max_length=100)
    is_purchased: bool = True


class GroceryBulkClearRequest(BaseModel):
    week_start_date: Optional[str] = None


class QuickMealReminderCreate(BaseModel):
    title: str
    scheduled_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    meal_slot: str = "Lunch"
    repeat_days: List[str] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    language: str = "en"


class AdminFoodUpsert(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    category: str = "Lunch"
    cuisine: str = "Indian"
    diet_type: str = "Veg"
    goal_tags: List[str] = ["General Fitness"]
    meal_slot_tags: List[str] = ["Lunch"]
    serving_size: str = "1 serving"
    serving_grams: float = Field(200.0, gt=1, le=2000)
    calories: float = Field(..., ge=0, le=3000)
    protein_g: float = Field(..., ge=0, le=250)
    carbs_g: float = Field(..., ge=0, le=400)
    fats_g: float = Field(..., ge=0, le=200)
    fiber_g: float = Field(4.0, ge=0, le=100)
    estimated_cost_inr: float = Field(50.0, ge=0, le=5000)
    prep_time_min: int = Field(15, ge=0, le=240)
    ingredients: List[str] = []
    cooking_instructions: List[str] = []
    health_benefits: str = ""
    best_time: str = "Lunch"
    allergens: List[str] = []
    image_url: str = ""
    is_featured_suggestion: bool = True
    nutrition_source: str = "IFCT 2017 / USDA Standard Estimate"
