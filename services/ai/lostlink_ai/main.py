import asyncio
import hmac
import threading
import uuid
from contextlib import asynccontextmanager, suppress

import httpx
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

from .auth import Identity, identity
from .backend import rest
from .config import settings
from .embedding import embedder, vector_literal
from .journey import router as journey_router
from .journey_route import router as journey_route_router
from .media import read_upload, router, storage
from .report_photo_cleanup import run_report_photo_cleanup


@asynccontextmanager
async def lifespan(app):
    stop_event = threading.Event()
    thread = None
    if settings().worker_enabled:
        from .worker import tick

        def process_queue():
            while not stop_event.is_set():
                try:
                    worked = tick()
                except Exception:
                    worked = False
                if not worked:
                    stop_event.wait(3)

        thread = threading.Thread(target=process_queue, name="lostlink-worker", daemon=True)
        thread.start()
    cleanup = None
    if settings().supabase_service_role_key:
        cleanup = asyncio.create_task(run_report_photo_cleanup())
    try:
        yield
    finally:
        if cleanup:
            cleanup.cancel()
            with suppress(asyncio.CancelledError):
                await cleanup
        stop_event.set()
        if thread:
            thread.join(timeout=5)


app = FastAPI(title="LostLink API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings().allowed_origins.split(","),
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(router)
app.include_router(journey_router)
app.include_router(journey_route_router)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": bool(embedder.cache_info().currsize),
        "ai_enabled": settings().model_enabled,
    }


@app.post("/search")
async def search(
    text: str = Form(""),
    kind: str | None = Form(None),
    category: str | None = Form(None),
    area: str | None = Form(None),
    limit: int = Form(5),
    photo: UploadFile | None = File(None),
    who: Identity = Depends(identity),
):
    if len(text) > 3000 or (kind and kind not in ("LOST", "FOUND")) or limit < 1 or limit > 24:
        raise HTTPException(422, "Nội dung tìm kiếm không hợp lệ")
    if not text.strip() and photo is None:
        raise HTTPException(422, "Nhập mô tả hoặc chọn ảnh")
    photos = [await read_upload(photo)] if photo else []
    try:
        model = await run_in_threadpool(embedder)
        vector, image_vec, text_vec = await run_in_threadpool(model.embed, text, photos)
    except Exception as exc:
        raise HTTPException(503, "AI tạm ngừng; bạn vẫn có thể tìm bằng từ khóa và bộ lọc") from exc
    rows = await rest(
        "rpc/semantic_search",
        who.token,
        "POST",
        {
            "p_vector": vector_literal(vector),
            "p_image_vector": vector_literal(image_vec),
            "p_text_vector": vector_literal(text_vec),
            "p_query": text.strip() or None,
            "p_kind": kind,
            "p_category": category,
            "p_area": area,
            "p_model": model.revision,
            "p_limit": limit,
        },
    )
    return {
        "results": rows,
        "model": model.revision,
        "notice": "Gợi ý liên quan, không xác nhận quyền sở hữu",
    }


@app.post("/analyze-photo")
async def analyze_photo(
    photo: UploadFile = File(...),
    who: Identity = Depends(identity),
):
    raw = await read_upload(photo)
    try:
        model = await run_in_threadpool(embedder)
        result = await run_in_threadpool(model.analyze_photo, raw)
    except Exception as exc:
        raise HTTPException(503, "AI tạm ngừng; bạn vẫn có thể chọn loại đồ vật thủ công") from exc
    return result


@app.get("/internal/report-photo/{report_id}/{media_id}")
async def worker_photo(report_id: uuid.UUID, media_id: uuid.UUID, x_worker_token: str = Header("")):
    cfg = settings()
    if not cfg.worker_storage_token or not hmac.compare_digest(x_worker_token, cfg.worker_storage_token):
        raise HTTPException(403, "Forbidden")
    # This route cannot fetch claim-evidence even with a valid worker credential.
    async with httpx.AsyncClient(timeout=15) as client:
        result = await client.get(
            f"{cfg.supabase_url}/rest/v1/media",
            params={"report_id": f"eq.{report_id}", "id": f"eq.{media_id}", "select": "object_path"},
            headers={
                "apikey": cfg.supabase_service_role_key,
                "Authorization": f"Bearer {cfg.supabase_service_role_key}",
            },
        )
    if result.status_code != 200 or not result.json():
        raise HTTPException(404, "Not found")
    return Response(
        await storage("GET", "report-photos", result.json()[0]["object_path"]), media_type="image/jpeg"
    )
