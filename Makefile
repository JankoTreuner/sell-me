.PHONY: backend-install backend-migrate backend-run backend-run-lan backend-docker-build backend-docker-run backend-docker-down backend-backup backend-restore mobile-install bootstrap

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

backend-docker-build:
	docker compose build backend

backend-docker-run:
	docker compose up backend

backend-docker-down:
	docker compose down

backend-backup:
	./scripts/backup-backend-data.sh

backend-restore:
	@test -n "$(BACKUP)" || (echo "Set BACKUP=/path/to/archive.tar.gz" >&2; exit 1)
	./scripts/restore-backend-data.sh $(BACKUP)

mobile-install:
	npm install

bootstrap: backend-install mobile-install
