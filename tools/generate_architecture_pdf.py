from __future__ import annotations

from datetime import date
from pathlib import Path
import textwrap


def pdf_escape(value: str) -> str:
    return value.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')


def normalize_for_pdf(value: str) -> str:
    return value.encode('latin-1', 'replace').decode('latin-1')


def wrap_lines(lines: list[str], width: int = 100) -> list[str]:
    wrapped: list[str] = []
    for line in lines:
        raw = line.rstrip('\n')
        if not raw.strip():
            wrapped.append('')
            continue

        stripped = raw.lstrip()
        indent = raw[: len(raw) - len(stripped)]

        if stripped.startswith('- '):
            body = stripped[2:].strip()
            chunks = textwrap.wrap(
                body,
                width=width,
                initial_indent=f'{indent}- ',
                subsequent_indent=f'{indent}  ',
                break_long_words=False,
                break_on_hyphens=False,
            )
            wrapped.extend(chunks or [f'{indent}-'])
            continue

        if stripped.startswith('1. ') or stripped.startswith('2. ') or stripped.startswith('3. ') or stripped.startswith('4. ') or stripped.startswith('5. '):
            marker, body = stripped.split(' ', 1)
            chunks = textwrap.wrap(
                body,
                width=width,
                initial_indent=f'{indent}{marker} ',
                subsequent_indent=f'{indent}{" " * (len(marker) + 1)}',
                break_long_words=False,
                break_on_hyphens=False,
            )
            wrapped.extend(chunks or [raw])
            continue

        chunks = textwrap.wrap(
            raw,
            width=width,
            break_long_words=False,
            break_on_hyphens=False,
        )
        wrapped.extend(chunks or [''])
    return wrapped


def write_simple_pdf(out_path: Path, title: str, lines: list[str]) -> None:
    page_w = 595
    page_h = 842
    margin_left = 42
    margin_top = 52
    margin_bottom = 44
    line_height = 13
    font_size = 10

    max_lines_per_page = int((page_h - margin_top - margin_bottom) / line_height)
    pages: list[list[str]] = []
    current: list[str] = []
    for line in lines:
        if len(current) >= max_lines_per_page:
            pages.append(current)
            current = []
        current.append(normalize_for_pdf(line))
    if current:
        pages.append(current)
    if not pages:
        pages = [['Document vide']]

    objects: dict[int, bytes] = {}
    objects[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objects[3] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"

    page_ids: list[int] = []
    next_id = 5

    for page_lines in pages:
        page_id = next_id
        content_id = next_id + 1
        next_id += 2

        commands = [
            'BT',
            f'/F1 {font_size} Tf',
            f'{line_height} TL',
            f'{margin_left} {page_h - margin_top} Td',
        ]
        first = True
        for line in page_lines:
            if not first:
                commands.append('T*')
            first = False
            commands.append(f'({pdf_escape(line)}) Tj')
        commands.append('ET')

        stream = '\n'.join(commands).encode('latin-1', 'replace')
        content_obj = b"<< /Length " + str(len(stream)).encode('ascii') + b" >>\nstream\n" + stream + b"\nendstream"

        page_obj = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w} {page_h}] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>"
        ).encode('latin-1', 'replace')

        objects[page_id] = page_obj
        objects[content_id] = content_obj
        page_ids.append(page_id)

    kids = ' '.join(f'{pid} 0 R' for pid in page_ids)
    objects[2] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode('latin-1', 'replace')
    info = (
        f"<< /Title ({pdf_escape(normalize_for_pdf(title))}) "
        f"/Producer (MedPredict documentation generator) "
        f"/Creator (Codex GPT-5) >>"
    )
    objects[4] = info.encode('latin-1', 'replace')

    max_obj = max(objects.keys())
    pdf = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
    offsets = [0]

    for obj_id in range(1, max_obj + 1):
        payload = objects[obj_id]
        offsets.append(len(pdf))
        pdf += f"{obj_id} 0 obj\n".encode('ascii')
        pdf += payload
        pdf += b"\nendobj\n"

    xref_pos = len(pdf)
    pdf += f"xref\n0 {max_obj + 1}\n".encode('ascii')
    pdf += b"0000000000 65535 f \n"
    for off in offsets[1:]:
        pdf += f"{off:010d} 00000 n \n".encode('ascii')

    trailer = (
        f"trailer\n<< /Size {max_obj + 1} /Root 1 0 R /Info 4 0 R >>\n"
        f"startxref\n{xref_pos}\n%%EOF\n"
    )
    pdf += trailer.encode('ascii')

    out_path.write_bytes(pdf)


