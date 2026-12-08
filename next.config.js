/** @type {import('next').NextConfig} */
const nextConfig = {
  // QA/E2E runs can set E2E_DIST_DIR to isolate their build + dev-server lock
  // so they can run alongside a normal `next dev` on another port.
  distDir: process.env.E2E_DIST_DIR || ".next",
  experimental: {
    // Next 16.4.3 defaults agentUpgrade to 'security', which makes `next dev`
    // stop once per process when run under an agent. QA sets
    // E2E_DISABLE_AGENT_NUDGE so Playwright's webServer can start reliably.
    agentUpgrade: process.env.E2E_DISABLE_AGENT_NUDGE ? false : "security",
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

module.exports = nextConfig;
