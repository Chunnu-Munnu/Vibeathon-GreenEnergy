from sklearn.ensemble import IsolationForest
import threading
import time

_training_buffer = []
_lock = threading.Lock()


class CIVITASML:
    def __init__(self):
        self.anomaly_detector = IsolationForest(
            n_estimators=120,
            contamination=0.01,
            random_state=42,
        )
        self.anomaly_trained = False
        self._start_retrain_loop()

    # These bounds allow normal bright-light demos from small 5V panels,
    # while still catching obvious grid/DC-adapter injection.
    VOLTAGE_MAX = 7.0
    CURRENT_MAX = 0.75
    POWER_MAX = 5.0
    POWER_MISMATCH_RATIO = 0.35

    ML_MIN_SAMPLES = 120
    ML_DECISION_THRESHOLD = -0.08

    def _physics_check(self, voltage, current, power):
        if voltage < 0 or current < 0 or power < 0:
            return -1, "Physics: negative sensor value"

        expected_power = voltage * current
        mismatch = abs(expected_power - power)
        tolerance = max(0.02, expected_power * self.POWER_MISMATCH_RATIO)

        if voltage > self.VOLTAGE_MAX:
            return -1, f"Physics: voltage {voltage:.2f}V is above the calibrated solar limit ({self.VOLTAGE_MAX:.1f}V)"
        if current > self.CURRENT_MAX:
            return -1, f"Physics: current {current * 1000:.1f}mA is above the calibrated solar limit"
        if power > self.POWER_MAX:
            return -1, f"Physics: power {power:.2f}W is above the calibrated solar limit"
        if expected_power > 0.02 and mismatch > tolerance:
            return -1, "Physics: reported power does not match voltage x current"

        return 1, None

    def detect_anomaly(self, voltage, current, power):
        """Returns (label, reason). label=-1 means anomaly."""
        label, reason = self._physics_check(voltage, current, power)
        if label == -1:
            return -1, reason

        if self.anomaly_trained and len(_training_buffer) >= self.ML_MIN_SAMPLES:
            features = [[voltage, current, power]]
            pred = self.anomaly_detector.predict(features)[0]
            decision = self.anomaly_detector.decision_function(features)[0]
            if pred == -1 and decision < self.ML_DECISION_THRESHOLD:
                return -1, f"ML Isolation Forest: strong outlier score {decision:.3f}"

        with _lock:
            _training_buffer.append([voltage, current, power])
            if len(_training_buffer) > 5000:
                _training_buffer.pop(0)

        return 1, None

    def _retrain(self):
        while True:
            time.sleep(30)
            with _lock:
                buf = list(_training_buffer)
            if len(buf) >= self.ML_MIN_SAMPLES:
                try:
                    self.anomaly_detector.fit(buf)
                    self.anomaly_trained = True
                    print(f"ML model retrained on {len(buf)} clean samples")
                except Exception as exc:
                    print(f"Retrain error: {exc}")

    def _start_retrain_loop(self):
        thread = threading.Thread(target=self._retrain, daemon=True)
        thread.start()


ml_service = CIVITASML()


def detect_anomaly(voltage, current, power):
    return ml_service.detect_anomaly(voltage, current, power)
