from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.db.session import engine, Base
from app.db.wearable_migrations import run_wearable_migrations

# Import models to ensure they are registered with SQLAlchemy Base
from app.models import user, workout, progress
from wearable_integration import models as wearable_models  # noqa: F401

# Create DB tables automatically and run safe additive column migrations
Base.metadata.create_all(bind=engine)
run_wearable_migrations(engine)

app = FastAPI(
    title="FitTrack AI Backend API",
    description="Advanced AI Fitness & Health Tracking Platform API",
    version="1.0.0"
)

# CORS configuration for Frontend Vite app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows Vite frontend at http://localhost:5173
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
from app.routers import auth, user as user_router, workouts, progress as progress_router, ai
from wearable_integration.routes import device_routes, sync_routes, health_routes, provider_routes, compat_routes

app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(user_router.router, prefix=settings.API_V1_STR)
app.include_router(workouts.router, prefix=settings.API_V1_STR)
app.include_router(progress_router.router, prefix=settings.API_V1_STR)
app.include_router(ai.router, prefix=settings.API_V1_STR)

# Mount Universal Wearable Integration (UWI) under /api/v1 AND /api/wearables compatibility routes
app.include_router(device_routes.router, prefix="/api/v1")
app.include_router(sync_routes.router, prefix="/api/v1")
app.include_router(health_routes.router, prefix="/api/v1")
app.include_router(provider_routes.router, prefix="/api/v1")
app.include_router(compat_routes.router, prefix=settings.API_V1_STR)

@app.get("/")
def root():
    return {
        "status": "online",
        "message": "Welcome to FitTrack AI API",
        "version": "1.0.0"
    }

@app.get("/api/health")
def health_check():
    return {"status": "healthy"}
