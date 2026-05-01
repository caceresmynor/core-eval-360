# Backlog del Proyecto: Core Eval 360 (SaaS Base)

## 📋 Tareas Pendientes (To-Do)

### 🏗️ INFRAESTRUCTURA & DEVOPS
*(INF-01 e INF-02 movidas a 🚀 En Progreso)*

### 🗄️ BASES DE DATOS & BACKEND (KeystoneJS)
*(BACK-01, BACK-02 y BACK-03 movidas a 🚀 En Progreso)*

### 🎨 FRONTEND (Next.js)
- [ ] **FRONT-01:** Inicializar Next.js (App Router). Configurar Tailwind y Tremor. Conectar Apollo Client al backend.
- [ ] **FRONT-02:** Crear sistema de autenticación básico (Login/Magic Links).
- [ ] **FRONT-03:** Desarrollar Vista de Evaluación Dual (Toggle: Vista Matriz vs. Vista Individual).

### 🛡️ QA & SEGURIDAD
- [ ] **SEC-01:** Configurar roles y control de acceso (RBAC) en Keystone (Nadie puede ver datos de otro `Tenant`).

## 🚀 En Progreso (Doing)

- [ ] **BACK-03:** Crear endpoint custom `POST /api/import` para ingesta de Excel usando la librería `xlsx`. → `feature/BACK-03-excel-import`

---
*(El agente debe colocar aquí la tarea actual y la rama en la que está trabajando)*

## ✅ Completadas (Done)
*(El Supervisor moverá las tareas aquí tras aprobar el código)*

- [ ] **INF-01:** Inicializar monorepo, crear `docker-compose.yml` base para PostgreSQL, red interna y volúmenes persistentes. → `feature/INF-01-02-setup`
- [ ] **INF-02:** Crear `Dockerfile` optimizados para Backend (Node.js) y Frontend (Next.js). → `feature/INF-01-02-setup`
- [ ] **BACK-01:** Inicializar proyecto KeystoneJS. Definir esquemas SaaS Multi-Tenant (`Tenant`, `User`, `Competency`, `Question`, `Project`, `Assignment`, `Answer`). → `feature/BACK-01-02-keystone-setup`
- [ ] **BACK-02:** Crear script de `seed-data.ts` con datos ficticios genéricos para pruebas. → `feature/BACK-01-02-keystone-setup`