FROM python:3.12-slim
WORKDIR /app
COPY local/requirements.lock /app/requirements.lock
RUN pip install --no-cache-dir -r requirements.lock
COPY local/server.py local/index.html local/ui.js local/headers.js local/report.js /app/local/
COPY style.css /app/
USER 65532:65532
CMD ["python", "-m", "uvicorn", "local.server:app", "--host", "0.0.0.0", "--port", "8765", "--no-proxy-headers", "--no-access-log"]
