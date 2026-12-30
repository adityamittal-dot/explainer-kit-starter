# Everything the kit needs, already installed. Build once: docker build -t explainer-kit .
FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates ffmpeg espeak-ng \
    libnss3 libdbus-1-3 libatk1.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 libxcomposite1 \
    libxdamage1 libatk-bridge2.0-0 libpango-1.0-0 libcairo2 libcups2 \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y --no-install-recommends nodejs \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /kit
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY render/package.json render/package-lock.json render/
RUN cd render && npm ci && npx remotion browser ensure
COPY . .
ENTRYPOINT ["python", "kit.py"]
CMD ["doctor"]
