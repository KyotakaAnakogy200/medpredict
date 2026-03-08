import os
from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from apps.consultations.services import predict_symptoms


class PredictSymptomsServiceTests(SimpleTestCase):
    @patch.dict(os.environ, {"AI_SERVICE_URL": "http://fake-ai:5001"})
    @patch("apps.consultations.services.requests.post")
    def test_remote_predictions_are_sanitized(self, mock_post):
        mocked_response = Mock()
        mocked_response.raise_for_status.return_value = None
        mocked_response.json.return_value = {
            "predictions": [
                {"disease": "Covid-19", "confidence": 87.3, "reason": "Test reason", "matched_symptoms": ["fever", "cough"]},
                {"disease": "Flu", "confidence": 14.9},
            ]
        }
        mock_post.return_value = mocked_response

        result = predict_symptoms(["fievre", "toux", "fatigue"])

        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["disease"], "Covid-19")
        self.assertIn("reason", result[0])
        self.assertEqual(result[0]["matched_symptoms"], ["Fievre", "Toux"])

    @patch.dict(os.environ, {"AI_SERVICE_URL": "http://fake-ai:5001"})
    @patch("apps.consultations.services.requests.post", side_effect=Exception("AI service down"))
    def test_local_fallback_when_remote_ai_fails(self, _mock_post):
        result = predict_symptoms(["fievre", "toux", "courbatures"])

        self.assertTrue(result)
        self.assertIn(result[0]["disease"], {"Grippe", "Covid-19", "Dengue", "Rhume"})
        self.assertGreater(result[0]["confidence"], 0)
        self.assertEqual(result[0]["source"], "local_fallback")

    @patch.dict(os.environ, {"AI_SERVICE_URL": "http://fake-ai:5001"})
    @patch("apps.consultations.services.requests.post")
    def test_remote_request_uses_normalized_feature_payload(self, mock_post):
        mocked_response = Mock()
        mocked_response.raise_for_status.return_value = None
        mocked_response.json.return_value = {
            "predictions": [{"disease": "Asthma", "confidence": 73.4, "matched_symptoms": ["short_breath", "cough"]}]
        }
        mock_post.return_value = mocked_response

        _result = predict_symptoms(["Dyspnee", "Respiration sifflante", "Toux seche"])

        sent_payload = mock_post.call_args.kwargs["json"]["symptoms"]
        self.assertIn("short_breath", sent_payload)
        self.assertIn("cough", sent_payload)

    @patch.dict(os.environ, {"AI_SERVICE_URL": "http://fake-ai:5001"})
    @patch("apps.consultations.services.requests.post", side_effect=Exception("AI service down"))
    def test_local_fallback_recognizes_extended_french_aliases(self, _mock_post):
        result = predict_symptoms(["Respiration sifflante", "Dyspnee paroxystique nocturne", "Oppression thoracique"])

        self.assertTrue(result)
        self.assertEqual(result[0]["disease"], "Asthme")
        self.assertEqual(result[0]["source"], "local_fallback")

