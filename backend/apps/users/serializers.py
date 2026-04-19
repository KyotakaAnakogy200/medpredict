from rest_framework import serializers

from .models import User


class MeSerializer(serializers.ModelSerializer):
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "role", "avatar_url")

    def get_avatar_url(self, obj):
        if not obj.avatar:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.avatar.url)
        return obj.avatar.url


class AdminUserSerializer(serializers.ModelSerializer):
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "first_name",
            "last_name",
            "role",
            "avatar_url",
            "is_active",
            "date_joined",
            "last_login",
        )

    def get_avatar_url(self, obj):
        if not obj.avatar:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.avatar.url)
        return obj.avatar.url


class AdminUserUpdateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6, required=False)
    password_confirm = serializers.CharField(write_only=True, min_length=6, required=False)
    avatar = serializers.FileField(required=False, allow_null=True)
    clear_avatar = serializers.BooleanField(required=False, default=False)

    class Meta:
        model = User
        fields = ("email", "first_name", "last_name", "role", "is_active", "avatar", "clear_avatar", "password", "password_confirm")

    def validate_email(self, value):
        normalized = value.strip().lower()
        user = self.instance
        if User.objects.exclude(pk=user.pk).filter(email=normalized).exists() or User.objects.exclude(pk=user.pk).filter(
            username=normalized
        ).exists():
            raise serializers.ValidationError("Cet email est deja utilise.")
        return normalized

    def validate(self, attrs):
        attrs = dict(attrs)
        for key in ("password", "password_confirm"):
            value = attrs.get(key)
            if isinstance(value, str):
                cleaned = value.strip()
                if not cleaned:
                    attrs.pop(key, None)
                else:
                    attrs[key] = cleaned
        has_password = "password" in attrs
        has_password_confirm = "password_confirm" in attrs
        if has_password or has_password_confirm:
            if not (has_password and has_password_confirm):
                raise serializers.ValidationError("password et password_confirm sont requis ensemble.")
            if attrs["password"] != attrs["password_confirm"]:
                raise serializers.ValidationError({"password_confirm": "Les mots de passe ne correspondent pas."})
        return attrs

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        validated_data.pop("password_confirm", None)
        avatar = validated_data.pop("avatar", None)
        clear_avatar = validated_data.pop("clear_avatar", False)

        email = validated_data.get("email")
        if email:
            instance.email = email
            instance.username = email
        if "first_name" in validated_data:
            instance.first_name = validated_data["first_name"]
        if "last_name" in validated_data:
            instance.last_name = validated_data["last_name"]
        if "role" in validated_data:
            instance.role = validated_data["role"]
        if "is_active" in validated_data:
            instance.is_active = validated_data["is_active"]
        if clear_avatar:
            if instance.avatar:
                instance.avatar.delete(save=False)
            instance.avatar = None
        elif avatar is not None:
            instance.avatar = avatar
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    password_confirm = serializers.CharField(write_only=True, min_length=6)
    avatar = serializers.FileField(required=False, allow_null=True)

    class Meta:
        model = User
        fields = ("id", "email", "first_name", "last_name", "role", "avatar", "password", "password_confirm")

    def validate_role(self, value):
        request = self.context.get("request")
        if request and request.user and request.user.is_authenticated and getattr(request.user, "role", "") == User.Role.ADMIN:
            return value

        if value not in {User.Role.PATIENT, User.Role.MEDECIN}:
            raise serializers.ValidationError(
                "L inscription publique est reservee aux comptes patient et medecin."
            )
        return value

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email=normalized).exists() or User.objects.filter(username=normalized).exists():
            raise serializers.ValidationError("Cet email est deja utilise.")
        return normalized

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError({"password_confirm": "Les mots de passe ne correspondent pas."})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        validated_data.pop("password_confirm", None)
        avatar = validated_data.pop("avatar", None)
        email = validated_data["email"]
        user = User(
            username=email,
            email=email,
            first_name=validated_data.get("first_name", ""),
            last_name=validated_data.get("last_name", ""),
            role=validated_data.get("role", User.Role.MEDECIN),
        )
        if avatar is not None:
            user.avatar = avatar
        user.set_password(password)
        user.save()
        return user


class GoogleLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField(write_only=True, allow_blank=False, trim_whitespace=True)


class ProfileUpdateSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    current_password = serializers.CharField(required=False, write_only=True, allow_blank=False)
    new_password = serializers.CharField(required=False, write_only=True, min_length=6)
    new_password_confirm = serializers.CharField(required=False, write_only=True, min_length=6)
    avatar = serializers.FileField(required=False, allow_null=True)
    clear_avatar = serializers.BooleanField(required=False, default=False)

    def validate_email(self, value):
        normalized = value.strip().lower()
        user = self.context["request"].user
        if User.objects.exclude(pk=user.pk).filter(email=normalized).exists() or User.objects.exclude(pk=user.pk).filter(
            username=normalized
        ).exists():
            raise serializers.ValidationError("Cet email est deja utilise.")
        return normalized

    def validate(self, attrs):
        attrs = dict(attrs)
        for key in ("current_password", "new_password", "new_password_confirm"):
            value = attrs.get(key)
            if isinstance(value, str):
                cleaned = value.strip()
                if not cleaned:
                    attrs.pop(key, None)
                else:
                    attrs[key] = cleaned
        new_password = attrs.get("new_password")
        new_password_confirm = attrs.get("new_password_confirm")
        current_password = attrs.get("current_password")
        if new_password or new_password_confirm or current_password:
            if not (new_password and new_password_confirm and current_password):
                raise serializers.ValidationError("current_password, new_password et new_password_confirm sont requis.")
            if new_password != new_password_confirm:
                raise serializers.ValidationError({"new_password_confirm": "Les mots de passe ne correspondent pas."})
        return attrs

    def update(self, instance, validated_data):
        email = validated_data.get("email")
        if email:
            instance.email = email
            instance.username = email
        if "first_name" in validated_data:
            instance.first_name = validated_data["first_name"]
        if "last_name" in validated_data:
            instance.last_name = validated_data["last_name"]

        current_password = validated_data.get("current_password")
        new_password = validated_data.get("new_password")
        if current_password and new_password:
            if not instance.check_password(current_password):
                raise serializers.ValidationError({"current_password": "Mot de passe actuel incorrect."})
            instance.set_password(new_password)

        avatar = validated_data.get("avatar")
        clear_avatar = validated_data.get("clear_avatar", False)
        if clear_avatar:
            if instance.avatar:
                instance.avatar.delete(save=False)
            instance.avatar = None
        elif avatar is not None:
            instance.avatar = avatar

        instance.save()
        return instance
