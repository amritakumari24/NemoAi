import 'dotenv/config';

import { createApp } from './app.js';
import { loadEnvironment } from './config/env.js';
import {
  connectToDatabase,
  disconnectFromDatabase,
} from './database/connection.js';

async function startServer(): Promise<void> {
  const environment = loadEnvironment();
  try {
    await connectToDatabase(environment.MONGODB_URI);
  } catch (error) {
    await disconnectFromDatabase();
    throw error;
  }

  const server = createApp(environment).listen(
    environment.PORT,
    '0.0.0.0',
    () => {
      console.info(`Nemo AI backend listening on port ${environment.PORT}`);
    },
  );

  const shutdown = (signal: NodeJS.Signals) => {
    console.info(`Received ${signal}; shutting down.`);
    server.close((error?: Error) => {
      if (error) {
        console.error('HTTP server shutdown failed', error.name);
        process.exitCode = 1;
      }

      void disconnectFromDatabase().catch((disconnectError: unknown) => {
        console.error(
          'MongoDB disconnect failed',
          disconnectError instanceof Error ? disconnectError.name : 'UnknownError',
        );
        process.exitCode = 1;
      });
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  server.on('error', (error: Error) => {
    console.error('HTTP server failed', error.name);
    process.exitCode = 1;
    void disconnectFromDatabase().catch((disconnectError: unknown) => {
      console.error(
        'MongoDB disconnect failed',
        disconnectError instanceof Error ? disconnectError.name : 'UnknownError',
      );
      process.exitCode = 1;
    });
  });
}

void startServer().catch((error: unknown) => {
  console.error(
    'Backend startup failed',
    error instanceof Error ? error.name : 'UnknownError',
  );
  process.exitCode = 1;
});
