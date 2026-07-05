const request = require('supertest');
const app = require('../src/app');

describe('Health Check API', () => {
  it('should return 200 OK and valid health details', async () => {
    const res = await request(app)
      .get('/api/v1/health')
      .expect(200);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('message', 'System is healthy');
    expect(res.body).toHaveProperty('data');
    expect(res.body.data).toHaveProperty('status', 'OK');
    expect(res.body.data).toHaveProperty('uptime');
    expect(res.body.data).toHaveProperty('timestamp');
  });

  it('should return 404 Route Not Found for invalid endpoints', async () => {
    const res = await request(app)
      .get('/api/v1/invalid-route-xyz')
      .expect(404);

    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('message', 'Route not found');
  });
});
