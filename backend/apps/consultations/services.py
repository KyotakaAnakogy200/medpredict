from __future__ import annotations

import os
import re
import secrets
import unicodedata
from collections import Counter
from difflib import get_close_matches
from datetime import timedelta
from typing import Any

import requests
from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from .models import Consultation, ConsultationResultAccess

SYMPTOM_ALIASES: dict[str, set[str]] = {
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
LOCAL_DISEASE_PROFILES: dict[str, set[str]] = {
    "Flu": {"fever", "cough", "sore_throat", "fatigue", "headache", "body_ache"},
    "Covid-19": {"fever", "cough", "fatigue", "headache", "body_ache", "short_breath", "loss_smell"},
    "Common Cold": {"cough", "sore_throat"},
    "Gastroenteritis": {"fatigue", "headache", "nausea", "diarrhea"},
    "Dengue": {"fever", "fatigue", "headache", "body_ache", "nausea"},
    "Asthma": {"short_breath", "cough"},
}

SYMPTOM_LABELS_FR: dict[str, str] = {
    "fever": "Fievre",
    "cough": "Toux",
    "sore_throat": "Mal de gorge",
    "fatigue": "Fatigue",
    "headache": "Maux de tete",
    "body_ache": "Courbatures",
    "short_breath": "Dyspnee",
    "loss_smell": "Perte de l odorat",
    "nausea": "Nausee",
    "diarrhea": "Diarrhee",
}

DISEASE_CANONICAL_KEYS: dict[str, str] = {
    "flu": "grippe",
    "grippe": "grippe",
    "grippe saisonniere": "grippe",
    "grippe a": "grippe",
    "covid": "covid-19",
    "covid 19": "covid-19",
    "covid19": "covid-19",
    "coronavirus": "covid-19",
    "common cold": "rhume",
    "cold": "rhume",
    "rhume": "rhume",
    "rhume banal": "rhume",
    "gastroenteritis": "gastro-enterite",
    "gastro enteritis": "gastro-enterite",
    "gastroenterite": "gastro-enterite",
    "gastro enterite": "gastro-enterite",
    "dengue": "dengue",
    "asthma": "asthme",
    "asthme": "asthme",
    "bronchitis": "bronchite",
    "bronchite": "bronchite",
    "pneumonia": "pneumonie",
    "pneumonie": "pneumonie",
    "sinusitis": "sinusite",
    "sinusite": "sinusite",
    "pharyngitis": "pharyngite virale",
    "viral pharyngitis": "pharyngite virale",
    "pharyngite virale": "pharyngite virale",
    "strep throat": "angine streptococcique",
    "angine streptococcique": "angine streptococcique",
    "migraine": "migraine",
    "food poisoning": "intoxication alimentaire",
    "intoxication alimentaire": "intoxication alimentaire",
    "malaria": "paludisme",
    "paludisme": "paludisme",
    "allergic rhinitis": "allergie respiratoire",
    "allergie respiratoire": "allergie respiratoire",
    "laryngitis": "laryngite",
    "laryngite": "laryngite",
    "otitis": "otite",
    "otite": "otite",
    "bronchiolitis": "bronchiolite",
    "bronchiolite": "bronchiolite",
}

DISEASE_LABELS_FR: dict[str, str] = {
    "grippe": "Grippe",
    "covid-19": "Covid-19",
    "rhume": "Rhume",
    "gastro-enterite": "Gastro-enterite",
    "dengue": "Dengue",
    "asthme": "Asthme",
    "bronchite": "Bronchite",
    "pneumonie": "Pneumonie",
    "sinusite": "Sinusite",
    "pharyngite virale": "Pharyngite virale",
    "angine streptococcique": "Angine streptococcique",
    "migraine": "Migraine",
    "intoxication alimentaire": "Intoxication alimentaire",
    "paludisme": "Paludisme",
    "allergie respiratoire": "Allergie respiratoire",
    "laryngite": "Laryngite",
    "otite": "Otite",
    "bronchiolite": "Bronchiolite",
}

LEGAL_NOTICE_FR = "Outil d aide a la decision: ce resultat ne remplace pas un avis medical."


def _normalize_text(value: str) -> str:
    clean = unicodedata.normalize("NFKD", value or "")
    clean = clean.encode("ascii", "ignore").decode("ascii")
    clean = clean.lower()
    clean = re.sub(r"[^a-z0-9_ ]+", " ", clean)
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean


def _normalize_label(value: str) -> str:
    return _normalize_text(value).replace("_", " ")


def _canonical_disease_key(value: str) -> str:
    normalized = _normalize_label(value)
    return DISEASE_CANONICAL_KEYS.get(normalized, normalized)


def _to_french_disease_label(value: str) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    canonical = _canonical_disease_key(raw)
    return DISEASE_LABELS_FR.get(canonical, raw)


def _to_french_symptom_label(value: str) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    normalized = _normalize_label(raw).replace(" ", "_")
    return SYMPTOM_LABELS_FR.get(normalized, raw)


def _to_french_symptom_list(values: list[str]) -> list[str]:
    localized: list[str] = []
    seen: set[str] = set()
    for value in values:
        label = _to_french_symptom_label(value)
        if not label:
            continue
        if label in seen:
            continue
        seen.add(label)
        localized.append(label)
    return localized


def _localize_prediction(item: dict[str, Any]) -> dict[str, Any]:
    source = str(item.get("source", "ai_service")).strip() or "ai_service"
    matched_raw = item.get("matched_symptoms")
    matched = _to_french_symptom_list([str(v) for v in matched_raw]) if isinstance(matched_raw, list) else []

    localized: dict[str, Any] = {
        "disease": _to_french_disease_label(str(item.get("disease", ""))),
        "confidence": _clamp_confidence(item.get("confidence")),
        "source": source,
    }

    model_confidence = item.get("model_confidence")
    if model_confidence is not None:
        localized["model_confidence"] = _clamp_confidence(model_confidence)
    if matched:
        localized["matched_symptoms"] = matched
        if source == "local_fallback":
            localized["reason"] = f"Correspondance locale sur les symptomes: {', '.join(matched)}."
        else:
            localized["reason"] = f"Correspondance observee avec les symptomes: {', '.join(matched)}."
    else:
        if source == "local_fallback":
            localized["reason"] = "Suggestion generee en mode degrade local."
        else:
            localized["reason"] = "Suggestion generee par le modele IA."
    return localized


def _localize_metadata(metadata: dict[str, Any]) -> dict[str, Any]:
    recognized = metadata.get("recognized_symptoms", [])
    unknown = metadata.get("unknown_symptoms", [])
    localized: dict[str, Any] = {
        "recognized_symptoms": _to_french_symptom_list([str(v) for v in recognized]) if isinstance(recognized, list) else [],
        "unknown_symptoms": [str(v) for v in unknown if str(v).strip()] if isinstance(unknown, list) else [],
        "mode": str(metadata.get("mode", "")).strip() or "ai_service",
    }
    coverage = metadata.get("coverage")
    if coverage is not None:
        localized["coverage"] = _clamp_confidence(coverage)
    return localized


def _extract_features(symptoms: list[str]) -> tuple[list[str], list[str]]:
    active: set[str] = set()
    unknown: list[str] = []
    alias_lookup: dict[str, str] = {}
    for feature, aliases in SYMPTOM_ALIASES.items():
        alias_lookup[_normalize_text(feature)] = feature
        alias_lookup[_normalize_text(feature.replace("_", " "))] = feature
        for alias in aliases:
            norm = _normalize_text(alias)
            if norm:
                alias_lookup[norm] = feature

    alias_keys = list(alias_lookup.keys())

    for raw in symptoms:
        raw_str = str(raw or "").strip()
        if not raw_str:
            continue
        normalized = _normalize_text(raw_str)
        if not normalized:
            continue

        found = alias_lookup.get(normalized)
        if not found:
            padded = f" {normalized} "
            for alias, feature in alias_lookup.items():
                if f" {alias} " in padded:
                    found = feature
                    break

        if not found and alias_keys:
            close = get_close_matches(normalized, alias_keys, n=1, cutoff=0.84)
            if close:
                found = alias_lookup.get(close[0])

        if found:
            active.add(found)
        else:
            unknown.append(raw_str)
    return sorted(active), unknown


def _prepare_symptoms_for_ai_service(symptoms: list[str]) -> list[str]:
    active, unknown = _extract_features(symptoms)
    if not active:
        return symptoms

    prepared = list(active)
    seen_normalized = {_normalize_text(item) for item in prepared}
    for value in unknown:
        norm = _normalize_text(value)
        if not norm or norm in seen_normalized:
            continue
        prepared.append(value)
        seen_normalized.add(norm)
    return prepared


def _clamp_confidence(value: Any) -> float:
    try:
        confidence = float(value)
    except Exception:
        confidence = 0.0
    if confidence < 0:
        return 0.0
    if confidence > 100:
        return 100.0
    return round(confidence, 1)


def _sanitize_remote_predictions(payload: Any) -> list[dict[str, Any]]:
    rows = payload.get("predictions", []) if isinstance(payload, dict) else []
    if not isinstance(rows, list):
        return []
    cleaned: list[dict[str, Any]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        disease = str(row.get("disease", "")).strip()
        if not disease:
            continue
        item: dict[str, Any] = {
            "disease": disease,
            "confidence": _clamp_confidence(row.get("confidence")),
            "source": str(row.get("source", "ai_service")),
        }
        model_confidence = row.get("model_confidence")
        if model_confidence is not None:
            item["model_confidence"] = _clamp_confidence(model_confidence)
        matched = row.get("matched_symptoms")
        if isinstance(matched, list):
            item["matched_symptoms"] = [str(v) for v in matched if str(v).strip()]
        cleaned.append(_localize_prediction(item))
        if len(cleaned) >= 3:
            break
    return cleaned


def _build_local_predictions(symptoms: list[str]) -> list[dict[str, Any]]:
    active_features, unknown = _extract_features(symptoms)
    active = set(active_features)
    if not active:
        return []

    candidates: list[dict[str, Any]] = []
    for disease, profile in LOCAL_DISEASE_PROFILES.items():
        matched = sorted(profile.intersection(active))
        if not matched:
            continue
        overlap = len(matched) / len(profile)
        confidence = round(max(5.0, min(98.0, overlap * 100.0)), 1)
        unknown_note = f" {len(unknown)} symptome(s) non reconnu(s)." if unknown else ""
        candidates.append(
            {
                "disease": disease,
                "confidence": confidence,
                "source": "local_fallback",
                "matched_symptoms": matched,
                "reason": f"Correspondance locale sur: {', '.join(matched)}.{unknown_note}",
            }
        )
    candidates.sort(key=lambda row: row["confidence"], reverse=True)
    return candidates[:3]


def _sanitize_remote_metadata(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        return {}
    meta = payload.get("metadata", {})
    if not isinstance(meta, dict):
        return {}
    recognized = meta.get("recognized_symptoms", [])
    unknown = meta.get("unknown_symptoms", [])
    result: dict[str, Any] = {
        "recognized_symptoms": [str(v) for v in recognized if str(v).strip()] if isinstance(recognized, list) else [],
        "unknown_symptoms": [str(v) for v in unknown if str(v).strip()] if isinstance(unknown, list) else [],
        "mode": str(meta.get("mode", "ai_service")),
    }
    coverage = meta.get("coverage")
    if coverage is not None:
        try:
            result["coverage"] = _clamp_confidence(coverage)
        except Exception:
            pass
    return result


def _build_local_result(symptoms: list[str]) -> dict[str, Any]:
    active_features, unknown = _extract_features(symptoms)
    predictions = _build_local_predictions(symptoms)
    coverage = round((len(active_features) / max(len(symptoms), 1)) * 100.0, 1) if symptoms else 0.0
    return {
        "predictions": [_localize_prediction(row) for row in predictions],
        "metadata": {
            "recognized_symptoms": _to_french_symptom_list(active_features),
            "unknown_symptoms": unknown,
            "coverage": coverage,
            "mode": "local_fallback",
        },
        "legal_notice": LEGAL_NOTICE_FR,
    }


def predict_symptoms_enriched(symptoms: list[str]) -> dict[str, Any]:
    if not isinstance(symptoms, list):
        symptoms = []
    clean_symptoms = [str(s).strip() for s in symptoms if str(s).strip()]
    if not clean_symptoms:
        return {
            "predictions": [],
            "metadata": {
                "recognized_symptoms": [],
                "unknown_symptoms": [],
                "coverage": 0.0,
                "mode": "empty-input",
            },
            "legal_notice": LEGAL_NOTICE_FR,
        }

    ai_url = os.getenv("AI_SERVICE_URL", "").rstrip("/")
    if ai_url:
        try:
            response = requests.post(
                f"{ai_url}/predict",
                json={"symptoms": _prepare_symptoms_for_ai_service(clean_symptoms)},
                timeout=2.0,
            )
            response.raise_for_status()
            payload = response.json()
            remote = _sanitize_remote_predictions(payload)
            if remote:
                return {
                    "predictions": remote,
                    "metadata": _localize_metadata(_sanitize_remote_metadata(payload)),
                    "legal_notice": LEGAL_NOTICE_FR,
                }
        except Exception:
            # Mode degrade: fallback local sans bloquer la consultation.
            pass

    return _build_local_result(clean_symptoms)


def predict_symptoms(symptoms: list[str]) -> list[dict]:
    return predict_symptoms_enriched(symptoms).get("predictions", [])


def get_ai_model_info() -> dict[str, Any]:
    ai_url = os.getenv("AI_SERVICE_URL", "").rstrip("/")
    if ai_url:
        try:
            response = requests.get(f"{ai_url}/model-info", timeout=2.0)
            response.raise_for_status()
            payload = response.json()
            if isinstance(payload, dict):
                classes = payload.get("classes", [])
                features = payload.get("features", [])
                return {
                    "model_loaded": bool(payload.get("model_loaded", False)),
                    "model_type": str(payload.get("model_type", "")).strip() or "Unknown",
                    "classes": (
                        [_to_french_disease_label(str(c)) for c in classes if str(c).strip()]
                        if isinstance(classes, list)
                        else []
                    ),
                    "features": (
                        _to_french_symptom_list([str(f) for f in features if str(f).strip()])
                        if isinstance(features, list)
                        else []
                    ),
                    "synonym_groups": int(payload.get("synonym_groups", 0) or 0),
                    "source": "ai_service",
                }
        except Exception:
            pass

    feature_names = _to_french_symptom_list(sorted(SYMPTOM_ALIASES.keys()))
    disease_names = [_to_french_disease_label(name) for name in sorted(LOCAL_DISEASE_PROFILES.keys())]
    return {
        "model_loaded": False,
        "model_type": "local_fallback",
        "classes": disease_names,
        "features": feature_names,
        "synonym_groups": len(SYMPTOM_ALIASES),
        "source": "local_fallback",
    }


def _top_entries(counter: Counter[str], key_name: str, limit: int = 8) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for item, count in counter.most_common(limit):
        rows.append({key_name: item, "count": int(count)})
    return rows


def get_ai_analytics(days: int = 90) -> dict[str, Any]:
    bounded_days = max(1, min(int(days or 90), 365))
    since = timezone.now() - timedelta(days=bounded_days)

    rows = list(
        Consultation.objects.filter(created_at__gte=since).values(
            "symptoms",
            "diagnosis",
            "ai_predictions",
            "created_at",
        )
    )
    total = len(rows)
    if total == 0:
        return {
            "window_days": bounded_days,
            "consultations_total": 0,
            "consultations_with_ai": 0,
            "ai_usage_rate": 0.0,
            "avg_top_confidence": 0.0,
            "top1_match_rate": 0.0,
            "top3_match_rate": 0.0,
            "source_breakdown": [],
            "top_predicted_diseases": [],
            "top_final_diagnoses": [],
            "top_symptoms": [],
            "generated_at": timezone.now().isoformat(),
        }

    with_ai = 0
    top1_matches = 0
    top3_matches = 0
    top_conf_sum = 0.0
    top_conf_count = 0

    source_counter: Counter[str] = Counter()
    predicted_counter: Counter[str] = Counter()
    diagnosis_counter: Counter[str] = Counter()
    symptom_counter: Counter[str] = Counter()

    for row in rows:
        raw_symptoms = row.get("symptoms", [])
        symptoms = raw_symptoms if isinstance(raw_symptoms, list) else []
        active, _unknown = _extract_features([str(value) for value in symptoms])
        for feature in active:
            symptom_counter[_to_french_symptom_label(feature)] += 1

        diagnosis_raw = str(row.get("diagnosis", "") or "").strip()
        diagnosis_key = _canonical_disease_key(diagnosis_raw)
        if diagnosis_key:
            diagnosis_counter[_to_french_disease_label(diagnosis_raw)] += 1

        raw_predictions = row.get("ai_predictions", [])
        predictions = raw_predictions if isinstance(raw_predictions, list) else []
        if not predictions:
            continue

        with_ai += 1
        top_prediction = predictions[0] if isinstance(predictions[0], dict) else {}
        top_disease = str(top_prediction.get("disease", "")).strip()
        top_source = str(top_prediction.get("source", "")).strip() or "unknown"
        if top_disease:
            predicted_counter[_to_french_disease_label(top_disease)] += 1
        source_counter[top_source] += 1

        top_confidence = top_prediction.get("confidence")
        try:
            top_conf_sum += float(top_confidence)
            top_conf_count += 1
        except Exception:
            pass

        if diagnosis_key:
            ranked_labels: list[str] = []
            for prediction in predictions[:3]:
                if not isinstance(prediction, dict):
                    continue
                disease = str(prediction.get("disease", "")).strip()
                if disease:
                    ranked_labels.append(_canonical_disease_key(disease))
            if ranked_labels:
                if ranked_labels[0] == diagnosis_key:
                    top1_matches += 1
                if diagnosis_key in ranked_labels:
                    top3_matches += 1

    ai_usage_rate = round((with_ai / total) * 100.0, 1) if total else 0.0
    avg_top_confidence = round(top_conf_sum / top_conf_count, 1) if top_conf_count else 0.0
    diagnosed_rows = sum(diagnosis_counter.values())
    top1_match_rate = round((top1_matches / diagnosed_rows) * 100.0, 1) if diagnosed_rows else 0.0
    top3_match_rate = round((top3_matches / diagnosed_rows) * 100.0, 1) if diagnosed_rows else 0.0

    return {
        "window_days": bounded_days,
        "consultations_total": total,
        "consultations_with_ai": with_ai,
        "ai_usage_rate": ai_usage_rate,
        "avg_top_confidence": avg_top_confidence,
        "top1_match_rate": top1_match_rate,
        "top3_match_rate": top3_match_rate,
        "source_breakdown": _top_entries(source_counter, "source", limit=6),
        "top_predicted_diseases": _top_entries(predicted_counter, "disease", limit=8),
        "top_final_diagnoses": _top_entries(diagnosis_counter, "disease", limit=8),
        "top_symptoms": _top_entries(symptom_counter, "symptom", limit=10),
        "generated_at": timezone.now().isoformat(),
    }


def _generate_unique_access_id() -> str:
    for _attempt in range(10):
        candidate = f"MPR-{secrets.token_hex(16).upper()}"
        if not ConsultationResultAccess.objects.filter(access_id=candidate).exists():
            return candidate
    raise RuntimeError("Impossible de generer un identifiant securise unique.")


@transaction.atomic
def finalize_consultation_results(consultation: Consultation) -> ConsultationResultAccess:
    consultation.is_finalized = True
    consultation.finalized_at = timezone.now()
    consultation.save(update_fields=["is_finalized", "finalized_at", "updated_at"])

    access_id = _generate_unique_access_id()
    expiry_days = int(os.getenv("RESULT_ACCESS_EXPIRY_DAYS", "30") or "30")
    expires_at = timezone.now() + timedelta(days=max(1, min(expiry_days, 180)))

    result_access, _created = ConsultationResultAccess.objects.update_or_create(
        consultation=consultation,
        defaults={
            "access_id": access_id,
            "expires_at": expires_at,
            "is_active": True,
            "last_sent_at": timezone.now(),
        },
    )
    return result_access


def send_result_access_email(result_access: ConsultationResultAccess) -> None:
    consultation = result_access.consultation
    patient = consultation.patient
    patient_email = (patient.email or "").strip()
    if not patient_email:
        raise ValueError("Aucun email patient renseigne pour envoyer les resultats.")

    portal_base = os.getenv(
        "PATIENT_RESULTS_LINK_BASE_URL",
        getattr(settings, "PATIENT_RESULTS_LINK_BASE_URL", "http://localhost:3000/patient-results"),
    ).rstrip("/")
    access_link = f"{portal_base}?id={result_access.access_id}"

    subject = "MedPredict - Vos resultats d analyse sont disponibles"
    message = (
        f"Bonjour {patient.first_name} {patient.last_name},\n\n"
        "Vos resultats d analyse ont ete finalises par votre medecin.\n\n"
        f"Identifiant securise: {result_access.access_id}\n"
        f"Lien d acces: {access_link}\n"
        f"Date d expiration: {timezone.localtime(result_access.expires_at).strftime('%d/%m/%Y %H:%M')}\n\n"
        "Conservez cet identifiant de facon confidentielle.\n"
        "Si vous n etes pas a l origine de cette demande, contactez immediatement votre cabinet.\n\n"
        "MedPredict"
    )
    from_email = os.getenv("DEFAULT_FROM_EMAIL", getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@medpredict.local"))
    send_mail(
        subject=subject,
        message=message,
        from_email=from_email,
        recipient_list=[patient_email],
        fail_silently=False,
    )


def get_public_consultation_result(access_id: str) -> dict[str, Any]:
    normalized_id = (access_id or "").strip().upper()
    access = (
        ConsultationResultAccess.objects.select_related("consultation", "consultation__patient")
        .filter(access_id=normalized_id, is_active=True)
        .first()
    )
    if not access:
        raise ConsultationResultAccess.DoesNotExist("Identifiant invalide.")
    if access.expires_at <= timezone.now():
        raise ConsultationResultAccess.DoesNotExist("Lien expire.")

    consultation = access.consultation
    if not consultation.is_finalized:
        raise ConsultationResultAccess.DoesNotExist("Resultat non finalise.")

    ConsultationResultAccess.objects.filter(pk=access.pk).update(
        views_count=access.views_count + 1,
        last_viewed_at=timezone.now(),
    )

    return {
        "access_id": access.access_id,
        "expires_at": access.expires_at.isoformat(),
        "patient": {
            "id": consultation.patient.patient_id,
            "first_name": consultation.patient.first_name,
            "last_name": consultation.patient.last_name,
        },
        "consultation": {
            "id": consultation.id,
            "finalized_at": consultation.finalized_at.isoformat() if consultation.finalized_at else None,
            "created_at": consultation.created_at.isoformat(),
            "symptoms": consultation.symptoms,
            "clinical_exam": consultation.clinical_exam,
            "diagnosis": consultation.diagnosis,
            "doctor_notes": consultation.doctor_notes,
            "ai_predictions": consultation.ai_predictions,
        },
        "legal_notice": LEGAL_NOTICE_FR,
    }




