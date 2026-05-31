import os
from pathlib import Path

from dotenv import load_dotenv

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: list[str]) -> list[str]:
    value = os.getenv(name)
    if value is None:
        return default
    return [item.strip() for item in value.split(",") if item.strip()]


def env_int(name: str, default: int) -> int:
    value = os.getenv(name)
    if value is None:
        return default
    return int(value)


def env_path(name: str, default: Path) -> Path:
    value = os.getenv(name)
    if value is None:
        return default
    return Path(value)


SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "change-me")
DEBUG = env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = ["*"] if DEBUG else env_list("DJANGO_ALLOWED_HOSTS", ["127.0.0.1", "localhost"])
CORS_ALLOWED_ORIGINS = env_list(
    "DJANGO_CORS_ALLOWED_ORIGINS",
    [
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "http://localhost:19006",
        "http://127.0.0.1:19006",
    ],
)
CSRF_TRUSTED_ORIGINS = env_list("DJANGO_CSRF_TRUSTED_ORIGINS", CORS_ALLOWED_ORIGINS)


# Application definition

INSTALLED_APPS = [
    "corsheaders",
    "rest_framework",
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    "core",
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    "corsheaders.middleware.CorsMiddleware",
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'


# Database
# https://docs.djangoproject.com/en/5.2/ref/settings/#databases

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': env_path("DJANGO_SQLITE_PATH", BASE_DIR / 'db.sqlite3'),
    }
}


# Password validation
# https://docs.djangoproject.com/en/5.2/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]


# Internationalization
# https://docs.djangoproject.com/en/5.2/topics/i18n/

LANGUAGE_CODE = 'en-us'

TIME_ZONE = 'UTC'

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/5.2/howto/static-files/

STATIC_URL = 'static/'
STATIC_ROOT = env_path("DJANGO_STATIC_ROOT", BASE_DIR / "staticfiles")
MEDIA_URL = "media/"
MEDIA_ROOT = env_path("DJANGO_MEDIA_ROOT", BASE_DIR / "media")

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "core.authentication.ApiTokenAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
        *(
            ["rest_framework.renderers.BrowsableAPIRenderer"]
            if DEBUG
            else []
        ),
    ],
}

API_AUTH_TOKEN = os.getenv("DJANGO_API_TOKEN", "")
ITEM_SUGGESTIONS_AI_BASE_URL = os.getenv(
    "ITEM_SUGGESTIONS_AI_BASE_URL",
    "https://api.openai.com/v1",
)
ITEM_SUGGESTIONS_AI_MODEL = os.getenv("ITEM_SUGGESTIONS_AI_MODEL", "")
ITEM_SUGGESTIONS_AI_API_KEY = os.getenv("ITEM_SUGGESTIONS_AI_API_KEY", "")
ITEM_SUGGESTIONS_AI_TIMEOUT_SECONDS = env_int("ITEM_SUGGESTIONS_AI_TIMEOUT_SECONDS", 30)
ITEM_SUGGESTIONS_AI_ENABLED = bool(
    ITEM_SUGGESTIONS_AI_BASE_URL
    and ITEM_SUGGESTIONS_AI_MODEL
    and ITEM_SUGGESTIONS_AI_API_KEY
)
EBAY_API_BASE_URL = os.getenv("EBAY_API_BASE_URL", "https://api.ebay.com")
EBAY_PRICE_ESTIMATION_CLIENT_ID = os.getenv("EBAY_PRICE_ESTIMATION_CLIENT_ID", "")
EBAY_PRICE_ESTIMATION_CLIENT_SECRET = os.getenv(
    "EBAY_PRICE_ESTIMATION_CLIENT_SECRET",
    "",
)
EBAY_PRICE_ESTIMATION_SOURCE = os.getenv(
    "EBAY_PRICE_ESTIMATION_SOURCE",
    "active_listings",
).strip().lower()
EBAY_PRICE_ESTIMATION_SCOPE = os.getenv(
    "EBAY_PRICE_ESTIMATION_SCOPE",
    (
        "https://api.ebay.com/oauth/api_scope/buy.marketplace.insights"
        if EBAY_PRICE_ESTIMATION_SOURCE == "sold_items"
        else "https://api.ebay.com/oauth/api_scope"
    ),
)
EBAY_PRICE_ESTIMATION_MARKETPLACE = os.getenv(
    "EBAY_PRICE_ESTIMATION_MARKETPLACE",
    "EBAY_US",
)
EBAY_PRICE_ESTIMATION_TIMEOUT_SECONDS = env_int(
    "EBAY_PRICE_ESTIMATION_TIMEOUT_SECONDS",
    7,
)
EBAY_PRICE_ESTIMATION_SAMPLE_SIZE = env_int("EBAY_PRICE_ESTIMATION_SAMPLE_SIZE", 30)
EBAY_PRICE_ESTIMATION_ENABLED = bool(
    EBAY_PRICE_ESTIMATION_CLIENT_ID and EBAY_PRICE_ESTIMATION_CLIENT_SECRET
)

# Default primary key field type
# https://docs.djangoproject.com/en/5.2/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
