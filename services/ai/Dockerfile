FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.12.19 /uv /usr/local/bin/uv
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-vie \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY lostlink_ai ./lostlink_ai
RUN uv sync --frozen --no-dev
RUN useradd --create-home --uid 10001 lostlink && mkdir -p /models && chown lostlink /models
USER lostlink
ENV HF_HOME=/models PYTHONUNBUFFERED=1 WORKER_ENABLED=true
EXPOSE 8008
CMD ["uv", "run", "--no-sync", "uvicorn", "lostlink_ai.main:app", "--host", "0.0.0.0", "--port", "8008", "--workers", "1", "--no-access-log"]
