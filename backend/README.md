# MedPredict Backend (Django + DRF)

## Setup local (Windows PowerShell)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Adaptez POSTGRES_* a votre instance locale PostgreSQL
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

Important:
- PostgreSQL doit etre demarre avant `python manage.py runserver`.
- Le frontend React doit aussi etre lance depuis la racine du projet avec `npm run dev`.
- Le microservice IA se lance depuis `ai-service` avec `python app.py`.

## Setup local (Linux/macOS)
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Adaptez POSTGRES_* a votre instance locale PostgreSQL
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

## Notes DB importantes
- En local natif, utilisez `POSTGRES_HOST=127.0.0.1` (ou `localhost`).
- En Docker Compose, utilisez `POSTGRES_HOST=postgres`.

## API docs
- Swagger: `http://localhost:8000/api/docs/`
- OpenAPI: `http://localhost:8000/api/schema/`

## Auth
- JWT pair: `POST /api/auth/token/`
- Refresh: `POST /api/auth/token/refresh/`
- Me: `GET /api/auth/me/`

## Comptes demo (`seed_demo`)
- Admin: `admin@medpredict.local` / `Admin123!`
- Medecin: `medecin@medpredict.local` / `Medecin123!`
- Secretaire: `secretaire@medpredict.local` / `Secretaire123!`

## Tests
```bash
python manage.py test
```
