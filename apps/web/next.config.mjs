/** @type {import('next').NextConfig} */
export default {
  // The backend is reached through app/api/[...path]/route.ts, which reads
  // ORCHESTRATOR_URL when a request arrives (not at build time).
};
