# TEMPLATE (not executed in this workspace). Build from the PROJECT ROOT:
#   docker build -f deployment/backend.Dockerfile -t cognitive-backend .
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1
WORKDIR /srv/app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

# The dataset loader expects <project root>/datasets next to backend/.
COPY datasets/ ./datasets/
COPY backend/app/ ./backend/app/

WORKDIR /srv/app/backend
EXPOSE 8000
# ENVIRONMENT=production in the mounted .env enforces secure settings at startup.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
