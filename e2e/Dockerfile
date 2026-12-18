FROM mcr.microsoft.com/playwright:v1.56.1-noble
WORKDIR /tests
COPY package*.json ./
RUN npm ci
COPY *.js ./
CMD ["npx", "playwright", "test", "review.spec.js", "--workers=1", "--reporter=list"]
