FROM python:3.12-slim
WORKDIR /lab
COPY studio_server.py studio_model.py studio_{PROJECT}.py ./
COPY data/studio-catalog.json ./data/studio-catalog.json
RUN mkdir .studio && chown 65534:65534 .studio
USER 65534:65534
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 8080
CMD ["python3","-B","studio_server.py","--mode","service","--project","{PROJECT}","--port","8080","--bind","0.0.0.0"]
