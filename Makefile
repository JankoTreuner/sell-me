.PHONY: backend-install backend-migrate backend-run backend-run-lan mobile-install bootstrap

BACKEND_DIR := apps/backend
BACKEND_VENV := $(BACKEND_DIR)/.venv
BACKEND_PYTHON := $(BACKEND_VENV)/bin/python
BACKEND_PIP := $(BACKEND_VENV)/bin/pip

backend-install:
	python3 -m venv $(BACKEND_VENV)
	$(BACKEND_PIP) install -r $(BACKEND_DIR)/requirements.txt

backend-migrate: backend-install
	cd $(BACKEND_DIR) && set -a && if [ -f .env ]; then . ./.env; fi; set +a && .venv/bin/python manage.py migrate

backend-run: backend-install
	cd $(BACKEND_DIR) && set -a && if [ -f .env ]; then . ./.env; fi; set +a && .venv/bin/python manage.py runserver

backend-run-lan: backend-install
	cd $(BACKEND_DIR) && set -a && if [ -f .env ]; then . ./.env; fi; set +a && .venv/bin/python manage.py runserver 0.0.0.0:8000

mobile-install:
	npm install

bootstrap: backend-install mobile-install
