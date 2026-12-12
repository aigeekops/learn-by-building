FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt && mkdir /data && chown 10001 /data
COPY api.py editorial.py support.py model.py editorial.json handbook.json ./
COPY studio ./studio
ENV LBB_DATABASE=/data/workshop.sqlite3
USER 10001
CMD ["python", "-m", "uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
