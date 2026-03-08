from __future__ import annotations

import re
import unicodedata
from difflib import get_close_matches
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from flask import Flask, jsonify, request

app = Flask(__name__)
MODEL_PATH = Path(__file__).resolve().parent / "models" / "rf_model.joblib"

model_bundle = joblib.load(MODEL_PATH) if MODEL_PATH.exists() else None

SYMPTOM_SYNONYMS: dict[str, set[str]] = {
    "fever": {
        "fever", "fievre", "forte fievre", "temperature", "temperature elevee", "hyperthermie", "frissons", "sueurs nocturnes", "malaise general"
    },
    "cough": {
        "cough", "toux", "toux seche", "toux grasse", "expectoration", "hemoptysie", "congestion thoracique"
    },
    "sore_throat": {
        "sore_throat", "sore throat", "mal de gorge", "angine", "odynophagie", "rhinorrhee", "nez bouche", "eternuements", "dysphonie", "otalgie", "epistaxis"
    },
    "fatigue": {
        "fatigue", "fatigue intense", "asthenie", "epuisement", "perte d appetit", "perte de poids", "somnolence", "insomnie", "deshydratation"
    },
    "headache": {
        "headache", "maux de tete", "cephalee", "cephalees", "migraine", "photophobie", "vertiges", "vertiges rotatoires", "confusion"
    },
    "body_ache": {
        "body_ache", "body ache", "courbatures", "douleurs musculaires", "myalgies", "douleurs diffuses", "arthralgies", "lombalgie", "cervicalgie", "crampes musculaires", "faiblesse musculaire", "raideur matinale"
    },
    "short_breath": {
        "short_breath", "short breath", "essoufflement", "dyspnee", "dyspnee d effort", "essoufflement a l effort", "respiration sifflante", "oppression thoracique", "polypnee", "apnee nocturne", "dyspnee paroxystique nocturne", "douleur thoracique ventilatoire"
    },
    "loss_smell": {
        "loss_smell", "loss smell", "perte d odorat", "perte odorat", "anosmie", "dysgueusie"
    },
    "nausea": {
        "nausea", "nausee", "naussee", "nausees", "vomissement", "vomissements", "douleur abdominale", "douleur abdominale diffuse", "douleur epigastrique", "brulures gastriques", "ballonnements", "flatulences"
    },
    "diarrhea": {
        "diarrhea", "diarrhee", "selles liquides", "gastro enterite", "gastroenterite"
    },
}
LEGAL_NOTICE = "Outil d aide a la decision: ce resultat ne remplace pas un avis medical."


