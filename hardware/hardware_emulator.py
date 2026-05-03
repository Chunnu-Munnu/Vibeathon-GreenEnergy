"""
CIVITAS Hardware Emulator
Mimics ESP32 + INA219 + Solar Panel output.
Streams smoother, faster readings to better match live hardware behavior.
"""

import random
import time

import requests

API_URL = "http://localhost:8000/api/readings"
WALLET = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
SEND_INTERVAL = 0.25
GRID_INJECTION_RATE = 0.02

print("CIVITAS Hardware Emulator Starting...")
print(f"  Target : {API_URL}")
print(f"  Wallet : {WALLET[:12]}...\n")

voltage_state = 0.58
current_state = 0.018

while True:
    target_voltage = random.uniform(0.42, 0.95)
    target_current = random.uniform(0.012, 0.055)

    # Smooth the signal so demos look more like real sensor drift
    # instead of large jumps between consecutive readings.
    voltage_state = round((voltage_state * 0.78) + (target_voltage * 0.22), 3)
    current_state = round((current_state * 0.74) + (target_current * 0.26), 4)
    p_watts = round(voltage_state * current_state, 5)
    label = "SOLAR"

    if random.random() < GRID_INJECTION_RATE:
        voltage_state = round(24.0 + random.uniform(-0.4, 0.8), 3)
        current_state = round(0.028 + random.uniform(-0.006, 0.010), 4)
        p_watts = round(voltage_state * current_state, 5)
        label = "GRID"

    payload = {
        "wallet_address": WALLET,
        "voltage": voltage_state,
        "current": current_state,
        "power": p_watts,
        "timestamp": time.time(),
    }

    print(
        f"{label:<5} | {voltage_state:.3f}V | {current_state * 1000:.1f}mA | "
        f"{p_watts * 1000:.2f}mW",
        end="",
    )

    try:
        res = requests.post(API_URL, json=payload, timeout=10)
        if res.status_code == 200:
            data = res.json()
            if data.get("is_anomaly"):
                print(" -> FLAGGED")
            else:
                print(" -> VERIFIED")
        else:
            print(f" -> HTTP {res.status_code}")
    except Exception as exc:
        print(f" -> ERROR {exc}")

    time.sleep(SEND_INTERVAL)
