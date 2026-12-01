import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  /* config options here */
  // Gera um servidor mínimo em .next/standalone para a imagem Docker de produção.
  output: "standalone",
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // fixa a raiz aqui: evita que o lockfile duplicado da pasta pai
    // faça o Next inferir a raiz errada e não carregar o .env.local
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
