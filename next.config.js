const path = require('path');
/** PREVIEW=1 troca o Firebase por um banco em memória (só para tirar prints de QA). Em produção/build normal o config é o padrão. */
module.exports = {
  reactStrictMode: true,
  webpack: (config) => {
    if (process.env.PREVIEW) {
      for (const m of ['app', 'auth', 'database']) config.resolve.alias[`firebase/${m}`] = path.resolve(__dirname, `scripts/preview/firebase-${m}.ts`);
    }
    return config;
  },
};
