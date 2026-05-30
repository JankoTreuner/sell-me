#!/usr/bin/env bash
set -euo pipefail

usage() {
    cat <<'EOF'
Usage: ./scripts/restore-backend-data.sh [--local|--docker] <archive-path>

Restores a backup archive created by backup-backend-data.sh.

Mode selection:
- --local  restores the local backend database/media paths
- --docker restores the Docker volume used by compose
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

if (($# != 1)); then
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

ARCHIVE_PATH="$(python3 -c 'import os,sys; print(os.path.abspath(sys.argv[1]))' "$1")"
if [[ ! -f "${ARCHIVE_PATH}" ]]; then
    echo "Backup archive not found: ${ARCHIVE_PATH}" >&2
    exit 1
fi

DEFAULT_DOCKER_VOLUME_NAME="$(basename -- "${REPO_ROOT}")_backend_data"
DOCKER_VOLUME_NAME="${DOCKER_VOLUME_NAME:-${DEFAULT_DOCKER_VOLUME_NAME}}"
LOCAL_DB_PATH="${DJANGO_SQLITE_PATH:-${REPO_ROOT}/apps/backend/db.sqlite3}"
LOCAL_MEDIA_ROOT="${DJANGO_MEDIA_ROOT:-${REPO_ROOT}/apps/backend/media}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"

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
            echo "Unsupported restore mode: ${MODE}" >&2
            exit 1
            ;;
    esac
}

extract_archive() {
    local extract_dir="$1"
    tar -xzf "${ARCHIVE_PATH}" -C "${extract_dir}"

    if [[ ! -f "${extract_dir}/db.sqlite3" ]]; then
        echo "Backup archive is missing db.sqlite3" >&2
        exit 1
    fi

    if [[ ! -d "${extract_dir}/media" ]]; then
        echo "Backup archive is missing media/" >&2
        exit 1
    fi
}

restore_local() {
    local extract_dir
    extract_dir="$(mktemp -d)"
    trap 'rm -rf "${extract_dir}"' RETURN

    extract_archive "${extract_dir}"

    mkdir -p "$(dirname -- "${LOCAL_DB_PATH}")"
    mkdir -p "$(dirname -- "${LOCAL_MEDIA_ROOT}")"

    if [[ -f "${LOCAL_DB_PATH}" ]]; then
        cp "${LOCAL_DB_PATH}" "${LOCAL_DB_PATH}.pre-restore-${TIMESTAMP}.bak"
    fi

    if [[ -d "${LOCAL_MEDIA_ROOT}" ]]; then
        cp -a "${LOCAL_MEDIA_ROOT}" "${LOCAL_MEDIA_ROOT}.pre-restore-${TIMESTAMP}.bak"
        rm -rf "${LOCAL_MEDIA_ROOT}"
    fi

    cp "${extract_dir}/db.sqlite3" "${LOCAL_DB_PATH}"
    mkdir -p "${LOCAL_MEDIA_ROOT}"
    cp -a "${extract_dir}/media/." "${LOCAL_MEDIA_ROOT}/"
}

restore_docker() {
    if docker compose -f "${REPO_ROOT}/compose.yaml" ps --status running --services 2>/dev/null | grep -qx "backend"; then
        echo "Stop the Docker backend before restoring the backup." >&2
        exit 1
    fi

    docker volume create "${DOCKER_VOLUME_NAME}" >/dev/null

    docker run --rm \
        -v "${DOCKER_VOLUME_NAME}:/data" \
        -v "$(dirname -- "${ARCHIVE_PATH}"):/backup:ro" \
        alpine:3.20 \
        sh -eu -c "
            rm -f /data/db.sqlite3
            rm -rf /data/media
            mkdir -p /data
            tar -xzf /backup/$(basename -- "${ARCHIVE_PATH}") -C /data
        "
}

SELECTED_MODE="$(resolve_mode)"
echo "Restoring ${SELECTED_MODE} backup from ${ARCHIVE_PATH}"

case "${SELECTED_MODE}" in
    local) restore_local ;;
    docker) restore_docker ;;
esac

echo "Restore completed from ${ARCHIVE_PATH}"
