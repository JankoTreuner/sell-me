import secrets
from dataclasses import dataclass

from django.conf import settings
from rest_framework import authentication, exceptions


@dataclass(frozen=True)
class ApiTokenUser:
    is_authenticated: bool = True
    is_anonymous: bool = False
    username: str = "api-token"


class ApiTokenAuthentication(authentication.BaseAuthentication):
    keyword = "Bearer"

    def authenticate(self, request):
        configured_token = settings.API_AUTH_TOKEN
        if not configured_token:
            raise exceptions.AuthenticationFailed(
                "API authentication is not configured on the backend. "
                "Set DJANGO_API_TOKEN to enable authenticated access."
            )

        provided_token = self.get_provided_token(request)
        if not provided_token:
            raise exceptions.AuthenticationFailed("Authentication credentials were not provided.")

        if not secrets.compare_digest(provided_token, configured_token):
            raise exceptions.AuthenticationFailed("Invalid API token.")

        return (ApiTokenUser(), provided_token)

    def authenticate_header(self, request):
        return self.keyword

    def get_provided_token(self, request):
        authorization = request.headers.get("Authorization", "")
        if authorization:
            keyword, _, token = authorization.partition(" ")
            if keyword == self.keyword and token.strip():
                return token.strip()

        api_key = request.headers.get("X-API-Key", "")
        if api_key.strip():
            return api_key.strip()

        return ""
