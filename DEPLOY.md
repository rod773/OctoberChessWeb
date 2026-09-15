# Deploy Guide - OctoberChess with Python Stockfish Backend

## Architecture
```
┌──────────────────────────┐         ┌──────────────────────────┐
│  Vercel (Frontend)       │   API   │  Railway (Backend)       │
│  october-chess-web.      │ ◄─────► │  Python + Stockfish      │
│  vercel.app              │         │  your-app.up.railway.app │
└──────────────────────────┘         └──────────────────────────┘
```

## Step 1: Deploy Backend to Railway

1. Go to [railway.app](https://railway.app) and sign in with GitHub
2. Click "New Project" → "Deploy from GitHub repo"
3. Select `rod773/OctoberChessWeb`
4. In settings, set:
   - **Root Directory**: `python_chess`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `python server.py --engine /usr/bin/stockfish`
5. Add environment variable:
   - `STOCKFISH_PATH` = `/usr/bin/stockfish`
6. Deploy and get your URL (e.g., `https://chess-api.up.railway.app`)

## Step 2: Configure Frontend Environment Variables

In Vercel dashboard for your project, add:

```
NEXT_PUBLIC_CHESS_API_URL=https://your-railway-app.up.railway.app
NEXT_PUBLIC_CHESS_WS_URL=wss://your-railway-app.up.railway.app
```

## Step 3: Deploy Frontend to Vercel

```bash
vercel --prod
```

## Step 4: Test

1. Open https://october-chess-web.vercel.app/
2. The frontend will auto-detect the Python backend
3. Play against Stockfish running on Railway!

## Alternative: Deploy Backend to Render (Free)

1. Go to [render.com](https://render.com)
2. New → Web Service → Connect GitHub repo
3. Settings:
   - **Root Directory**: `python_chess`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `python server.py --engine /usr/bin/stockfish`
4. Add env var: `STOCKFISH_PATH` = `/usr/bin/stockfish`
5. Deploy

## Alternative: Deploy Backend to Fly.io (Free)

```bash
cd python_chess
fly launch
fly deploy
```

## Local Development

```bash
# Terminal 1: Start Python backend
pip install -r python_chess/requirements.txt
python python_chess/server.py --engine /path/to/stockfish

# Terminal 2: Start Next.js frontend
npm run dev
```

The frontend auto-detects if backend is available:
- Backend running → Uses Python Stockfish (stronger)
- Backend offline → Falls back to WASM (works offline)
