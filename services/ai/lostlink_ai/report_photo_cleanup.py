"""Remove private report photos queued by the report deletion transaction."""

import asyncio
import logging

import httpx

from .config import settings

log = logging.getLogger(__name__)


async def delete_queued_photos(client: httpx.AsyncClient) -> bool:
    queue = "/rest/v1/report_photo_deletions"
    pending = await client.get(queue, params={"select": "id,object_path", "order": "id", "limit": 100})
    if pending.status_code == 404:  # Allows the API to start before the migration is applied.
        return False
    pending.raise_for_status()
    rows = pending.json()
    if not rows:
        return False
    # Storage's bulk remove also succeeds when a previous attempt already removed the objects.
    removed = await client.request(
        "DELETE",
        "/storage/v1/object/report-photos",
        json={"prefixes": [row["object_path"] for row in rows]},
    )
    removed.raise_for_status()
    ids = ",".join(str(row["id"]) for row in rows)
    acknowledged = await client.delete(queue, params={"id": f"in.({ids})"})
    acknowledged.raise_for_status()
    return True


async def run_report_photo_cleanup():
    cfg = settings()
    async with httpx.AsyncClient(
        base_url=cfg.supabase_url,
        headers={
            "apikey": cfg.supabase_service_role_key,
            "Authorization": f"Bearer {cfg.supabase_service_role_key}",
        },
        timeout=20,
    ) as client:
        while True:
            try:
                if await delete_queued_photos(client):
                    continue
            except httpx.HTTPError:
                log.warning("Queued report photo cleanup failed; will retry")
            await asyncio.sleep(5)
