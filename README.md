# MedPredict - Smart Medical Office

Projet full-stack conforme au cahier des charges:
- Frontend: React + Vite + Zustand
- Backend: Django + DRF + JWT
- IA: Flask + Scikit-learn (RandomForest)
- DB: PostgreSQL
- Orchestration: Docker Compose

## Demarrage rapide (Docker)
```bash
docker-compose up --build
```

Services:
- Frontend React: `http://localhost:3000`
- Backend Django: `http://localhost:8000`
- Swagger API: `http://localhost:8000/api/docs/`
- IA Flask: `http://localhost:5001/health`
- PostgreSQL: `localhost:5432`

## Demarrage local recommande (sans Docker)
Ouvrir 3 terminaux:

Terminal 1 - Backend Django
```powershell
cd "C:\ISGA 2CI\PROJET FIN D'ANNEE 2026\medpredict\backend"
.\.venv\Scripts\Activate.ps1
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

Terminal 2 - Frontend React
```powershell
cd "C:\ISGA 2CI\PROJET FIN D'ANNEE 2026\medpredict"
npm install
npm run dev
```

Terminal 3 - Microservice IA
```powershell
cd "C:\ISGA 2CI\PROJET FIN D'ANNEE 2026\medpredict\ai-service"
.\.venv\Scripts\Activate.ps1
python app.py
```

Ensuite ouvrir `http://localhost:3000`.

## Comptes demo
Execute apres migrations backend:
```bash
cd backend
python manage.py seed_demo
```

Identifiants:
- `admin@medpredict.local` / `Admin123!`
- `medecin@medpredict.local` / `Medecin123!`
- `secretaire@medpredict.local` / `Secretaire123!`

## Fonctionnalites implementees
- Auth JWT + roles (Admin / Medecin / Secretaire)
- Patients CRUD + recherche
- Rendez-vous CRUD + validation conflits horaires
- Consultations + stockage predictions IA
- Ordonnances + endpoint PDF
- Dashboard stats (consultations, taux honore, pathologies frequentes, usage IA)
- Frontend responsive + routing coherent + RBAC
- Persistance reelle PostgreSQL en mode API (mode par defaut)
- Mode degrade frontend (`mock`) activable seulement pour debug

## Structure
- `src/`: frontend React
- `backend/`: API Django + DRF
- `ai-service/`: microservice IA Flask + entrainement
- `docker-compose.yml`: stack complete
- `docs/DATABASE_SCHEMA.md`: schema logique de la base

## Variables frontend
Voir `.env.example`:
- `VITE_API_BASE_URL`
- `VITE_API_TIMEOUT_MS`
- `VITE_ENABLE_MOCK_MODE`

## Tests
- Frontend:
```bash
npm run lint
npm run build
```

- Backend:
```bash
cd backend
python manage.py test
```

## API principales
- `POST /api/auth/token/`
- `POST /api/auth/register/`
- `GET /api/auth/me/`
- `PATCH /api/auth/profile/`
- `GET/POST /api/auth/admin/users/`
- `PATCH/DELETE /api/auth/admin/users/{user_id}/`
- `GET/POST/PATCH/DELETE /api/patients/`
- `GET/POST /api/appointments/`
- `GET/POST /api/consultations/`
- `POST /api/ai/predict/`
- `GET /api/prescriptions/{consultation_id}/pdf/`
- `GET /api/dashboard/stats/`

## Google OAuth2 (connexion)
1. Creer un client OAuth 2.0 Web dans Google Cloud Console.
2. Ajouter vos origines autorisees (ex: `http://localhost:3000`).
3. Mettre l'ID client dans `.env` frontend: `VITE_GOOGLE_CLIENT_ID=...`.
4. Mettre le meme ID client dans `backend/.env`: `GOOGLE_OAUTH_CLIENT_IDS=...`.
5. Redemarrer frontend + backend.

Endpoint backend utilise: `POST /api/auth/google/`.
