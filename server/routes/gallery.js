const express = require('express');

const router = express.Router();

// Public gallery (sample capsules for demo)
router.get('/', (req, res) => {
  const gallery = [
    { id: 'demo1', title: '毕业那天', content: '终于毕业了！感谢这四年来遇到的每一个人。', open_date: '2026-06-30', emotion: '🎓', status: 'ready' },
    { id: 'demo2', title: '给未来的自己', content: '希望一年后的你，已经实现了当初的梦想。', open_date: '2027-06-18', emotion: '📮', status: 'sealed' },
    { id: 'demo3', title: '第一次约会', content: '那家咖啡店的拿铁，和你一样甜。', open_date: '2026-12-25', emotion: '💕', status: 'sealed' },
    { id: 'demo4', title: '宝宝的第一次', content: '今天宝宝会叫妈妈了，录下来等你长大听。', open_date: '2036-06-18', emotion: '👶', status: 'sealed' }
  ];
  res.json({ capsules: gallery });
});

module.exports = router;
