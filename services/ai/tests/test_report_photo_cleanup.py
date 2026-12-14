import asyncio
import json

import httpx
import pytest
from lostlink_ai.report_photo_cleanup import delete_queued_photos


def test_cleanup_keeps_queue_on_failure_and_accepts_already_absent_objects():
    path = "synthetic-user/photo.jpg"
    calls = []

    def route(request):
        calls.append(request.method)
        if request.method == "GET":
            return httpx.Response(200, json=[{"id": 1, "object_path": path}])
        if request.url.path == "/storage/v1/object/report-photos":
            assert json.loads(request.content) == {"prefixes": [path]}
            if len(calls) == 2:
                return httpx.Response(503)
            return httpx.Response(200, json=[])
        assert request.url.path == "/rest/v1/report_photo_deletions"
        assert request.url.params["id"] == "in.(1)"
        return httpx.Response(204)

    async def exercise():
        async with httpx.AsyncClient(base_url="http://storage.test", transport=httpx.MockTransport(route)) as client:
            with pytest.raises(httpx.HTTPStatusError, match="503"):
                await delete_queued_photos(client)
            assert calls == ["GET", "DELETE"]
            assert await delete_queued_photos(client)
            assert calls == ["GET", "DELETE", "GET", "DELETE", "DELETE"]

    asyncio.run(exercise())
