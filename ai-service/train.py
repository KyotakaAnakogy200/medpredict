from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier

BASE_DIR = Path(__file__).resolve().parent
DATASET = BASE_DIR / "data" / "symptoms_dataset.csv"
MODEL_OUT = BASE_DIR / "models" / "rf_model.joblib"


def main():
    df = pd.read_csv(DATASET)
    feature_cols = [c for c in df.columns if c != "disease"]
    X = df[feature_cols].fillna(0).astype(int)
    y = df["disease"]

    model = RandomForestClassifier(
        n_estimators=400,
        random_state=42,
        class_weight="balanced_subsample",
    )
    model.fit(X, y)

    disease_profiles = (
        df.groupby("disease")[feature_cols]
        .mean(numeric_only=True)
        .to_dict(orient="index")
    )

    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "model": model,
            "feature_names": feature_cols,
            "symptom_index": {name: idx for idx, name in enumerate(feature_cols)},
            "classes": list(model.classes_),
            "disease_profiles": disease_profiles,
        },
        MODEL_OUT,
    )
    print(f"Model trained and saved to: {MODEL_OUT}")


if __name__ == "__main__":
    main()
