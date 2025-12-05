ProSangam - Elastic Beanstalk Node.js bundle

What we added:
- Procfile: 'web: node backend/server.js'
- Root package.json that installs backend and frontend then builds the SPA, and starts the Node server.

Deploy notes:
- Platform: Node.js 18+ (works with Node.js 22 managed platform)
- Backend listens on process.env.PORT
- Frontend is built via `frontend/package.json` and can be served from backend if configured.