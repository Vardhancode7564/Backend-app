const express = require('express');
const healthRoutes = require('./health.routes');

const router = express.Router();

// Define all routes here
const routes = [
  {
    path: '/health',
    route: healthRoutes,
  },
];

// Mount all version 1 routes
routes.forEach((route) => {
  router.use(route.path, route.route);
});

module.exports = router;
