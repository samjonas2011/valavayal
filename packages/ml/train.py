import json
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import FloatTensorType

df = pd.read_json("training_data.json")
print(f"rows: {len(df)}")

# NOTE: theta is intentionally NOT a feature — the model must infer dryness
# from indirect signals (neighbor moisture, trend, weather), not restate the rule.
FEATURES = [
    "neighbor_theta",
    "theta_trend",
    "days_since_rain",
    "field_capacity",
    "wilting_point",
    "soil_volume_m3",
    "npk_n",
    "npk_p",
    "npk_k",
    "et0_mm",
    "root_depth_mm",
]
TARGET = "will_be_dry_in_6h"

X = df[FEATURES].astype("float32")
y = df[TARGET].astype(int)

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

models = {
    "logreg": LogisticRegression(max_iter=1000),
    "rf": RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42),
}

best = None
best_name = None
best_f1 = -1

for name, model in models.items():
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    acc = accuracy_score(y_test, pred)
    prec = precision_score(y_test, pred, zero_division=0)
    rec = recall_score(y_test, pred, zero_division=0)
    f1 = f1_score(y_test, pred, zero_division=0)
    print(f"{name}: acc={acc:.3f} prec={prec:.3f} rec={rec:.3f} f1={f1:.3f}")
    if f1 > best_f1:
        best_f1 = f1
        best = model
        best_name = name

print(f"best: {best_name} (f1={best_f1:.3f})")

initial_type = [("float_input", FloatTensorType([None, len(FEATURES)]))]
onnx_model = convert_sklearn(
    best,
    initial_types=initial_type,
    options={id(best): {"zipmap": False}},
)
with open("model.onnx", "wb") as f:
    f.write(onnx_model.SerializeToString())
print("wrote model.onnx")

metrics = {
    "model": best_name,
    "f1": best_f1,
    "features": FEATURES,
    "target": TARGET,
    "rows": int(len(df)),
    "note": "theta excluded from features — model predicts from indirect signals",
}
with open("metrics.json", "w") as f:
    json.dump(metrics, f, indent=2)
print("wrote metrics.json")