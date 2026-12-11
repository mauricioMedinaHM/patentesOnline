import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  outputFileTracingIncludes: {
    "/api/game": ["./lib/lexicon/es.txt.br"],
  },
};

export default config;
