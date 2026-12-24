# Buyer Outreach Dashboard (MERN)

Starter MERN project for managing buyer discovery and outreach.

## Project Structure

```text
client/
  .env.example
  vite.config.js
  src/
    api/          # Axios instance and endpoint helpers
    components/   # Sidebar, Layout, StatCard
    pages/        # Dashboard, Buyers, Campaigns, Settings, NotFound
server/
  .env.example
  server.js       # Entry point (loads env, connects MongoDB, starts HTTP server)
  src/
    app.js        # Express app, CORS, JSON parser, routes, error handler
    config/       # Mongoose DB connection
    models/       # Mongoose schemas (Buyer)
    services/     # Business logic / database queries
    controllers/  # Route handlers
    routes/       # API route definitions (/api/health, /api/buyers)
    middleware/   # asyncHandler, notFound, central errorHandler
    utils/        # ApiError
```

## Getting Started

1. **Copy environment files**
   ```powershell
   Copy-Item server\.env.example server\.env
   Copy-Item client\.env.example client\.env
   ```
   Update `MONGO_URI` in `server/.env` to point at your local or Atlas MongoDB instance.

2. **Install dependencies**
   ```powershell
   npm run install:all
   ```

3. **Run in development** (in two terminals)
   ```powershell
   npm run dev:server
   npm run dev:client
   ```

   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000/api`
   - Health check: `http://localhost:5000/api/health`

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server and MongoDB connection status |
| `GET` | `/api/buyers` | List buyers (supports `?status=` and `?search=`) |
| `GET` | `/api/buyers/stats` | Aggregated buyer counts by status |
| `GET` | `/api/buyers/:id` | Get a single buyer |
| `POST` | `/api/buyers` | Create a buyer |
| `PATCH` | `/api/buyers/:id` | Update a buyer |
| `DELETE` | `/api/buyers/:id` | Delete a buyer |