def build_report_text(today: str) -> str:
    return f"""
MEDPREDICT - DOSSIER TECHNIQUE COMPLET
Architecture, base de donnees, API, IA et guide UML
Date: {today}
Version: 1.0

========================================
1. RESUME EXECUTIF
========================================
MedPredict est une plateforme de gestion intelligente de cabinet medical.
Le systeme combine:
- un frontend React/Vite/Zustand pour l experience utilisateur,
- un backend Django/DRF pour les regles metier, la securite et l API REST,
- un microservice IA Flask + Scikit-learn pour l aide au diagnostic,
- PostgreSQL pour la persistance transactionnelle.

Le projet couvre:
- authentification JWT et gestion des roles,
- CRUD patients,
- planification de rendez-vous avec detection de conflits,
- consultations medicales structurees,
- generation de documents PDF professionnels,
- finalisation des resultats et partage securise au patient,
- statistiques dashboard et analytics IA.

========================================
2. OBJECTIFS DU PROJET
========================================
2.1 Objectifs metier
- Centraliser la gestion du cabinet dans une seule application.
- Reduire les erreurs humaines (agenda, suivi, prescriptions, historique).
- Ameliorer la tracabilite des actions cliniques et administratives.
- Ajouter un module IA d aide a la decision.

2.2 Objectifs techniques
- Construire une architecture modulaire full-stack.
- Exposer une API REST documentee.
- Garantir une separation claire des responsabilites (frontend/backend/IA).
- Integrer RBAC (admin, medecin, secretaire, patient).

========================================
3. ARCHITECTURE GLOBALE
========================================
3.1 Macro architecture (services)
- Service 1: Frontend SPA (React + Vite) - port 3000.
- Service 2: Backend API (Django + DRF) - port 8000.
- Service 3: AI Service (Flask + model RandomForest) - port 5001.
- Service 4: Base de donnees PostgreSQL - port 5432.

3.2 Communication inter-services
- Navigateur -> React SPA.
- React -> Django API via fetch (Bearer JWT).
- Django -> PostgreSQL via psycopg.
- Django -> AI Service via HTTP interne (/predict, /model-info).
- Django -> SMTP pour email de resultats patient.

3.3 Architecture de deploiement (Docker Compose)
- postgres: image postgres:16, volume persistant postgres_data.
- django: build backend/, injecte variables d environnement.
- flask-ai: build ai-service/, execute train.py puis app.py.
- react: build frontend, expose l interface utilisateur.

========================================
4. STRUCTURE DU REPOSITORY
========================================
Racine du projet:
- src/ : frontend React (pages, components, stores, services).
- backend/ : projet Django (apps metier, API DRF, auth JWT).
- ai-service/ : microservice IA (train.py, app.py, dataset, model).
- docs/ : documentation (schemas, rapports, guides).
- docker-compose.yml : orchestration complete.

Backend apps metier:
- apps/users : comptes, roles, profil, administration utilisateurs.
- apps/patients : dossiers patients.
- apps/appointments : rendez-vous et disponibilites.
- apps/consultations : consultations, predictions IA, finalisation resultats.
- apps/prescriptions : ordonnances et generation PDF.
- apps/dashboard : indicateurs metier.
- apps/auditlog : journal d audit.

========================================
5. TECHNOLOGIES UTILISEES
========================================
5.1 Frontend
- React 19
- Vite 6
- TypeScript
- Zustand (store session + theming + data)
- react-router-dom
- Tailwind CSS
- Recharts (analytics)
- lucide-react + motion (UX/UI)

5.2 Backend
- Django 4.2.16
- Django REST Framework 3.15.2
- SimpleJWT 5.4.0
- drf-spectacular 0.28.0 (OpenAPI/Swagger)
- django-cors-headers
- psycopg 3.2.3

5.3 IA
- Flask 3
- scikit-learn 1.5.2
- pandas 2.2.3
- joblib

5.4 Data
- PostgreSQL (transactionnel)
- JSONB logique via JSONField pour symptomes, predictions, items ordonnance

========================================
6. FRONTEND - ARCHITECTURE FONCTIONNELLE
========================================
6.1 Routing principal
- /login
- /register
- /patient (dashboard patient)
- /patient-results (resultats securises via access id)
- /patients
- /appointments
- /consultation
- /consultation/prescription
- /analytics
- /admin
- /settings

6.2 Separation par role (RBAC UI)
- Admin: administration utilisateurs, audit, queue, diagnostics systeme.
- Medecin: consultations, IA, ordonnances, analytics.
- Secretaire: patients + rendez-vous + attribution medecin.
- Patient: portail patient + demande de creneau + suivi resultats.

6.3 Store et session
- Zustand sessionStore persiste email/role/tokens.
- Refresh token automatique sur 401 (hors endpoints bootstrap auth).
- Deconnexion centralisee via forceClearSession().

========================================
7. BACKEND - ARCHITECTURE API ET SECURITE
========================================
7.1 Authentification
- JWT access + refresh.
- SimpleJWT configure dans settings.py.
- Lifetimes longues parametrables via:
  - JWT_ACCESS_LIFETIME_DAYS
  - JWT_REFRESH_LIFETIME_DAYS

7.2 Permissions RBAC
- IsAdmin
- IsMedecin
- IsPatient
- IsSecretaireOrAdmin
- IsSecretaireOrMedecinOrAdmin
- IsAnyMedicalStaffReadOnlyOtherwiseSecretaireOrAdmin

7.3 Endpoints API principaux
AUTH:
- POST /api/auth/token/
- POST /api/auth/token/refresh/
- GET /api/auth/me/
- POST /api/auth/register/
- PATCH /api/auth/profile/
- GET /api/auth/medecins/
- GET/POST /api/auth/admin/users/
- GET/PATCH/DELETE /api/auth/admin/users/{{user_id}}/

PATIENTS:
- GET/POST /api/patients/
- GET/PATCH/DELETE /api/patients/{{id}}/
- GET /api/patients/me/

RENDEZ-VOUS:
- GET/POST /api/appointments/
- GET/PATCH/DELETE /api/appointments/{{id}}/
- GET /api/appointments/availability/?date=YYYY-MM-DD
- GET/POST /api/appointments/patient/

CONSULTATIONS:
- GET/POST /api/consultations/
- GET/PATCH/DELETE /api/consultations/{{id}}/
- POST /api/consultations/{{id}}/finalize-results/
- GET /api/consultations/{{id}}/exam-file/
- POST /api/consultations/ai/predict/

IA GLOBAL:
- POST /api/ai/predict/
- GET /api/ai/model-info/
- GET /api/ai/analytics/?days=90

RESULTATS PUBLICS PATIENT:
- GET /api/public/results/{{access_id}}/

ORDONNANCES:
- GET/POST /api/prescriptions/
- GET/PATCH/DELETE /api/prescriptions/{{id}}/
- GET /api/prescriptions/{{consultation_id}}/pdf/
- GET /api/prescriptions/{{consultation_id}}/pdf-file/

DASHBOARD:
- GET /api/dashboard/stats/

========================================
8. IA - PIPELINE DE CREATION A REALISATION
========================================
8.1 Dataset
Fichier: ai-service/data/symptoms_dataset.csv
- nombre de lignes: 1625
- nombre de maladies: 18
- nombre de features symptomes: 10
- classes examples: Covid-19, Grippe, Rhume, Asthme, Dengue, Paludisme, etc.

8.2 Entrainement
Script: ai-service/train.py
- lit le dataset csv
- separe X(features) et y(disease)
- entraine RandomForestClassifier (400 arbres)
- exporte model bundle dans ai-service/models/rf_model.joblib

Le bundle contient:
- model
- feature_names
- symptom_index
- classes
- disease_profiles

8.3 Inference temps reel
Service Flask: ai-service/app.py
- POST /predict: top 3 predictions + confidence + reasons
- GET /model-info
- GET /health

8.4 Strategie de robustesse
- normalisation des symptomes (synonymes FR/EN)
- matching fuzzy pour orthographes proches
- fallback local cote Django si microservice indisponible
- legal notice systematique: outil d aide, pas un diagnostic final

========================================
9. STRUCTURE COMPLETE DE LA BASE DE DONNEES (POUR UML)
========================================
Important: cette section est la reference principale pour vos diagrammes UML
(class diagram + diagramme de classes metier + diagramme de donnees).

9.1 Enumerations metier
User.role:
- admin
- medecin
- secretaire
- patient

Appointment.status:
- planifie
- confirme
- en_cours
- termine
- annule

Appointment.source:
- staff
- patient

9.2 Tables metier

TABLE users_user
- id : bigint PK
- username : varchar(150), unique
- email : varchar(254)
- first_name : varchar(150)
- last_name : varchar(150)
- password : varchar(128)
- is_active : bool
- is_staff : bool
- is_superuser : bool
- date_joined : datetime
- last_login : datetime nullable
- role : varchar(20), default 'medecin'
- avatar : varchar(path) nullable
Relations:
- 1 user peut etre lie a 0..1 patient profile (si role patient)
- 1 user (medecin) peut etre reference par plusieurs appointments
- 1 user peut etre acteur de plusieurs audit logs

TABLE patients_patient
- id : bigint PK
- user_id : bigint nullable, unique, FK -> users_user(id), on_delete SET_NULL
- patient_id : varchar(30), unique
- first_name : varchar(100)
- last_name : varchar(100)
- email : varchar(254)
- phone : varchar(30)
- date_of_birth : date nullable
- blood_group : varchar(10)
- allergies : text
- history : text
- is_active : bool
- created_at : datetime
- updated_at : datetime
Relations:
- 1 patient -> N appointments
- 1 patient -> N consultations

TABLE appointments_appointment
- id : bigint PK
- patient_id : bigint FK -> patients_patient(id), on_delete CASCADE
- doctor_id : bigint nullable FK -> users_user(id), on_delete PROTECT, role medecin requis
- starts_at : datetime
- ends_at : datetime
- reason : varchar(255)
- status : varchar(20)
- notes : text
- source : varchar(20), default 'staff'
- requested_by_email : email
- patient_symptoms : text
- patient_concerns : text
- created_at : datetime
Regles metier:
- starts_at < ends_at
- pas de conflit sur un meme patient
- pas de conflit sur un meme medecin
- pour source=patient: creneau global deja occupe interdit

TABLE consultations_consultation
- id : bigint PK
- patient_id : bigint FK -> patients_patient(id), on_delete CASCADE
- symptoms : JSON
- clinical_exam : text
- exam_document : varchar(path) nullable (PDF)
- diagnosis : varchar(255)
- doctor_notes : text
- ai_predictions : JSON
- is_finalized : bool
- finalized_at : datetime nullable
- created_at : datetime
- updated_at : datetime
Regles metier:
- document examen accepte uniquement en PDF
- ai_predictions recalculees a la creation/mise a jour des symptomes

TABLE consultations_consultationresultaccess
- id : bigint PK
- consultation_id : bigint unique FK -> consultations_consultation(id), on_delete CASCADE
- access_id : varchar(64), unique, indexe
- expires_at : datetime
- is_active : bool
- last_sent_at : datetime nullable
- last_viewed_at : datetime nullable
- views_count : int >= 0
- created_at : datetime
- updated_at : datetime
Role:
- lien securise pour consultation finalisee, partage patient

TABLE prescriptions_prescription
- id : bigint PK
- consultation_id : bigint unique FK -> consultations_consultation(id), on_delete CASCADE
- items : JSON
- created_at : datetime
Role:
- ordonnance associee 1:1 a une consultation

TABLE auditlog_auditlog
- id : bigint PK
- actor_id : bigint nullable FK -> users_user(id), on_delete SET_NULL
- action : varchar(120)
- target : varchar(255)
- details : text
- created_at : datetime
Role:
- tracabilite administrative et metier

9.3 Tables techniques Django (standard)
- django_migrations
- django_content_type
- auth_permission
- auth_group
- django_admin_log
- django_session
- tables M2M users_user_groups et users_user_user_permissions

9.4 Cardinalites UML (a reutiliser telles quelles)
- User "1" -- "0..1" Patient
- Patient "1" -- "0..*" Appointment
- User(medecin) "1" -- "0..*" Appointment (doctor)
- Patient "1" -- "0..*" Consultation
- Consultation "1" -- "0..1" Prescription
- Consultation "1" -- "0..1" ConsultationResultAccess
- User "1" -- "0..*" AuditLog

========================================
10. MODELE LOGIQUE SQL (SQUELETTE POUR UML/ERD)
========================================
CREATE TABLE users_user (... role, avatar, ...);
CREATE TABLE patients_patient (... user_id UNIQUE NULL REFERENCES users_user ON DELETE SET NULL ...);
CREATE TABLE appointments_appointment (... patient_id REFERENCES patients_patient ON DELETE CASCADE,
                                      doctor_id REFERENCES users_user ON DELETE PROTECT ...);
CREATE TABLE consultations_consultation (... patient_id REFERENCES patients_patient ON DELETE CASCADE ...);
CREATE TABLE consultations_consultationresultaccess (... consultation_id UNIQUE REFERENCES consultations_consultation ON DELETE CASCADE ...);
CREATE TABLE prescriptions_prescription (... consultation_id UNIQUE REFERENCES consultations_consultation ON DELETE CASCADE ...);
CREATE TABLE auditlog_auditlog (... actor_id REFERENCES users_user ON DELETE SET NULL ...);

========================================
11. GUIDE UML COMPLET (QUE DESSINER)
========================================
11.1 Diagramme de cas d utilisation
Acteurs:
- Admin
- Medecin
- Secretaire
- Patient
- Service IA (acteur systeme externe)
- SMTP (acteur systeme externe)

Cas d utilisation minimum:
- S authentifier
- Gerer utilisateurs (admin)
- Gerer patients (secretaire/medecin)
- Planifier rendez-vous (secretaire)
- Demander rendez-vous (patient)
- Attribuer un medecin a une demande (secretaire)
- Saisir consultation (medecin)
- Lancer prediction IA (medecin)
- Finaliser resultats + email patient (medecin)
- Generer ordonnance PDF (medecin)
- Consulter resultats via access id (patient)

11.2 Diagramme de classes (metier)
Classes:
- User
- Patient
- Appointment
- Consultation
- ConsultationResultAccess
- Prescription
- AuditLog

Ajoutez:
- attributs principaux de chaque classe (cf section base de donnees)
- cardinalites exactes (cf section 9.4)
- enums UserRole, AppointmentStatus, AppointmentSource

11.3 Diagrammes de sequence recommandes
Sequence A - Connexion JWT
1. Frontend -> API /auth/token
2. API -> DB verification user/password
3. API -> Frontend access+refresh
4. Frontend -> API /auth/me
5. API -> Frontend profil role

Sequence B - Demande patient puis attribution secretaire
1. Patient -> Frontend portal (date/heure/objectif/symptomes)
2. Frontend -> API POST /appointments/patient
3. API -> DB creation appointment source=patient
4. Secretaire ouvre planning
5. Secretaire -> API PATCH /appointments/{{id}} (doctor,status)
6. API -> DB update

Sequence C - Finalisation consultation + envoi lien securise
1. Medecin -> API POST /consultations/{{id}}/finalize-results
2. API marque consultation finalisee
3. API cree/maj ConsultationResultAccess
4. API envoie email SMTP
5. Patient accede au lien /patient-results?id=...
6. Frontend -> API /public/results/{{access_id}}

11.4 Diagramme d activite
Workflow consultation:
Selection patient -> saisie symptomes -> prediction IA -> diagnostic medecin ->
ajout document examen PDF -> sauvegarde -> finalisation -> partage patient.

11.5 Diagramme de deploiement
Noeuds:
- Client Browser
- Node React (Vite dev ou build)
- Node Django API
- Node Flask AI
- Node PostgreSQL
- SMTP server

Liaisons:
- HTTPS/HTTP Browser <-> React
- HTTP React <-> Django
- TCP Django <-> PostgreSQL
- HTTP Django <-> Flask AI
- SMTP Django -> serveur mail

11.6 Diagramme de composants
Composants frontend:
- pages
- stores (session, theme)
- data provider
- service API

Composants backend:
- users
- patients
- appointments
- consultations
- prescriptions
- dashboard
- auditlog

Composant IA:
- model runtime
- endpoints predict/model-info/health
- training pipeline

========================================
12. FLUX METIER DETAILLES
========================================
12.1 Flux patient
- connexion role patient
- consultation des creneaux dispo/occupes
- envoi demande de rendez-vous (objectif + symptomes + preoccupations)
- attente attribution medecin par secretaire
- reception et consultation securisee des resultats

12.2 Flux secretaire
- creation/edition patients
- reception des demandes patient
- attribution du medecin adapte
- confirmation/annulation des rendez-vous

12.3 Flux medecin
- ouverture planning et dossiers
- saisie consultation + examen clinique
- analyse IA en support
- generation ordonnance PDF
- finalisation resultats + envoi email patient

12.4 Flux admin
- creation/edition/suppression comptes
- supervision audit
- diagnostic systeme

========================================
13. SECURITE ET CONFORMITE
========================================
- Auth JWT pour API REST.
- RBAC strict par role.
- Compte patient separe du staff.
- Access id aleatoire pour consultation finalisee (resultats publics limites).
- Expiration des liens de resultats (RESULT_ACCESS_EXPIRY_DAYS).
- Journaux d audit metier.
- CORS controle par variables.
- Documents examen limites au format PDF.

Recommandations production:
- DJANGO_DEBUG=0
- SECRET_KEY et JWT_SIGNING_KEY robustes (>=32 chars)
- HTTPS obligatoire
- rotation des secrets
- sauvegardes PostgreSQL planifiees
- supervision erreurs API

========================================
14. COMMANDES DE MISE EN ROUTE
========================================
14.1 Docker (recommande)
- docker-compose up --build
- Frontend: http://localhost:3000
- Backend:  http://localhost:8000
- Swagger:  http://localhost:8000/api/docs/
- AI:       http://localhost:5001/health

14.2 Mode local (sans Docker)
Backend:
1. cd backend
2. python -m venv .venv
3. .\\.venv\\Scripts\\Activate.ps1
4. python -m pip install -r requirements.txt
5. copier .env.example vers .env et adapter DB
6. python manage.py migrate
7. python manage.py seed_demo
8. python manage.py runserver

Frontend:
1. npm install
2. npm run dev

AI service:
1. cd ai-service
2. python -m venv .venv
3. .\\.venv\\Scripts\\Activate.ps1
4. python -m pip install -r requirements.txt
5. python train.py
6. python app.py

========================================
15. STRATEGIE DE TESTS ET QUALITE
========================================
- Tests backend Django (apps metier + services).
- Validation type frontend via TypeScript (npx tsc --noEmit).
- Tests API manuels via Swagger.
- Tests fonctionnels role par role (admin/medecin/secretaire/patient).
- Verification de non regression PDF (ordonnance/exam/resultats).

Checklist acceptance:
- CRUD patient fonctionnel
- CRUD rendez-vous avec conflits bloquants
- consultation + IA + sauvegarde fonctionnelle
- generation PDF fonctionnelle
- partage resultat patient securise fonctionnel
- RBAC respecte sur toutes les routes

========================================
16. ROADMAP D AMELIORATION
========================================
- Notifications email/SMS asynchrones (Celery + Redis).
- Historique versionne des consultations et ordonnances.
- Tableau de bord temps reel (WebSocket).
- Export BI (CSV/PDF) plus avance.
- Trailing model quality (precision, recall, drift).
- Chiffrement avance des donnees sensibles.

========================================
ANNEXE A - MAPPING APPS <-> TABLES
========================================
- apps.users -> users_user (+ tables auth associees)
- apps.patients -> patients_patient
- apps.appointments -> appointments_appointment
- apps.consultations -> consultations_consultation, consultations_consultationresultaccess
- apps.prescriptions -> prescriptions_prescription
- apps.auditlog -> auditlog_auditlog
- apps.dashboard -> lecture agregats (pas de table propre)

========================================
ANNEXE B - DONNEES UML PRATIQUES (COPIER/COLLER)
========================================
Classes:
- User(id, username, email, first_name, last_name, role, avatar, is_active)
- Patient(id, patient_id, first_name, last_name, email, phone, blood_group, allergies, history, user_id)
- Appointment(id, patient_id, doctor_id, starts_at, ends_at, reason, status, source, patient_symptoms, patient_concerns)
- Consultation(id, patient_id, symptoms, clinical_exam, exam_document, diagnosis, doctor_notes, ai_predictions, is_finalized, finalized_at)
- ConsultationResultAccess(id, consultation_id, access_id, expires_at, is_active, views_count)
- Prescription(id, consultation_id, items)
- AuditLog(id, actor_id, action, target, details, created_at)

Associations:
- User 1 --- 0..1 Patient
- Patient 1 --- 0..* Appointment
- User(Medecin) 1 --- 0..* Appointment
- Patient 1 --- 0..* Consultation
- Consultation 1 --- 0..1 Prescription
- Consultation 1 --- 0..1 ConsultationResultAccess
- User 1 --- 0..* AuditLog

FIN DU DOSSIER
""".strip() + "\n"


def main() -> None:
    today = date.today().strftime('%d/%m/%Y')
    report_text = build_report_text(today)

    docs_dir = Path('docs')
    docs_dir.mkdir(parents=True, exist_ok=True)

    md_path = docs_dir / 'MedPredict_Dossier_Architecture_UML.md'
    pdf_path = docs_dir / 'MedPredict_Dossier_Architecture_UML.pdf'

    md_path.write_text(report_text, encoding='utf-8')

    raw_lines = report_text.splitlines()
    wrapped = wrap_lines(raw_lines, width=100)
    write_simple_pdf(pdf_path, 'MedPredict - Dossier Architecture UML', wrapped)

    print(f'Markdown generated: {md_path}')
    print(f'PDF generated: {pdf_path}')


if __name__ == '__main__':
    main()
