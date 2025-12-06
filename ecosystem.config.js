module.exports = {
  apps : [
    {
      name: "backend-api",
      script: "./server/server.js",
      env: {
        NODE_ENV: "development",
        PORT: 5000
      }
    },
    {
      name: "frontend-ui",
      cwd: "./client",      // Go into client folder
      script: "npm",        // Run npm command
      args: "run dev -- --host", // Command: npm run dev -- --host
      env: {
        NODE_ENV: "development"
      }
    }
  ]
}
