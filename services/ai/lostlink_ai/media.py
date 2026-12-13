import io
import warnings
from base64 import b64encode
from urllib.parse import quote
from uuid import UUID, uuid4

import httpx
from anyio import CapacityLimiter, to_thread
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from .auth import Identity, identity
from .backend import rest, service_rpc
from .config import settings
from .redaction import Masks, flatten, inspect

router = APIRouter()
OCR_LIMIT = CapacityLimiter(2)
MAX_BYTES = 8 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 24_000_000


def normalize_image(data: bytes) -> bytes:
    if not data or len(data) > MAX_BYTES:
        raise ValueError("Ảnh phải nhỏ hơn hoặc bằng 8 MB")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as original:
                original.load()
                image = ImageOps.exif_transpose(original).convert("RGB")
                image.thumbnail((1600, 1600))
                output = io.BytesIO()
                image.save(output, "JPEG", quality=85, optimize=True)
                return output.getvalue()
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ) as exc:
        raise ValueError("Tệp ảnh không hợp lệ hoặc quá lớn") from exc


async def read_upload(file: UploadFile) -> bytes:
    data = await file.read(MAX_BYTES + 1)
    try:
        return await run_in_threadpool(normalize_image, data)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


async def storage(method: str, bucket: str, path: str, data: bytes | None = None) -> bytes:
    cfg = settings()
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.request(
            method,
            f"{cfg.supabase_url}/storage/v1/object/{bucket}/{quote(path, safe='/')}",
            headers={
                "apikey": cfg.supabase_service_role_key,
                "Authorization": f"Bearer {cfg.supabase_service_role_key}",
                "Content-Type": "image/jpeg",
            },
            content=data,
        )
    if response.is_error:
        raise HTTPException(503, "Kho ảnh tạm thời chưa sẵn sàng")
    return response.content


@router.post("/photo-privacy/inspect")
async def inspect_photo(file: UploadFile = File(), who: Identity = Depends(identity)):
    info = await to_thread.run_sync(inspect, await read_upload(file), limiter=OCR_LIMIT)
    return JSONResponse(jsonable_encoder(info), headers={"Cache-Control": "private, no-store"})


@router.post("/photo-privacy/flatten")
async def flatten_photo(
    file: UploadFile = File(),
    masks: str = Form(),
    who: Identity = Depends(identity),
):
    if len(masks) > 10_000:
        raise HTTPException(422, "Vùng che không hợp lệ")
    try:
        regions = Masks.model_validate_json(masks).regions
    except ValidationError as exc:
        raise HTTPException(422, "Vùng che không hợp lệ") from exc
    data = await run_in_threadpool(flatten, await read_upload(file), regions)
    return JSONResponse(
        {"jpeg": b64encode(data).decode("ascii")}, headers={"Cache-Control": "private, no-store"}
    )


@router.post("/media")
async def upload_media(
    file: UploadFile = File(),
    report_id: UUID | None = Form(None),
    claim_id: UUID | None = Form(None),
    media_id: UUID | None = Form(None),
    who: Identity = Depends(identity),
):
    if (report_id is None) == (claim_id is None):
        raise HTTPException(422, "Chọn một tin hoặc yêu cầu")
    # Check read/ownership before uploading, then atomically revalidate in register_media.
    if report_id:
        rows = await rest(
            f"reports?id=eq.{report_id}&owner_id=eq.{who.user_id}&select=id,status,hidden", who.token
        )
        allowed = rows and rows[0]["status"] == "open" and not rows[0]["hidden"]
    else:
        rows = await rest(f"claims?id=eq.{claim_id}&claimant_id=eq.{who.user_id}&select=id,status", who.token)
        allowed = rows and rows[0]["status"] == "pending"
    if not allowed:
        raise HTTPException(403, "Không có quyền tải ảnh")
    media_id = media_id or uuid4()
    prior = await rest(
        f"media?id=eq.{media_id}&owner_id=eq.{who.user_id}&select=id,report_id,claim_id", who.token
    )
    if prior:
        same_target = prior[0]["report_id"] == (str(report_id) if report_id else None) and prior[0][
            "claim_id"
        ] == (str(claim_id) if claim_id else None)
        if not same_target:
            raise HTTPException(409, "Khóa ảnh thuộc nội dung khác")
        return {"id": str(media_id)}
    data = await read_upload(file)
    path = f"{who.user_id}/{uuid4()}.jpg"
    bucket = "report-photos" if report_id else "claim-evidence"
    await storage("POST", bucket, path, data)
    try:
        await service_rpc(
            "register_media",
            {
                "p_user": who.user_id,
                "p_id": str(media_id),
                "p_report": str(report_id) if report_id else None,
                "p_claim": str(claim_id) if claim_id else None,
                "p_path": path,
            },
        )
    except Exception:
        await storage("DELETE", bucket, path)
        # A concurrent retry may already have registered this client media ID.
        prior = await rest(
            f"media?id=eq.{media_id}&owner_id=eq.{who.user_id}&select=id,report_id,claim_id", who.token
        )
        if (
            prior
            and prior[0]["report_id"] == (str(report_id) if report_id else None)
            and prior[0]["claim_id"] == (str(claim_id) if claim_id else None)
        ):
            return {"id": str(media_id)}
        raise
    return {"id": str(media_id)}


@router.get("/media/{media_id}")
async def get_media(media_id: UUID, who: Identity = Depends(identity)):
    rows = await rest(f"media?id=eq.{media_id}&select=object_path,report_id", who.token)
    if not rows:
        raise HTTPException(404, "Không tìm thấy ảnh")
    item = rows[0]
    data = await storage(
        "GET", "report-photos" if item["report_id"] else "claim-evidence", item["object_path"]
    )
    return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


@router.delete("/media/{media_id}")
async def delete_media(media_id: UUID, who: Identity = Depends(identity)):
    rows = await rest(f"media?id=eq.{media_id}&owner_id=eq.{who.user_id}&select=report_id", who.token)
    if not rows:
        raise HTTPException(404, "Không tìm thấy ảnh")
    path = await service_rpc("remove_media", {"p_user": who.user_id, "p_id": str(media_id)})
    # Revocation precedes best-effort object cleanup; unreachable orphan is private.
    try:
        await storage("DELETE", "report-photos" if rows[0]["report_id"] else "claim-evidence", path)
    except HTTPException:
        pass
    return {"deleted": True}
