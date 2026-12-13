FROM python:3.12-slim
WORKDIR /app
COPY local/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY local/server.py local/index.html local/ui.js /app/local/
COPY style.css /app/
USER 65532:65532
CMD ["python", "-m", "uvicorn", "local.server:app", "--host", "0.0.0.0", "--port", "8765", "--no-proxy-headers", "--no-access-log"]
