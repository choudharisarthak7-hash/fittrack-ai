from app.db.session import SessionLocal, engine, Base
from app.models.user import User
from app.core.security import hash_password

Base.metadata.create_all(bind=engine)
db = SessionLocal()

user = db.query(User).filter(User.email == "demo@fittrack.ai").first()
if user:
    user.hashed_password = hash_password("password123")
    db.commit()
    print("Updated demo user password successfully!")
else:
    demo_user = User(
        email="demo@fittrack.ai",
        hashed_password=hash_password("password123"),
        full_name="Alex Johnson",
        age=24,
        gender="Male",
        height=178.0,
        weight=74.5,
        fitness_goal="Muscle Building",
        xp=450,
        streak=5,
        water_ml=2250,
        sleep_hrs=7.5,
        calories_burned=480
    )
    db.add(demo_user)
    db.commit()
    print("Created demo user successfully!")

db.close()
