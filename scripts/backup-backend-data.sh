#!/usr/bin/env bash
set -euo pipefail

usage() {
    cat <<'EOF'
Usage: ./scripts/backup-backend-data.sh [--local|--docker] [archive-path]

Creates a gzipped tar archive containing:
- db.sqlite3
- media/

Mode selection:
- --local  backs up the local backend database/media paths
- --docker backs up the Docker volume used by compose
- no flag   auto-detects: Docker volume first, then local files

Environment overrides:
- DJANGO_SQLITE_PATH
- DJANGO_MEDIA_ROOT
- DOCKER_VOLUME_NAME
EOF
}

MODE="${BACKUP_MODE:-auto}"

while (($# > 0)); do
    case "$1" in
        --local)
            MODE="local"
            shift
            ;;
        --docker)
            MODE="docker"
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            break
            ;;
    esac
done

if (($# > 1)); then
    usage >&2
    exit 1
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"

if [[ -f "${REPO_ROOT}/apps/backend/.env" ]]; then
    set -a
    # shellcheck disable=SC1091
    . "${REPO_ROOT}/apps/backend/.env"
    set +a
fi

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
ARCHIVE_PATH="${1:-${REPO_ROOT}/backups/sell-me-backup-${TIMESTAMP}.tar.gz}"
ARCHIVE_PATH="$(python3 -c 'import os,sys; print(os.path.abspath(sys.argv[1]))' "${ARCHIVE_PATH}")"
ARCHIVE_DIR="$(dirname -- "${ARCHIVE_PATH}")"
ARCHIVE_NAME="$(basename -- "${ARCHIVE_PATH}")"
DEFAULT_DOCKER_VOLUME_NAME="$(basename -- "${REPO_ROOT}")_backend_data"
DOCKER_VOLUME_NAME="${DOCKER_VOLUME_NAME:-${DEFAULT_DOCKER_VOLUME_NAME}}"
LOCAL_DB_PATH="${DJANGO_SQLITE_PATH:-${REPO_ROOT}/apps/backend/db.sqlite3}"
LOCAL_MEDIA_ROOT="${DJANGO_MEDIA_ROOT:-${REPO_ROOT}/apps/backend/media}"

mkdir -p "${ARCHIVE_DIR}"

docker_volume_exists() {
    docker volume inspect "${DOCKER_VOLUME_NAME}" >/dev/null 2>&1
}

resolve_mode() {
    case "${MODE}" in
        local|docker)
            printf '%s\n' "${MODE}"
            ;;
        auto)
            if docker_volume_exists; then
                printf 'docker\n'
            else
                printf 'local\n'
            fi
            ;;
        *)
            echo "Unsupported backup mode: ${MODE}" >&2
            exit 1
            ;;
    esac
}

backup_local() {
    if [[ ! -f "${LOCAL_DB_PATH}" ]]; then
        echo "Database file not found: ${LOCAL_DB_PATH}" >&2
        exit 1
    fi

    local staging_dir
    staging_dir="$(mktemp -d)"
    trap 'rm -rf "${staging_dir}"' RETURN

    cp "${LOCAL_DB_PATH}" "${staging_dir}/db.sqlite3"
    mkdir -p "${staging_dir}/media"

    if [[ -d "${LOCAL_MEDIA_ROOT}" ]]; then
        cp -a "${LOCAL_MEDIA_ROOT}/." "${staging_dir}/media/"
    fi

    tar -czf "${ARCHIVE_PATH}" -C "${staging_dir}" db.sqlite3 media
}

backup_docker() {
    if ! docker_volume_exists; then
        echo "Docker volume not found: ${DOCKER_VOLUME_NAME}" >&2
        exit 1
    fi

    docker run --rm \
        -v "${DOCKER_VOLUME_NAME}:/data:ro" \
        -v "${ARCHIVE_DIR}:/backup" \
        alpine:3.20 \
        sh -eu -c "
            [ -f /data/db.sqlite3 ] || { echo 'Database file not found in volume' >&2; exit 1; }
            mkdir -p /staging/media
            cp /data/db.sqlite3 /staging/db.sqlite3
            if [ -d /data/media ]; then
                cp -a /data/media/. /staging/media/
            fi
            tar -czf /backup/${ARCHIVE_NAME} -C /staging db.sqlite3 media
        "
}

SELECTED_MODE="$(resolve_mode)"
echo "Creating ${SELECTED_MODE} backup at ${ARCHIVE_PATH}"

case "${SELECTED_MODE}" in
    local) backup_local ;;
    docker) backup_docker ;;
esac

echo "Backup written to ${ARCHIVE_PATH}"
