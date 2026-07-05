const express = require('express');
const ApiResponse = require('../../utils/apiResponse');

const router = express.Router();

/**
 * @openapi
 * /health:
 *   get:
 *     summary: Get health status of the API
 *     description: Returns uptime, status message, timestamp, and memory usage.
 *     tags:
 *       - Health
 *     responses:
 *       200:
 *         description: System is healthy
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: System is healthy
 *                 data:
 *                   type: object
 *                   properties:
 *                     uptime:
 *                       type: number
 *                     status:
 *                       type: string
 *                     timestamp:
 *                       type: string
 *                     env:
 *                       type: string
 *                     memoryUsage:
 *                       type: object
 */
router.get('/', (req, res) => {
  const healthInfo = {
    uptime: process.uptime(),
    status: 'OK',
    timestamp: new Date(),
    env: process.env.NODE_ENV,
    memoryUsage: process.memoryUsage(),
  };

  return ApiResponse.success(res, healthInfo, 'System is healthy');
});

module.exports = router;
