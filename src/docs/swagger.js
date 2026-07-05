const swaggerJSDoc = require('swagger-jsdoc');
const { config } = require('../config');

const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'Chat Application API Documentation',
    version: '1.0.0',
    description: 'Detailed production-grade API specs for our real-time chat application',
  },
  servers: [
    {
      url: `http://localhost:${config.port}/api/v1`,
      description: 'Local Development Server',
    },
  ],    
};

const options = {
  swaggerDefinition,
  apis: ['src/routes/v1/*.js', 'src/docs/*.yml'],
};

const swaggerSpec = swaggerJSDoc(options);

module.exports = swaggerSpec;
