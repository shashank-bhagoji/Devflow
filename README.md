# DevFlow – Production-Ready Team Collaboration & Project Management Platform

![DevFlow Architecture](https://img.shields.io/badge/Architecture-Clean%20Micro--Ready-indigo?style=for-the-badge)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?style=for-the-badge&logo=typescript)
![NodeJS](https://img.shields.io/badge/Node.js-22-green?style=for-the-badge&logo=node.js)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue?style=for-the-badge&logo=postgresql)
![Redis](https://img.shields.io/badge/Redis-7-red?style=for-the-badge&logo=redis)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker)
![Nginx](https://img.shields.io/badge/Nginx-Reverse%20Proxy-009639?style=for-the-badge&logo=nginx)
![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-black?style=for-the-badge&logo=githubactions)

DevFlow is an enterprise-grade project management and collaboration platform engineered for software teams. It provides a real-time Kanban board, team workspace management, role-based access control (RBAC), and persistent audit trails backed by a production-style scalable backend.

---

## 🏗 System Architecture

```mermaid
graph TD
    User["👨‍💻 Developer / User Browser"]
    Nginx["🛡️ Nginx Reverse Proxy (Port 80)"]
    Frontend["💻 React + TypeScript (Vite + Tailwind)"]
    Backend["⚡ Node.js + Express.js + Socket.IO (Port 5000)"]
    PostgreSQL[("🐘 PostgreSQL RDS / Docker")]
    Redis[("⚡ Redis Cache & Sessions")]
    S3[("☁️ AWS S3 File Storage")]

    User -->|HTTP / WebSocket| Nginx
    Nginx -->|Static Assets| Frontend
    Nginx -->|/api/* REST| Backend
    Nginx -->|/socket.io/* WebSocket| Backend
    Backend -->|Prisma ORM| PostgreSQL
    Backend -->|Cache Invalidation & Session| Redis
    Backend -->|Attachments| S3
```

---

## 🚀 Key Features

### 1. User & Team Management
- **JWT & Refresh Token Rotation**: Secure sessions with rotating refresh tokens and rate-limiting.
- **Role-Based Access Control (RBAC)**: Distinct permissions for `ADMIN`, `MANAGER`, and `DEVELOPER`.
- **Workspaces & Team Invitations**: Multi-tenant workspace partitioning.

### 2. Project & Task Management
- **Interactive Kanban Board**: `To Do`, `In Progress`, and `Completed` columns with status flows.
- **Task Prioritization & Due Dates**: Low, Medium, High, and Urgent (P0) flags.
- **Granular Comments & Discussions**: Real-time comment threads per task.

### 3. Real-Time Collaboration
- **WebSocket Protocol**: Built with Socket.IO for instant task status changes, assignments, and board updates.
- **Room-based Scoping**: Socket events scoped to specific project channels (`project:<id>`).

### 4. Production Backend Engineering
- **Prisma Transactions (`$transaction`)**: Atomic operations across user, team, task, and activity log creations.
- **Redis Cache-Aside**: High-frequency queries (team lists, memberships) cached with automatic TTL invalidation.
- **Centralized Error Handling**: Standardized HTTP status codes via custom operational errors (`NotFoundError`, `UnauthorizedError`, `ForbiddenError`, `ConflictError`).
- **Strict Zod Validations**: Request schema enforcement.
- **Security Hardening**: `helmet`, `cors`, and IP rate-limiting (`express-rate-limit`).

### 5. DevOps & Cloud Ready
- **Multi-Stage Dockerfiles**: Lightweight, secure container images.
- **Docker Compose**: Orchestrates PostgreSQL 16, Redis 7, Backend, Frontend, and Nginx.
- **GitHub Actions CI/CD**: Automated linting, Prisma client generation, Supertest testing, container build, and deployment to AWS EC2.

---

## 🛠 Local Development Setup

### Prerequisites
- Node.js >= 20.x
- Docker & Docker Compose (or local PostgreSQL & Redis)

### Quick Start with Docker Compose
```bash
# Clone the repository
git clone https://github.com/your-username/devflow.git
cd devflow

# Start all services (PostgreSQL, Redis, Backend, Frontend, Nginx)
docker compose up --build
```
Access the application at `http://localhost`.

### Running Locally without Docker
#### Backend:
```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npm run dev
```

#### Frontend:
```bash
cd frontend
npm install
npm run dev
```
Access Vite dev server at `http://localhost:5173`.

---

## 🧪 Testing Suite
DevFlow includes automated integration and unit tests:
```bash
cd backend
npm test
```
Tests verify health check responses, unauthorized endpoint rejection, and bad payload validation.
