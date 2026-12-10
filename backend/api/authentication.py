import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import UUID

from django.conf import settings
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import APIException, AuthenticationFailed, PermissionDenied

from .models import Profile


class SupabaseAuthUnavailable(APIException):
    status_code = 503
    default_detail = "Sign-in verification is temporarily unavailable."


class SupabaseAuthentication(BaseAuthentication):
    def authenticate_header(self, request):
        return "Bearer"

    def authenticate(self, request):
        header = get_authorization_header(request).split()
        if not header:
            return None
        if len(header) != 2 or header[0].lower() != b"bearer":
            raise AuthenticationFailed("Send a Supabase access token as a Bearer token.")

        if not settings.SUPABASE_URL or not settings.SUPABASE_PUBLISHABLE_KEY:
            raise SupabaseAuthUnavailable()

        try:
            token = header[1].decode("ascii")
        except UnicodeDecodeError as exc:
            raise AuthenticationFailed("Invalid access token.") from exc

        user_request = Request(
            f"{settings.SUPABASE_URL.rstrip('/')}/auth/v1/user",
            headers={
                "apikey": settings.SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
            },
        )
        try:
            with urlopen(user_request, timeout=5) as response:
                user = json.load(response)
            profile_id = UUID(user["id"])
        except HTTPError as exc:
            exc.close()
            if exc.code in (400, 401, 403):
                raise AuthenticationFailed("Invalid or expired access token.") from exc
            raise SupabaseAuthUnavailable() from exc
        except (URLError, TimeoutError, ValueError, KeyError, TypeError, AttributeError) as exc:
            raise SupabaseAuthUnavailable() from exc

        profile = Profile.objects.filter(pk=profile_id).first()
        if profile is None:
            raise PermissionDenied("A Supabase profile is required to post reviews.")
        return profile, None
