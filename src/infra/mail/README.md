# `src/infra/mail/` — Adaptadores de correo

Reservado para **SEC-01** (envío de Magic Links) y fases futuras (recordatorios).

- Implementan el puerto `IMailer` de `src/domain/ports/`.
- Proveedor intercambiable (HTTP API compatible con Workers y Node.js 22).
- Nunca registrar en logs el destinatario, el enlace ni el token.
- Modo demo: preview de Magic Links sin envío real, solo en entornos no productivos.
