const express = require('express');
const { queryOne } = require('../db');

const router = express.Router();

// Stats
router.get('/', (req, res) => {
  const userCount = queryOne('SELECT COUNT(*) as count FROM users');
  const capsuleCount = queryOne('SELECT COUNT(*) as count FROM capsules');
  res.json({
    users: userCount?.count || 0,
    capsules: capsuleCount?.count || 0
  });
});

module.exports = router;
