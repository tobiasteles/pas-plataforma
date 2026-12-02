FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PORT=8001
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# não roda como root (o serviço só escreve em /tmp)
RUN useradd --create-home --uid 10001 extrator
USER extrator
# Defina EXTRATOR_KEY na plataforma: sem ela o serviço só aceita conexões de dentro do próprio contêiner.
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT}"]
