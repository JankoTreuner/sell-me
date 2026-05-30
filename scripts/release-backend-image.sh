#!/usr/bin/env bash
set -euo pipefail

IMAGE_TAG="${IMAGE_TAG:-sell-me:rc1}"
ARCHIVE_NAME="${ARCHIVE_NAME:-sell-me-rc1.tar}"
REMOTE_HOST="${REMOTE_HOST:-sell-me.codeschlacht.de}"
REMOTE_PATH="${REMOTE_PATH:-~}"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
BACKEND_CONTEXT="${REPO_ROOT}/apps/backend"
LOCAL_ARCHIVE="${REPO_ROOT}/${ARCHIVE_NAME}"
REMOTE_ARCHIVE="${REMOTE_PATH%/}/${ARCHIVE_NAME}"

for required_command in docker scp ssh; do
    if ! command -v "${required_command}" >/dev/null 2>&1; then
        echo "Missing required command: ${required_command}" >&2
        exit 1
    fi
done

echo "Building backend image ${IMAGE_TAG} from ${BACKEND_CONTEXT}"
docker build --tag "${IMAGE_TAG}" "${BACKEND_CONTEXT}"

echo "Saving ${IMAGE_TAG} to ${LOCAL_ARCHIVE}"
docker save --output "${LOCAL_ARCHIVE}" "${IMAGE_TAG}"

echo "Copying ${LOCAL_ARCHIVE} to ${REMOTE_HOST}:${REMOTE_ARCHIVE}"
scp "${LOCAL_ARCHIVE}" "${REMOTE_HOST}:${REMOTE_ARCHIVE}"

echo "Loading ${IMAGE_TAG} on ${REMOTE_HOST}"
ssh "${REMOTE_HOST}" "docker load -i ${REMOTE_ARCHIVE}"

echo "Done. ${IMAGE_TAG} is available on ${REMOTE_HOST}."
