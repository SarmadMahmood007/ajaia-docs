import type { NextConfig } from "next";

const config: NextConfig = {
  // These load files or native-style assets at runtime, so they must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg", "mammoth", "happy-dom"],
  poweredByHeader: false,
};

export default config;