def _normalize_text(value: str) -> str:
    clean = unicodedata.normalize("NFKD", value or "")
    clean = clean.encode("ascii", "ignore").decode("ascii")
    clean = clean.lower()
    clean = re.sub(r"[^a-z0-9_ ]+", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def _build_alias_lookup(feature_names: list[str]) -> dict[str, str]:
    lookup: dict[str, str] = {}
    for feature in feature_names:
        canonical = _normalize_text(feature)
        if canonical:
            lookup[canonical] = feature
            lookup[canonical.replace("_", " ")] = feature

    for feature, synonyms in SYMPTOM_SYNONYMS.items():
        if feature not in feature_names:
            continue
        for alias in synonyms:
            norm = _normalize_text(alias)
            if norm:
                lookup[norm] = feature
                lookup[norm.replace("_", " ")] = feature
    return lookup


def _extract_features(raw_symptoms: list[str], feature_names: list[str]) -> tuple[list[str], list[str]]:
    feature_set = set(feature_names)
    alias_lookup = _build_alias_lookup(feature_names)
    alias_keys = list(alias_lookup.keys())
    active: set[str] = set()
    unknown: list[str] = []

    for raw in raw_symptoms:
        raw_str = str(raw or "").strip()
        if not raw_str:
            continue
        normalized = _normalize_text(raw_str)
        if not normalized:
            continue

        matched_feature = alias_lookup.get(normalized)
        if not matched_feature and normalized.replace(" ", "_") in feature_set:
            matched_feature = normalized.replace(" ", "_")

        if not matched_feature:
            padded = f" {normalized} "
            for alias, feature in alias_lookup.items():
                if f" {alias} " in padded:
                    matched_feature = feature
                    break

        if not matched_feature and alias_keys:
            close = get_close_matches(normalized, alias_keys, n=1, cutoff=0.84)
            if close:
                matched_feature = alias_lookup.get(close[0])

        if matched_feature:
            active.add(matched_feature)
        else:
            unknown.append(raw_str)

    return sorted(active), unknown


def _compute_overlap(active_features: set[str], profile: dict[str, float]) -> tuple[float, list[str]]:
    if not profile:
        return 0.0, []
    core = {name for name, val in profile.items() if float(val) >= 0.5}
    if not core:
        return 0.0, []
    matched = sorted(core.intersection(active_features))
    return len(matched) / len(core), matched


def _build_reason(overlap: float, matched: list[str], unknown_count: int) -> str:
    if overlap >= 0.65:
        level = "Correspondance forte avec les symptomes renseignes."
    elif overlap >= 0.35:
        level = "Correspondance moderee; verification clinique recommandee."
    else:
        level = "Correspondance faible; considerer diagnostics alternatifs."
    matched_text = ", ".join(matched) if matched else "aucun symptome central reconnu"
    unknown_text = f" {unknown_count} symptome(s) non reconnu(s)." if unknown_count > 0 else ""
    return f"{level} Symptomes relies: {matched_text}.{unknown_text}"


def _predict_with_model(symptoms: list[str]) -> dict[str, Any]:
    if model_bundle is None:
        return {
            "predictions": [],
            "metadata": {
                "recognized_symptoms": [],
                "unknown_symptoms": [str(s) for s in symptoms if str(s).strip()],
                "coverage": 0.0,
                "mode": "unavailable",
            },
            "legal_notice": LEGAL_NOTICE,
        }

    model = model_bundle["model"]
    classes = list(model_bundle.get("classes") or [])
    feature_names = list(model_bundle.get("feature_names") or list(model_bundle.get("symptom_index", {}).keys()))
    symptom_index = model_bundle.get("symptom_index") or {name: idx for idx, name in enumerate(feature_names)}
    disease_profiles = model_bundle.get("disease_profiles") or {}

    active_features, unknown_symptoms = _extract_features(symptoms, feature_names)
    if not active_features:
        return {
            "predictions": [],
            "metadata": {
                "recognized_symptoms": [],
                "unknown_symptoms": unknown_symptoms,
                "coverage": 0.0,
                "mode": "no-recognized-symptoms",
            },
            "legal_notice": LEGAL_NOTICE,
        }

    row = [0] * len(feature_names)
    for feature in active_features:
        idx = symptom_index.get(feature)
        if idx is not None:
            row[idx] = 1

    row_df = pd.DataFrame([row], columns=feature_names)
    probs = model.predict_proba(row_df)[0]
    ranked: list[dict[str, Any]] = []
    active_set = set(active_features)

    for disease, prob in sorted(zip(classes, probs), key=lambda item: item[1], reverse=True):
        profile = disease_profiles.get(disease, {})
        overlap_score, matched = _compute_overlap(active_set, profile)
        hybrid_score = 0.7 * float(prob) + 0.3 * overlap_score
        confidence = round(max(0.0, min(100.0, hybrid_score * 100.0)), 1)
        model_confidence = round(max(0.0, min(100.0, float(prob) * 100.0)), 1)
        ranked.append(
            {
                "disease": disease,
                "confidence": confidence,
                "model_confidence": model_confidence,
                "matched_symptoms": matched,
                "reason": _build_reason(overlap_score, matched, len(unknown_symptoms)),
                "source": "hybrid_ml_overlap",
            }
        )

    predictions = ranked[:3]
    coverage = round((len(active_features) / max(len(symptoms), 1)) * 100.0, 1)
    return {
        "predictions": predictions,
        "metadata": {
            "recognized_symptoms": active_features,
            "unknown_symptoms": unknown_symptoms,
            "coverage": coverage,
            "mode": "hybrid_ml_overlap",
        },
        "legal_notice": LEGAL_NOTICE,
    }


@app.get("/health")
def health():
    return jsonify({"status": "ok", "model_loaded": bool(model_bundle)})


@app.get("/model-info")
def model_info():
    if model_bundle is None:
        return jsonify({"model_loaded": False, "classes": [], "features": []})
    classes = list(model_bundle.get("classes") or [])
    feature_names = list(model_bundle.get("feature_names") or list(model_bundle.get("symptom_index", {}).keys()))
    return jsonify(
        {
            "model_loaded": True,
            "model_type": model_bundle.get("model").__class__.__name__,
            "classes": classes,
            "features": feature_names,
            "synonym_groups": len(SYMPTOM_SYNONYMS),
        }
    )


@app.post("/predict")
def predict():
    payload = request.get_json(silent=True) or {}
    symptoms = payload.get("symptoms", [])
    if not isinstance(symptoms, list):
        symptoms = []
    result = _predict_with_model(symptoms)
    return jsonify(result)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001)

