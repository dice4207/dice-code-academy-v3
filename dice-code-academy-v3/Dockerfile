FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY server/package.json server/package-lock.json ./server/
RUN npm ci --omit=dev --prefix server

COPY server/src ./server/src
COPY server/resources ./server/resources
COPY client/src/curriculum.js client/src/cohortSchedule.js client/src/taskFlowLabs.js client/src/githubPullRequest.js ./client/src/

CMD ["node", "server/src/index.js"]
