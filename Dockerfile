FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY public ./public
RUN gzip -9k public/index.wasm public/index.pck public/index.js
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
