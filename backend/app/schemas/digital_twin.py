import re
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

_HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

AvatarGender = Literal["male", "female"]
BodyType = Literal["lean", "athletic", "muscular"]
CameraView = Literal["front", "back", "left", "right"]

MEASUREMENT_FIELDS = (
    "height_cm",
    "weight_kg",
    "chest_cm",
    "waist_cm",
    "hip_cm",
    "arm_cm",
    "thigh_cm",
    "shoulder_cm",
)


def _validate_iso_date(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not _DATE_RE.match(cleaned):
        raise ValueError("measured_date must use YYYY-MM-DD format")
    try:
        datetime.strptime(cleaned, "%Y-%m-%d")
    except ValueError as exc:
        raise ValueError("measured_date is not a valid calendar date") from exc
    return cleaned


class DigitalTwinPreferencesUpdate(BaseModel):
    avatar_gender: Optional[AvatarGender] = None
    body_type: Optional[BodyType] = None
    skin_tone: Optional[str] = None
    outfit_color: Optional[str] = None
    preferred_view: Optional[CameraView] = None
    show_muscle_highlights: Optional[bool] = None

    @field_validator("skin_tone")
    @classmethod
    def check_skin_tone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip().lower()
        if not _HEX_COLOR_RE.match(cleaned):
            raise ValueError("skin_tone must be a valid #RRGGBB hex color")
        return cleaned

    @field_validator("outfit_color")
    @classmethod
    def check_outfit_color(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip().lower()
        if cleaned == "":
            return ""
        if not _HEX_COLOR_RE.match(cleaned):
            raise ValueError("outfit_color must be a valid #RRGGBB hex color or empty string")
        return cleaned


class DigitalTwinPreferencesOut(BaseModel):
    avatar_gender: AvatarGender
    body_type: BodyType
    skin_tone: str
    outfit_color: str
    preferred_view: CameraView
    show_muscle_highlights: bool
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class BodyMeasurementCreate(BaseModel):
    measured_date: Optional[str] = None
    height_cm: Optional[float] = Field(default=None, ge=80.0, le=250.0)
    weight_kg: Optional[float] = Field(default=None, ge=20.0, le=350.0)
    chest_cm: Optional[float] = Field(default=None, ge=40.0, le=200.0)
    waist_cm: Optional[float] = Field(default=None, ge=35.0, le=200.0)
    hip_cm: Optional[float] = Field(default=None, ge=45.0, le=220.0)
    arm_cm: Optional[float] = Field(default=None, ge=12.0, le=80.0)
    thigh_cm: Optional[float] = Field(default=None, ge=20.0, le=120.0)
    shoulder_cm: Optional[float] = Field(default=None, ge=25.0, le=180.0)
    notes: Optional[str] = Field(default="", max_length=500)

    @field_validator("measured_date")
    @classmethod
    def check_date(cls, v: Optional[str]) -> Optional[str]:
        return _validate_iso_date(v)

    @model_validator(mode="after")
    def require_at_least_one_value(self):
        if all(getattr(self, field) is None for field in MEASUREMENT_FIELDS):
            raise ValueError("Provide at least one body measurement value")
        return self


class BodyMeasurementUpdate(BaseModel):
    measured_date: Optional[str] = None
    height_cm: Optional[float] = Field(default=None, ge=80.0, le=250.0)
    weight_kg: Optional[float] = Field(default=None, ge=20.0, le=350.0)
    chest_cm: Optional[float] = Field(default=None, ge=40.0, le=200.0)
    waist_cm: Optional[float] = Field(default=None, ge=35.0, le=200.0)
    hip_cm: Optional[float] = Field(default=None, ge=45.0, le=220.0)
    arm_cm: Optional[float] = Field(default=None, ge=12.0, le=80.0)
    thigh_cm: Optional[float] = Field(default=None, ge=20.0, le=120.0)
    shoulder_cm: Optional[float] = Field(default=None, ge=25.0, le=180.0)
    notes: Optional[str] = Field(default=None, max_length=500)

    @field_validator("measured_date")
    @classmethod
    def check_date(cls, v: Optional[str]) -> Optional[str]:
        return _validate_iso_date(v)


class BodyMeasurementOut(BaseModel):
    id: int
    measured_date: str
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    chest_cm: Optional[float] = None
    waist_cm: Optional[float] = None
    hip_cm: Optional[float] = None
    arm_cm: Optional[float] = None
    thigh_cm: Optional[float] = None
    shoulder_cm: Optional[float] = None
    notes: Optional[str] = ""
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class MuscleSummaryOut(BaseModel):
    id: str
    name: str
    region: str
    camera_view: CameraView
    description: str
    sessions_count: int
    valid_reps: int
    invalid_reps: int
    incomplete_reps: int
    primary_hits: int
    secondary_hits: int
    avg_form_score: Optional[float] = None
    last_trained_at: Optional[str] = None
    related_exercises: List[str]
    primary_exercises: List[str]
    secondary_exercises: List[str]


class MuscleDetailOut(MuscleSummaryOut):
    window_days: int
    history: List[Dict[str, Any]]
    disclaimer: str


class DigitalTwinDashboardOut(BaseModel):
    window_days: int
    preferences: DigitalTwinPreferencesOut
    profile_snapshot: Dict[str, Any]
    bmi: Dict[str, Any]
    latest_measurements: Optional[BodyMeasurementOut] = None
    previous_measurements: Optional[BodyMeasurementOut] = None
    measurement_deltas: Dict[str, Optional[float]]
    measurement_history: List[BodyMeasurementOut]
    weight_history: List[Dict[str, Any]]
    proportion_scales: Optional[Dict[str, float]] = None
    proportion_scale_basis: str
    muscles: List[MuscleSummaryOut]
    consistency: Dict[str, Any]
    disclaimers: List[str]
