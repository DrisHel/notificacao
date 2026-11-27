import { createPrismaApplication, getServerPort } from './composition.js';

const port = getServerPort();
const application = createPrismaApplication();

const server = application.app.listen(port, () => {
  console.log(`Projeto rodando em http://localhost:${port}`);
});

server.on('error', (error) => {
  console.error(`Não foi possível iniciar o servidor na porta ${port}:`, error.message);
  process.exitCode = 1;
});
