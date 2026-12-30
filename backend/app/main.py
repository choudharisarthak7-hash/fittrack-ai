import os
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.db.session import engine, Base, SessionLocal

# Import models to ensure they are registered with SQLAlchemy Base
from app.models import user, workout, progress, reminder, diet, rep_replay, wearable, digital_twin
from app.services.reminder_engine import reconcile_all_reminders_on_startup, process_due_reminders
from app.services.food_catalog import ensure_schema_upgrades, seed_food_catalog
from app.services.workout_catalog import seed_workout_catalog
from app.services.hybrid_transport import ensure_wearable_transport_upgrades
from app.services.bt_rfcomm_receiver import bt_receiver
from app.services.ble_gatt_server import ble_gatt_receiver
from app.services.digital_twin_service import ensure_digital_twin_schema

# Create new tables first, then safely upgrade existing SQLite columns if migrating an older DB
Base.metadata.create_all(bind=engine)
ensure_schema_upgrades(engine)
ensure_wearable_transport_upgrades(engine)
ensure_digital_twin_schema(engine)

_startup_db = SessionLocal()
try:
    seed_food_catalog(_startup_db)
    seed_workout_catalog(_startup_db)
finally:
    _startup_db.close()


async def _reminder_scheduler_loop():
    while True:
        try:
            db = SessionLocal()
            try:
                process_due_reminders(db)
            finally:
                db.close()
        except Exception as exc:
            print("Reminder scheduler loop warning:", exc)
        await asyncio.sleep(15)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = SessionLocal()
    try:
        reconcile_all_reminders_on_startup(db)
    finally:
        db.close()

    scheduler_task = asyncio.create_task(_reminder_scheduler_loop())
    if os.getenv("BT_RECEIVER_ENABLED", "").strip().lower() in ("1", "true", "yes"):
        try:
            bt_receiver.start()
        except Exception as exc:
            print("Bluetooth RFCOMM receiver startup warning:", exc)
    if os.getenv("BLE_GATT_ENABLED", "").strip().lower() in ("1", "true", "yes"):
        try:
            ble_gatt_receiver.start()
        except Exception as exc:
            print("BLE GATT receiver startup warning:", exc)
    try:
        yield
    finally:
        ble_gatt_receiver.stop()
        bt_receiver.stop()
        scheduler_task.cancel()
        try:
            await scheduler_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="FitTrack AI Backend API",
    description="Advanced AI Fitness & Health Tracking Platform API",
    version="1.0.0",
    lifespan=lifespan,
)

# Explicit origins are required when credentialed requests are enabled.
_default_origins = "http://localhost:5173,http://127.0.0.1:5173"
_allowed_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", _default_origins).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-FitTrack-Transport"],
)

# Include Routers
from app.routers import (
    auth,
    user as user_router,
    workouts,
    progress as progress_router,
    ai,
    reminders,
    diet as diet_router,
    rep_replay as rep_replay_router,
    wearable as wearable_router,
    wearable_v1 as wearable_v1_router,
    nutrition as nutrition_router,
    digital_twin as digital_twin_router,
)

app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(user_router.router, prefix=settings.API_V1_STR)
app.include_router(workouts.router, prefix=settings.API_V1_STR)
app.include_router(progress_router.router, prefix=settings.API_V1_STR)
app.include_router(ai.router, prefix=settings.API_V1_STR)
app.include_router(reminders.router, prefix=settings.API_V1_STR)
app.include_router(diet_router.router, prefix=settings.API_V1_STR)
app.include_router(rep_replay_router.router, prefix=settings.API_V1_STR)
app.include_router(wearable_router.router, prefix=settings.API_V1_STR)
app.include_router(wearable_v1_router.router, prefix="/api/v1")
app.include_router(nutrition_router.router, prefix=settings.API_V1_STR)
app.include_router(digital_twin_router.router, prefix=settings.API_V1_STR)

_uploads_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "uploads"))
os.makedirs(os.path.join(_uploads_dir, "foods"), exist_ok=True)
os.makedirs(os.path.join(_uploads_dir, "exercises"), exist_ok=True)
app.mount("/uploads", StaticFiles(directory=_uploads_dir), name="uploads")


@app.get("/")
def root():
    return {
        "status": "online",
        "message": "Welcome to FitTrack AI API",
        "version": "1.0.0",
    }


@app.get("/api/health")
def health_check():
    return {"status": "healthy"}
