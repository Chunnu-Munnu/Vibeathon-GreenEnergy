def calculate_coin_delta(power: float, is_anomaly: bool, source: str) -> float:
    if is_anomaly:
        return -0.25 if source == "grid_injection_demo" else -0.10

    generation_bonus = min(power * 0.04, 0.02)
    return round(0.005 + generation_bonus, 4)
