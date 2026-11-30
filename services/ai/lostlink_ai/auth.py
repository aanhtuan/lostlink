from dataclasses import dataclass

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .backend import rest
from .config import settings

bearer = HTTPBearer(auto_error=False)


@dataclass
class Identity:
    user_id: str
    token: str


async def identity(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> Identity:
    if not credentials:
        raise HTTPException(401, "Vui lòng đăng nhập")
    cfg = settings()
    async with httpx.AsyncClient(timeout=10) as client:
        result = await client.get(
            f"{cfg.supabase_url}/auth/v1/user",
            headers={"apikey": cfg.supabase_anon_key, "Authorization": f"Bearer {credentials.credentials}"},
        )
    if result.status_code != 200:
        raise HTTPException(401, "Phiên đăng nhập không hợp lệ")
    user = result.json()
    if not user.get("email_confirmed_at"):
        raise HTTPException(403, "Vui lòng xác thực email")
    if not await rest("rpc/is_active", credentials.credentials, "POST", {}):
        raise HTTPException(403, "Tài khoản đã bị tạm khóa")
    return Identity(user["id"], credentials.credentials)
