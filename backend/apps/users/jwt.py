from django.contrib.auth import get_user_model
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.views import TokenObtainPairView


class MedPredictTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        username_field = self.username_field
        raw_identifier = attrs.get(username_field)
        if isinstance(raw_identifier, str):
            identifier = raw_identifier.strip()
            user_model = get_user_model()
            user = user_model.objects.filter(email__iexact=identifier).only("username").first()
            attrs[username_field] = user.username if user else identifier.lower()
        return super().validate(attrs)


class MedPredictTokenObtainPairView(TokenObtainPairView):
    serializer_class = MedPredictTokenObtainPairSerializer
