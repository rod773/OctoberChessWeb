FROM python:3.12-slim

# Install Stockfish
RUN apt-get update && apt-get install -y stockfish && \
    rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy requirements and install
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Expose port
EXPOSE 8000

# Environment
ENV STOCKFISH_PATH=/usr/bin/stockfish
ENV PYTHONUNBUFFERED=1

# Run server
CMD ["python", "server.py", "--engine", "/usr/bin/stockfish"]
