# 🛡️ Safety Audit Platform (Enterprise Compliance System)

A robust, full-stack web platform designed for conducting **Electrical & Fire Safety Audits** at scale. This system digitizes the entire audit lifecycle—from dispatching checklists to generating final compliance reports—enhanced by **AI-powered risk validation** and **Offline capabilities**.

![Status](https://img.shields.io/badge/Status-Production%20Ready-green)
![Tech](https://img.shields.io/badge/Stack-PERN-blue)
![AI](https://img.shields.io/badge/AI-GPT--4o-orange)

## 🚀 Key Features

### 👨‍💼 **Admin Command Center**
* **Dynamic Dispatch:** Create audits by uploading site-specific CSV checklists.
* **Live Monitoring:** Track audit progress, auditor location, and completion status in real-time.
* **Team Management:** Create and manage Auditors and Quality Engineers (QE) with secure role-based access.
* **Automated Reporting:** Generate client-ready Excel (`.xlsx`) reports with embedded evidence photos and AI findings.

### 👷 **Auditor Mobile App (PWA)**
* **Offline-First:** Full functionality without internet. Data syncs automatically when connection is restored.
* **Evidence Gallery:** Capture multiple photos per observation with auto-compression.
* **Smart Checklist:** Searchable standards (IS/NBC codes), risk categorization, and voice-to-text input.

### 🧠 **AI Integration (GPT-4o)**
* **Auto-Validation:** The system analyzes uploaded images against the specific safety standard to validate the Auditor's risk assessment.
* **Remedial Actions:** Automatically suggests technical fixes for identified hazards.

### 🕵️ **Quality Control (Human-in-the-Loop)**
* **Review Workflow:** Audits enter a "Under Review" state before finalizing.
* **QE Dashboard:** Quality Engineers can edit/override AI findings before the report is published.

---

## 🛠️ Technology Stack

* **Frontend:** React.js (Vite), Tailwind CSS, Lucide Icons.
* **Backend:** Node.js, Express.js.
* **Database:** PostgreSQL (Relational Data & JSONB for AI results).
* **AI Engine:** OpenAI GPT-4o (Vision Capability).
* **Storage:** Local Disk (Production-ready absolute path handling) with `Multer`.
* **Offline DB:** IndexedDB (Client-side storage).
* **Process Management:** PM2 (for EC2 deployment).

---

## ⚙️ Installation & Setup

### 1. Prerequisites
* Node.js (v18 or higher)
* PostgreSQL (v14 or higher)

### 2. Clone the Repository
```bash
git clone [https://github.com/YOUR_USERNAME/safety-audit-platform.git](https://github.com/YOUR_USERNAME/safety-audit-platform.git)
cd safety-audit-platform
```
### 3. Database Setup
1.  Create a PostgreSQL database named `safety_audit_db`.
2.  Run the following SQL commands to initialize the schema:

```sql
-- 1. Users Table (Supports Admin, Auditor, and QE)
CREATE TABLE public.users (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) CHECK (role IN ('Admin', 'Auditor', 'QE')),
    is_active BOOLEAN DEFAULT TRUE
);

-- 2. Audits Table
CREATE TABLE public.audits (
    audit_id SERIAL PRIMARY KEY,
    site_name VARCHAR(100) NOT NULL,
    assigned_qe_id INT REFERENCES public.users(user_id),
    status VARCHAR(20) DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Audit-Auditor Junction Table
CREATE TABLE public.audit_auditors (
    audit_id INT NOT NULL REFERENCES public.audits(audit_id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    PRIMARY KEY (audit_id, user_id)
);

-- 4. Checklist Rules
CREATE TABLE public.audit_checklist_rules (
    rule_id SERIAL PRIMARY KEY,
    audit_id INT REFERENCES public.audits(audit_id) ON DELETE CASCADE,
    s_no INT NOT NULL,
    domain VARCHAR(100),
    relevant_criteria TEXT,
    applicable_standards TEXT,
    default_risk_category VARCHAR(20),
    areas TEXT
);

-- 5. Observations
CREATE TABLE public.observations (
    obs_id SERIAL PRIMARY KEY,
    audit_id INT REFERENCES public.audits(audit_id) ON DELETE CASCADE,
    rule_id INT REFERENCES public.audit_checklist_rules(rule_id),
    visual_observation TEXT,
    compliance_status VARCHAR(10) CHECK (compliance_status IN ('Yes', 'No', 'NA')),
    risk_category VARCHAR(20) CHECK (risk_category IN ('Desirable', 'Non-Critical', 'Critical', 'Ultra-Critical')),
    ai_analysis_json JSONB,
    UNIQUE(audit_id, rule_id)
);

-- 6. Photos Table
CREATE TABLE public.observation_photos (
    photo_id SERIAL PRIMARY KEY,
    obs_id INT REFERENCES public.observations(obs_id) ON DELETE CASCADE,
    photo_url TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- =============================================
-- PERFORMANCE INDEXES (ADDED FOR SCALABILITY)
-- =============================================

-- Speed up loading the checklist for a specific audit
CREATE INDEX idx_rules_audit_id ON public.audit_checklist_rules(audit_id);

-- Speed up dashboard views and observation lookups
CREATE INDEX idx_obs_audit_id ON public.observations(audit_id);
CREATE INDEX idx_obs_rule_id ON public.observations(rule_id);

-- Speed up photo gallery rendering for observations
CREATE INDEX idx_photos_obs_id ON public.observation_photos(obs_id);

-- Speed up the Admin Dashboard query that filters by status or site name
CREATE INDEX idx_audits_status ON public.audits(status);
CREATE INDEX idx_audits_site_name ON public.audits(site_name);

-- Optimization: Updates query statistics after creating indexes
ANALYZE;
```
### 4. Backend Configuration
Create a `.env` file in the `server/` directory to store secrets. **Do not push this file to GitHub.**

```bash
cd server
nano .env
```
```ini
PORT=5000
# Database Config
DB_USER=postgres
DB_HOST=localhost
DB_NAME=safety_audit_db
DB_PASSWORD=your_db_password

# AI Config (OpenAI)
OPENAI_API_KEY=sk-proj-your-actual-openai-key
```
### 5. Install Dependencies
Run these commands to download the required libraries.

```bash
# 1. Install Server Dependencies
cd server
npm install

# 2. Install Client Dependencies
cd ../client
npm install
```
## 🏃‍♂️ Running the Application

### Option A: Development Mode (Hot Reload)
Use this for coding and testing features. Run frontend and backend in separate terminals.

**Terminal 1 (Backend API):**
```bash
cd server
npm start
```
**Terminal 2 (Frontend UI):**
```bash
cd client
npm run dev -- --host
```

### Option B: Production Mode (PM2)
Use this for live deployment on EC2. The backend serves the compiled frontend.
```bash
# 1. Build the React Frontend
cd client
npm run build

# 2. Start the Unified Server with PM2
cd ../server
pm2 start server.js --name "safety-platform"
pm2 save
```

---

## 📖 Usage Guide & Workflows

### Default Credentials
*(Note: Change passwords immediately after deployment)*

| Role | Username | Password | Access Level |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin_user` | `admin123` | Full Access (Dispatch, Team, Reports) |
| **Auditor** | `john_auditor` | `audit123` | Mobile App (Execute Audits) |
| **QE** | `super_qe` | `qe123` | Quality Control (Edit AI findings) |

### Core Workflows

**1. The Audit Lifecycle**
1.  **Dispatch:** Admin uploads a CSV checklist and assigns it to an Auditor.
2.  **Execution:** Auditor works offline/online, taking photos.
3.  **Submission:** Auditor finalizes the audit. Status becomes **"Under Review"**.
4.  **Analysis:** The system triggers GPT-4o to analyze images against standards.
5.  **Quality Check:** A QE or Admin reviews the AI findings and edits if necessary.
6.  **Approval:** Admin clicks "Approve". Status becomes **"Completed"**.
7.  **Reporting:** Admin downloads the final Excel report with images.

**2. Offline Mode**
* The Auditor App automatically detects network loss.
* Data is saved to the device's **IndexedDB**.
* When connection returns, a **"Sync"** button appears to upload pending data.

---

## 📁 Project Structure
<img width="595" height="290" alt="image" src="https://github.com/user-attachments/assets/da3e231e-68eb-45d8-a0a3-e37cf2a1c6fd" />

---

## 🛡️ Security Features
* **Authentication:** Passwords are hashed using `bcrypt` (Salt rounds: 10).
* **Session Management:** Uses `sessionStorage` to ensure sessions expire on tab close.
* **Inactivity Timeout:** Users are auto-logged out after 1 hour of idleness.
* **Role-Based Access Control (RBAC):** API endpoints verify roles (Admin vs. Auditor vs. QE) before processing requests.
* **Secure Headers:** Production server logic hides implementation details.

---

## 📄 License
**Proprietary Software.** Built for Enterprise Safety Compliance.
