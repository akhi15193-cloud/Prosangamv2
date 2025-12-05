#!/usr/bin/env bash
# Build the React frontend for production on each deploy.
set -e

echo "Running frontend build in postdeploy hook..."

FRONTEND_DIR="/var/app/current/frontend/frontend"
cd "$FRONTEND_DIR"

# Always fresh install so we don't rely on zipped node_modules from local dev
rm -rf node_modules

echo "Installing frontend dependencies (including dev)..."
# Ensure devDependencies like Vite are installed
npm install --omit=dev=false

echo "Building frontend with npx vite..."
npx vite build

echo "Frontend build completed."
