from fastapi import BackgroundTasks, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import datetime
import time
import uvicorn
from typing import List, Optional

from blockchain import log_on_chain
from config import DEFAULT_WALLET, IPFS_HASH
from database import Base, User, engine, get_db
from ml_model import detect_anomaly
from rewards import calculate_coin_delta
from schemas import ReadingCreate, ReadingSchema, UserCreate, UserSchema
from state import LIVE_STATE
from weather import get_weather, weather_anomaly_check

Base.metadata.create_all(bind=engine)

app = FastAPI(title="CIVITAS AI Backend", version="2.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _utc_iso(ts: Optional[float] = None) -> str:
    stamp = ts if ts is not None else time.time()
    return datetime.datetime.utcfromtimestamp(stamp).isoformat()


def _format_power(power: float) -> str:
    if power >= 1:
        return f"{power:.2f}W"
    return f"{power * 1000:.1f}mW"


def _is_hard_anomaly(reason: str) -> bool:
    return reason.startswith("Physics:")


def ensure_user(db: Session, wallet_address: str) -> User:
    user = db.query(User).filter(User.wallet_address == wallet_address).first()
    if user:
        return user

    user = User(
        wallet_address=wallet_address,
        name="Solar Node",
        green_coins=LIVE_STATE["metrics"]["balance"],
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user_balance(db: Session, wallet_address: str, balance: float):
    user = ensure_user(db, wallet_address)
    user.green_coins = balance
    db.commit()


async def process_reading(
    reading: ReadingCreate,
    background_tasks: BackgroundTasks,
    db: Session,
    source: str = "sensor",
) -> dict:
    started_at = time.time()
    timestamp = reading.timestamp or time.time()
    pending_soft_anomaly = False
    weather = await get_weather()
    LIVE_STATE["weather"] = weather

    ml_label, ml_reason = detect_anomaly(reading.voltage, reading.current, reading.power)
    is_anomaly = ml_label == -1
    reason = ml_reason or ""

    if source == "grid_injection_demo":
        is_anomaly = True
        reason = "Demo injection: grid/DC adapter voltage signature detected"
    elif not is_anomaly:
        suspicious, weather_reason = weather_anomaly_check(reading.power, weather)
        if suspicious:
            is_anomaly = True
            reason = weather_reason or ""

    # Require a few consecutive soft anomaly readings before flagging them.
    # This prevents brief light changes, sensor jitter, or frontend timing lag
    # from immediately showing as fraud, while still preserving instant
    # detection for impossible physics and explicit grid injection demos.
    if is_anomaly and source != "grid_injection_demo" and not _is_hard_anomaly(reason):
        last_reason = LIVE_STATE.get("last_soft_anomaly_reason", "")
        streak = LIVE_STATE.get("soft_anomaly_streak", 0)
        streak = streak + 1 if reason == last_reason else 1
        LIVE_STATE["soft_anomaly_streak"] = streak
        LIVE_STATE["last_soft_anomaly_reason"] = reason
        if streak < 3:
            is_anomaly = False
            pending_soft_anomaly = True
            reason = f"Pending confirmation ({streak}/3): transient pattern under review"
    else:
        LIVE_STATE["soft_anomaly_streak"] = 0
        LIVE_STATE["last_soft_anomaly_reason"] = ""

    coin_delta = 0.0 if pending_soft_anomaly else calculate_coin_delta(reading.power, is_anomaly, source)
    new_balance = round(max(0, LIVE_STATE["metrics"]["balance"] + coin_delta), 4)

    reading_id = LIVE_STATE["next_reading_id"]
    LIVE_STATE["next_reading_id"] += 1

    if is_anomaly:
        LIVE_STATE["metrics"]["anomalyCount"] += 1
    elif not pending_soft_anomaly:
        LIVE_STATE["metrics"]["verifiedCount"] += 1

    LIVE_STATE["metrics"].update(
        {
            "power": reading.power,
            "voltage": reading.voltage,
            "current": reading.current,
            "dailyYield": round(LIVE_STATE["metrics"]["dailyYield"] + reading.power / 3600, 6),
            "balance": new_balance,
            "lastCoinDelta": coin_delta,
        }
    )

    record = {
        "id": reading_id,
        "timestamp": timestamp,
        "t": int(timestamp),
        "time_iso": _utc_iso(timestamp),
        "power": reading.power,
        "voltage": reading.voltage,
        "current": reading.current,
        "wallet_address": reading.wallet_address,
        "is_anomaly": is_anomaly,
        "reason": reason,
        "source": source,
        "pending_review": pending_soft_anomaly,
        "coin_delta": coin_delta,
        "balance": new_balance,
        "ipfs_hash": IPFS_HASH,
        "blockchain_tx": None,
    }

    LIVE_STATE["history"].append(record)
    LIVE_STATE["history"] = LIVE_STATE["history"][-500:]

    if is_anomaly:
        LIVE_STATE["recent_anomalies"].append(record)
        LIVE_STATE["recent_anomalies"] = LIVE_STATE["recent_anomalies"][-50:]

    update_user_balance(db, reading.wallet_address, new_balance)

    def blockchain_task(row_id: int, wallet: str, power: float, valid: bool):
        tx_hash = log_on_chain(wallet, power, int(time.time()), IPFS_HASH, valid)
        if not tx_hash:
            return
        LIVE_STATE["latest_tx"] = tx_hash
        for row in LIVE_STATE["history"]:
            if row["id"] == row_id:
                row["blockchain_tx"] = tx_hash
                break

    background_tasks.add_task(
        blockchain_task,
        reading_id,
        reading.wallet_address,
        reading.power,
        not is_anomaly,
    )

    print(
        f"{'FRAUD' if is_anomaly else 'OK'} | "
        f"{reading.voltage:.3f}V {reading.current * 1000:.1f}mA {_format_power(reading.power)} | "
        f"{reason or 'clean'} | {(time.time() - started_at) * 1000:.0f}ms"
    )

    return {**record, "blockchain_tx": record["blockchain_tx"] or "PENDING"}


@app.get("/")
async def root():
    return {"status": "CIVITAS Backend Online", "timestamp": time.time()}


@app.post("/api/register", response_model=UserSchema)
def register_user(user: UserCreate, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.wallet_address == user.wallet_address).first()
    if db_user:
        return db_user

    new_user = User(**user.model_dump())
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user


@app.get("/api/dashboard/{wallet_address}")
async def get_dashboard(wallet_address: str):
    weather = await get_weather()
    LIVE_STATE["weather"] = weather
    return {
        "metrics": LIVE_STATE["metrics"],
        "is_active": True,
        "history": LIVE_STATE["history"][-60:],
        "recent_anomalies": LIVE_STATE["recent_anomalies"][-10:],
        "weather": weather,
        "latest_tx": LIVE_STATE["latest_tx"],
    }


@app.get("/api/live")
def get_live():
    return {
        "metrics": LIVE_STATE["metrics"],
        "history": LIVE_STATE["history"][-60:],
        "recent_anomalies": LIVE_STATE["recent_anomalies"][-10:],
        "weather": LIVE_STATE.get("weather", {}),
        "latest_tx": LIVE_STATE["latest_tx"],
        "soft_anomaly_streak": LIVE_STATE.get("soft_anomaly_streak", 0),
    }


@app.get("/api/weather")
async def weather_endpoint():
    return await get_weather()


@app.post("/api/readings", response_model=ReadingSchema)
async def create_reading(
    reading: ReadingCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    return await process_reading(reading, background_tasks, db)


@app.post("/api/inject/grid", response_model=ReadingSchema)
async def inject_grid_anomaly(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    wallet_address: str = DEFAULT_WALLET,
):
    reading = ReadingCreate(
        wallet_address=wallet_address,
        voltage=24.0,
        current=0.035,
        power=0.84,
        timestamp=time.time(),
    )
    return await process_reading(reading, background_tasks, db, source="grid_injection_demo")


@app.get("/api/readings/all")
def get_all_readings():
    return LIVE_STATE["history"][-100:]


@app.get("/api/admin/users", response_model=List[UserSchema])
def get_admin_users(db: Session = Depends(get_db)):
    return db.query(User).all()


@app.get("/api/admin/anomalies")
def get_admin_anomalies():
    return LIVE_STATE["recent_anomalies"]


@app.get("/api/leaderboard")
def get_leaderboard(db: Session = Depends(get_db)):
    return db.query(User).order_by(User.green_coins.desc()).limit(10).all()


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=False)
