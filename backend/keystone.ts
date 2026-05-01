import { config } from '@keystone-6/core';
import { lists } from './schema';
import { createImportRouter } from './lib/importRouter';
import * as dotenv from 'dotenv';

dotenv.config();

export default config({
  db: {
    provider: 'postgresql',
    url:
      process.env.DATABASE_URL ||
      'postgres://coreeval:CHANGE_ME_IN_PRODUCTION@localhost:5432/coreeval360',
  },
  lists,
  server: {
    port: Number(process.env.PORT) || 3000,

    /**
     * extendExpressApp gives us access to the underlying Express instance
     * and a createContext factory *after* the DB is connected.
     *
     * Pattern: inject the Keystone context per-request via middleware so
     * any custom Express route can call context.sudo().query.* safely.
     */
    extendExpressApp(app, context) {
      // Middleware: create a per-request Keystone context and attach to req
      app.use('/api', async (req, res, next) => {
        // Usamos el contexto global y su método withRequest
        (req as any).keystoneContext = await context.withRequest(req, res);
        next();
      });

      // Mount the import router; it reads req.keystoneContext internally
      app.use('/api', createImportRouter());
    },
  },
});

