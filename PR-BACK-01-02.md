# Pull Request – BACK-01 & BACK-02: Configuración de KeystoneJS y Modelos Multi-Tenant

**Rama:** `feature/BACK-01-02-keystone-setup`
**Autor:** Agente DevSecOps (Antigravity)
**Fecha:** 2026-04-30

---

## 📌 Resumen

Se ha inicializado el backend con **KeystoneJS 6** y **TypeScript**. Se definieron los 7 modelos principales para la arquitectura Multi-Tenant del SaaS "Core Eval 360", asegurando relaciones bidireccionales y listas configuradas para exponer una API GraphQL. Además, se creó un script `seed-data.ts` para facilitar el poblamiento rápido de datos en entornos de desarrollo.

---

## ✅ Tareas Cubiertas

| Tarea  | Descripción | Estado |
|--------|-------------|--------|
| BACK-01 | Inicializar KeystoneJS. Definir esquemas SaaS Multi-Tenant | ✔️ Implementada |
| BACK-02 | Crear script `seed-data.ts` con datos ficticios | ✔️ Implementada |

---

## 📂 Archivos Creados / Modificados

| Archivo | Propósito |
|---------|-----------|
| `backend/package.json` | Se instalaron dependencias core: `@keystone-6/core`, `typescript`, `@prisma/client`, `ts-node`, `dotenv`. |
| `backend/tsconfig.json` | Configuración estandarizada para compilación de TypeScript en modo CommonJS/Node. |
| `backend/schema.ts` | Contiene los 7 modelos (`Tenant`, `User`, `Competency`, `Question`, `Project`, `Assignment`, `Answer`) con todas sus relaciones bidireccionales definidas usando el API de KeystoneJS. |
| `backend/keystone.ts` | Archivo central que levanta KeystoneJS conectándose a PostgreSQL vía `process.env.DATABASE_URL` sobre el puerto 3000. |
| `backend/seed-data.ts` | Script que inserta 1 Tenant, 5 Users, 2 Competencies, 4 Questions, 1 Project y 10 Assignments cruzados. |
| `backlog.md` | Actualizado para mover las tareas a "🚀 En Progreso". |

---

## 🏗️ Decisiones de Arquitectura y Esquema Relacional

1. **Multi-Tenant (`Tenant`)**: Es el nodo principal. Un `Tenant` tiene múltiples `User`, `Project`, y `Competency`. Todo se asocia al `Tenant` para asegurar que más adelante (en SEC-01) podamos implementar Access Control basado en el ID del `Tenant` para aislar los datos.
2. **Asignaciones 360 (`Assignment`)**: El centro del modelo de evaluación. Un `Assignment` vincula un `Project` con un Evaluador (`evaluator: User`) y un Evaluado (`evaluatee: User`).
3. **Preguntas y Competencias**: Una `Competency` engloba varias `Question`. Esto facilita la visualización de la matriz de resultados promediada por competencia.
4. **Respuestas (`Answer`)**: Asociadas a un `Assignment`, a la `Question` que responden, y guardan un valor numérico (`ratingValue`) o un valor de texto (`textValue`).
5. **Autenticación (Futuro)**: El campo `password` del `User` usa el field type nativo de KeystoneJS, preparándose para integrar `@keystone-6/auth` en futuras iteraciones.

---

## 🧪 Cómo Verificar

Para probar esta rama sin chocar con la base de datos actual (o levantando la nueva DB en docker):

```bash
# 1. Levantar la base de datos en Docker (si no está arriba)
docker compose up db -d

# 2. Entrar a backend e instalar (si no se hizo)
cd backend
npm install

# 3. Generar base de datos y correr Keystone UI
npm run dev
# -> Ve a http://localhost:3000 y verás el Admin UI vacío

# 4. En otra terminal, ejecutar el Seed:
npx ts-node seed-data.ts
# -> Verás "Seed data inserted successfully!"
# -> Refresca el Admin UI y verás todos los datos poblados.
```

---

## 📝 Notas para el Supervisor

- Por defecto `access: allowAll` fue usado temporalmente en `schema.ts`. Las políticas de control de acceso granulares se implementarán en la tarea `SEC-01`.
- Puedes pasar estas tareas a **✅ Completadas** si apruebas la estructura y relaciones.
