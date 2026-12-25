from sqlalchemy import text
from sqlalchemy.engine import Engine


def run_wearable_migrations(engine: Engine) -> None:
    """
    Idempotently add wearable source-attribution columns to existing daily_logs table
    without dropping or modifying any existing user records.
    Wearable tables themselves are created via Base.metadata.create_all(bind=engine).
    """
    with engine.begin() as conn:
        result = conn.execute(text("PRAGMA table_info(daily_logs)"))
        existing_cols = {row[1] for row in result.fetchall()}

        columns_to_add = [
            ("sleep_source", "VARCHAR DEFAULT 'manual'"),
            ("calories_source", "VARCHAR DEFAULT 'manual'"),
            ("wearable_sleep_hrs", "FLOAT DEFAULT 0.0"),
            ("wearable_active_calories", "INTEGER DEFAULT 0"),
            ("steps", "INTEGER DEFAULT 0"),
            ("steps_source", "VARCHAR"),
        ]

        for col_name, col_type in columns_to_add:
            if col_name not in existing_cols:
                conn.execute(text(f"ALTER TABLE daily_logs ADD COLUMN {col_name} {col_type}"))
