import httpx
from fastapi import HTTPException

from .config import settings


async def rest(path: str, token: str, method="GET", data=None):
    cfg = settings()
    async with httpx.AsyncClient(timeout=25) as client:
        result = await client.request(
            method,
            f"{cfg.supabase_url}/rest/v1/{path}",
            headers={
                "apikey": cfg.supabase_anon_key,
                "Authorization": f"Bearer {token}",
                "Prefer": "return=representation",
            },
            json=data,
        )
    if result.is_error:
        # Return Postgres business validation errors, never internal service details.
        detail = result.json().get("message", "Thao tác dữ liệu thất bại")
        raise HTTPException(403 if result.status_code in (401, 403) else 400, detail)
    return result.json() if result.content else None


async def service_rpc(name: str, data: dict):
    cfg = settings()
    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.post(
            f"{cfg.supabase_url}/rest/v1/rpc/{name}",
            headers={
                "apikey": cfg.supabase_service_role_key,
                "Authorization": f"Bearer {cfg.supabase_service_role_key}",
            },
            json=data,
        )
    if response.is_error:
        raise HTTPException(400, response.json().get("message", "Không thể lưu thay đổi"))
    return response.json() if response.content else None
