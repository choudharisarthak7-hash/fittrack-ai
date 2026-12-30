from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, JSON
from datetime import datetime, timezone
from app.db.session import Base


def _utcnow_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class FoodItem(Base):
    __tablename__ = "food_items"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, index=True)
    category = Column(String, nullable=False, index=True)  # Breakfast, Lunch, Snack, Dinner, Pre-Workout, Post-Workout
    cuisine = Column(String, nullable=False, default="Indian")  # Maharashtrian, Indian, Global
    diet_type = Column(String, nullable=False, default="Veg")  # Veg, Non-Veg, Eggetarian, Vegan

    goal_tags = Column(JSON, nullable=False, default=list)
    meal_slot_tags = Column(JSON, nullable=False, default=list)

    serving_size = Column(String, nullable=False, default="1 serving")
    serving_grams = Column(Float, nullable=False, default=200.0)

    calories = Column(Float, nullable=False)
    protein_g = Column(Float, nullable=False)
    carbs_g = Column(Float, nullable=False)
    fats_g = Column(Float, nullable=False)
    fiber_g = Column(Float, nullable=False, default=4.0)
    # Estimated micronutrients per serving (IFCT 2017 / USDA estimates)
    sugar_g = Column(Float, nullable=False, default=2.0)
    sodium_mg = Column(Float, nullable=False, default=180.0)
    potassium_mg = Column(Float, nullable=False, default=260.0)
    calcium_mg = Column(Float, nullable=False, default=50.0)
    iron_mg = Column(Float, nullable=False, default=1.4)
    vitamin_c_mg = Column(Float, nullable=False, default=4.0)
    vitamin_d_mcg = Column(Float, nullable=False, default=0.3)
    vitamin_a_mcg = Column(Float, nullable=False, default=45.0)

    estimated_cost_inr = Column(Float, nullable=False, default=50.0)
    prep_time_min = Column(Integer, nullable=False, default=15)

    ingredients = Column(JSON, nullable=False, default=list)
    cooking_instructions = Column(JSON, nullable=False, default=list)
    health_benefits = Column(Text, nullable=False, default="")
    best_time = Column(String, nullable=False, default="Anytime")
    allergens = Column(JSON, nullable=False, default=list)

    image_url = Column(String, nullable=False, default="")
    is_estimated = Column(Boolean, default=True)
    nutrition_source = Column(String, default="IFCT 2017 / USDA Standard Estimate")
    is_featured_suggestion = Column(Boolean, default=True)

    created_at = Column(DateTime, default=_utcnow_naive)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)


class WeeklyDietPlan(Base):
    __tablename__ = "weekly_diet_plans"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    week_start_date = Column(String, nullable=False, index=True)  # YYYY-MM-DD (Monday)
    fitness_goal = Column(String, nullable=False)
    diet_preference = Column(String, nullable=False, default="Both")

    daily_calorie_target = Column(Integer, nullable=False)
    protein_target_g = Column(Integer, nullable=False)
    carbs_target_g = Column(Integer, nullable=False)
    fats_target_g = Column(Integer, nullable=False)
    water_target_ml = Column(Integer, nullable=False, default=3000)

    strategy_summary = Column(Text, default="")
    created_at = Column(DateTime, default=_utcnow_naive)


class PlannedMeal(Base):
    __tablename__ = "planned_meals"

    id = Column(Integer, primary_key=True, index=True)
    plan_id = Column(Integer, ForeignKey("weekly_diet_plans.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    date = Column(String, nullable=False, index=True)  # YYYY-MM-DD
    day_of_week = Column(String, nullable=False)  # Mon..Sun
    meal_slot = Column(String, nullable=False)  # Breakfast, Lunch, Pre-Workout, Snacks, Dinner
    food_id = Column(Integer, ForeignKey("food_items.id"), nullable=False)

    portion_multiplier = Column(Float, nullable=False, default=1.0)
    status = Column(String, nullable=False, default="planned")  # planned, eaten, skipped
    eaten_at = Column(DateTime, nullable=True)
    notes = Column(Text, default="")


class MealConsumptionLog(Base):
    __tablename__ = "meal_consumption_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    food_id = Column(Integer, ForeignKey("food_items.id"), nullable=True)
    planned_meal_id = Column(Integer, nullable=True)
    food_name = Column(String, nullable=False)
    meal_slot = Column(String, nullable=False, default="Snack")
    date = Column(String, nullable=False, index=True)  # YYYY-MM-DD

    portion_multiplier = Column(Float, nullable=False, default=1.0)
    quantity_grams = Column(Float, nullable=True)
    calories = Column(Float, nullable=False)
    protein_g = Column(Float, nullable=False)
    carbs_g = Column(Float, nullable=False)
    fats_g = Column(Float, nullable=False)
    fiber_g = Column(Float, nullable=False, default=0.0)
    sugar_g = Column(Float, nullable=False, default=0.0)
    sodium_mg = Column(Float, nullable=False, default=0.0)
    potassium_mg = Column(Float, nullable=False, default=0.0)
    calcium_mg = Column(Float, nullable=False, default=0.0)
    iron_mg = Column(Float, nullable=False, default=0.0)
    vitamin_c_mg = Column(Float, nullable=False, default=0.0)
    vitamin_d_mcg = Column(Float, nullable=False, default=0.0)
    vitamin_a_mcg = Column(Float, nullable=False, default=0.0)
    estimated_cost_inr = Column(Float, nullable=False, default=0.0)
    source = Column(String(32), nullable=False, default="manual")  # planned | manual | ai_camera | basket
    notes = Column(String(255), nullable=True)

    logged_at = Column(DateTime, default=_utcnow_naive)


class FavoriteMeal(Base):
    __tablename__ = "favorite_meals"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    food_id = Column(Integer, ForeignKey("food_items.id", ondelete="CASCADE"), index=True, nullable=False)
    created_at = Column(DateTime, default=_utcnow_naive)


class WaterLog(Base):
    __tablename__ = "water_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    date = Column(String, nullable=False, index=True)  # YYYY-MM-DD
    amount_ml = Column(Integer, nullable=False)
    logged_at = Column(DateTime, default=_utcnow_naive)


class WeightLog(Base):
    __tablename__ = "weight_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    date = Column(String, nullable=False, index=True)  # YYYY-MM-DD
    weight_kg = Column(Float, nullable=False)
    logged_at = Column(DateTime, default=_utcnow_naive)


class GroceryCheckItem(Base):
    __tablename__ = "grocery_check_items"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    week_start_date = Column(String, nullable=False, index=True)  # YYYY-MM-DD
    ingredient_key = Column(String, nullable=False, index=True)
    category = Column(String, nullable=False, default="Nuts, Seeds & Pantry")
    is_purchased = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)
