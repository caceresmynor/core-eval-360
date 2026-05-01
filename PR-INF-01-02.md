# Pull Request – INF-01 & INF-02: Infraestructura Base

**Rama:** `feature/INF-01-02-setup`
**Autor:** Agente DevSecOps (Antigravity)
**Fecha:** 2026-04-30

---

## 📌 Resumen

Se crean los **cimientos de infraestructura** del proyecto Core Eval 360 sin código de aplicación ni dependencias pesadas. Esto permite que cualquier miembro del equipo clone el repo, ejecute `docker compose up` y tenga un ambiente de desarrollo funcional.

---

## ✅ Tareas Cubiertas

| Tarea  | Descripción | Estado |
|--------|-------------|--------|
| INF-01 | Inicializar monorepo, `docker-compose.yml` base con PostgreSQL, red interna y volúmenes persistentes | ✔️ Implementada |
| INF-02 | Crear `Dockerfile` optimizados para Backend (Node.js) y Frontend (Next.js) | ✔️ Implementada |

---

## 📂 Archivos Creados / Modificados

### Nuevos
| Archivo | Propósito |
|---------|-----------|
| `docker-compose.yml` | Orquestación de servicios: **db** (PostgreSQL 15-alpine), **backend** (KeystoneJS), **frontend** (Next.js). Red bridge `core-network`, volumen persistente `pgdata`. |
| `backend/package.json` | Manifiesto Node.js mínimo con scripts para KeystoneJS (`dev`, `build`, `start`, `postinstall`). |
| `backend/Dockerfile` | Build multi-stage (3 etapas): deps → build → runner. Imagen Alpine, usuario no-root, expone puerto 3000. |
| `backend/.dockerignore` | Excluye `node_modules`, `.keystone`, etc. del contexto de build. |
| `frontend/package.json` | Manifiesto Node.js mínimo con scripts para Next.js (`dev`, `build`, `start`, `lint`). |
| `frontend/Dockerfile` | Build multi-stage (3 etapas): deps → build → runner. Usa output standalone de Next.js, usuario no-root, expone puerto 3000 (mapeado a 3001 en compose). |
| `frontend/.dockerignore` | Excluye `node_modules`, `.next`, etc. del contexto de build. |
| `.env.example` | Plantilla de variables de entorno requeridas (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `NODE_ENV`). |
| `.gitignore` | Ignora `node_modules`, `.env`, builds y artefactos de IDE. |

### Modificados
| Archivo | Cambio |
|---------|--------|
| `backlog.md` | INF-01 e INF-02 movidas de "📋 To-Do" a "🚀 En Progreso" con referencia a la rama `feature/INF-01-02-setup`. |

---

## 🏗️ Decisiones de Arquitectura

1. **Multi-stage builds:** Reducen el tamaño de las imágenes de producción y separan claramente las etapas de instalación, compilación y ejecución.
2. **Usuario no-root en contenedores:** Ambos Dockerfiles crean un `appuser` (UID 1001) siguiendo las mejores prácticas de seguridad.
3. **Healthcheck en PostgreSQL:** El servicio `db` tiene un healthcheck con `pg_isready` para que el backend solo arranque cuando la base de datos esté lista (`condition: service_healthy`).
4. **Variables de entorno seguras:** Las credenciales de la base de datos se inyectan vía `.env` (no hardcoded). `POSTGRES_PASSWORD` es obligatorio (`?`).
5. **Red bridge dedicada:** Todos los servicios se comunican a través de `core-network`, aislados del host.
6. **Sin dependencias pesadas instaladas:** Los `package.json` solo tienen scripts; la instalación de KeystoneJS, Next.js y librerías se hará en las tareas BACK-01 y FRONT-01.

---

## 🧪 Cómo Verificar

```bash
# 1. Clonar y cambiar a la rama
git checkout feature/INF-01-02-setup

# 2. Revisar estructura
tree -I node_modules

# 3. Validar sintaxis del docker-compose
docker compose config

# 4. Levantar solo la base de datos como prueba rápida
cp .env.example .env
docker compose up db -d
docker compose ps   # debería aparecer healthy tras ~15s
docker compose down -v
```

---

## 📝 Notas para el Supervisor

- Las tareas permanecen en **"🚀 En Progreso"** hasta que el Supervisor las apruebe y las mueva a **"✅ Completadas"**.
- No se ejecutó `npm install` — eso ocurrirá al abordar BACK-01 y FRONT-01.
- Los Dockerfiles están listos para funcionar una vez que se agreguen las dependencias reales.
