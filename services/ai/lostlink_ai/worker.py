"""Durable queue worker. Run: python -m lostlink_ai.worker [--once]."""

import argparse
import logging
import signal
import time

import httpx
import psycopg
from psycopg import sql

from .config import settings
from .embedding import embedder, vector_literal

log = logging.getLogger("lostlink.worker")
running = True


def stop(*_):
    global running
    running = False


def tick() -> bool:
    cfg = settings()
    with psycopg.connect(cfg.database_url, autocommit=True) as db:
        db.execute(sql.SQL("set role {}").format(sql.Identifier(cfg.worker_database_role)))
        job = db.execute("select public.lease_ai_job()").fetchone()[0]
        if not job:
            return False
        if job.get("stale"):
            return True
        try:
            photos = []
            with httpx.Client(timeout=40) as client:
                for photo in job["photos"]:
                    media_id = photo["id"]
                    response = client.get(
                        f"{cfg.api_url}/internal/report-photo/{job['report_id']}/{media_id}",
                        headers={"X-Worker-Token": cfg.worker_storage_token},
                    )
                    response.raise_for_status()
                    photos.append(response.content)
            model = embedder()
            vector, image, text = model.embed(job["title"] + ". " + job["description"], photos)
            accepted = db.execute(
                "select public.finish_ai_job(%s,%s,%s::extensions.vector,%s::extensions.vector,%s::extensions.vector,%s)",
                (
                    job["id"],
                    job["lease_token"],
                    vector_literal(vector),
                    vector_literal(image),
                    vector_literal(text),
                    model.revision,
                ),
            ).fetchone()[0]
            log.info("job=%s committed=%s", job["id"], accepted)
        except Exception:
            # Avoid logging report content, object paths, credentials or private data.
            log.warning("job=%s failed; retry scheduled", job["id"])
            db.execute("select public.fail_ai_job(%s,%s)", (job["id"], job["lease_token"]))
        return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    while running:
        try:
            worked = tick()
        except psycopg.Error:
            log.warning("Database unavailable; will retry")
            worked = False
        if args.once:
            break
        if not worked:
            time.sleep(3)


if __name__ == "__main__":
    main()
