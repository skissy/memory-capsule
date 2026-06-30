# 记忆胶囊 Memory Capsule

封存此刻的感动，交给未来的自己。让AI为你的回忆赋予永恒的仪式感。

## 项目简介

记忆胶囊是一个基于 AI 的回忆封存与展示平台，让用户能够将珍贵的记忆以数字化的方式保存，设定未来的开启日期，在特定时刻重温过去的感动。

**TRAE AI 创造力大赛参赛作品**

## 核心功能

- **多模态记录**：支持文字、照片等多种形式的记忆封存
- **AI 视觉化**：调用大语言模型，根据记忆的标题、内容与情感，为每个胶囊实时生成专属的渐变色彩与中文主题词（如「海日暮光」「青春远行」），让每段回忆都拥有独一无二的外观
- **定时开启**：设定未来的开启日期，到期自动提醒
- **情感重温**：配合专属动画和情感分析，让回忆以最温暖的方式重现
- **隐私安全**：用户认证 + 加密存储，只有你能开启自己的胶囊
- **用户系统**：注册/登录，个人胶囊管理面板

## 快速开始

### 环境要求

- Node.js >= 18（AI 视觉化功能依赖内置 `fetch`）
- npm

### 安装与运行

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量（AI 功能与 JWT 密钥）
cp .env.example .env
#   然后编辑 .env 填入：
#   LLM_API_KEY     你的 SiliconFlow / OpenAI 兼容 API Key
#   LLM_BASE_URL    LLM 服务地址（默认 https://api.siliconflow.cn/v1）
#   LLM_MODEL_NAME  模型名称
#   JWT_SECRET      随机密钥（可用 node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" 生成）
#   注意：.env 已被 .gitignore 忽略，不会提交到仓库

# 3. 启动服务器
npm start

# 4. 打开浏览器访问
# http://localhost:3000
```

## 项目结构

```
memory-capsule/
├── assets/                    # 静态资源（图片）
├── data/                      # 数据存储（自动生成）
│   ├── database.sqlite        # SQLite 数据库
│   └── uploads/               # 用户上传文件
├── public/                    # 前端文件
│   └── index.html             # 主页面（SPA 单页应用）
├── server/                    # 后端模块
│   ├── config.js              # 配置文件（含 LLM 配置）
│   ├── db.js                  # 数据库初始化与操作
│   ├── middleware/
│   │   └── auth.js            # JWT 认证中间件
│   ├── services/
│   │   └── llm.js             # LLM 服务（AI 视觉化生成）
│   └── routes/
│       ├── auth.js            # 用户认证路由
│       ├── capsules.js        # 胶囊 CRUD 路由
│       ├── gallery.js         # 公开胶囊广场路由
│       ├── stats.js           # 统计路由
│       ├── upload.js          # 文件上传路由
│       ├── shared.js          # 分享路由
│       └── ai.js              # AI 视觉化路由
├── server.js                  # 服务器入口
├── package.json               # 项目配置
├── memory-capsule.html        # 原始静态展示页
├── README.md                  # 项目说明（中文）
└── README.en.md               # 项目说明（英文）
```

## 技术栈

### 后端
- **Node.js + Express** - Web 服务器与 REST API
- **sql.js** - 纯 JavaScript SQLite 数据库
- **bcryptjs** - 密码加密
- **jsonwebtoken** - JWT 用户认证
- **multer** - 文件上传处理
- **cors** - 跨域支持
- **dotenv** - 环境变量管理
- **LLM（SiliconFlow / OpenAI 兼容）** - AI 视觉化：根据记忆内容生成专属渐变色彩与主题词

### 前端
- **HTML5 + CSS3 + JavaScript (ES6+)** - 原生 SPA 单页应用
- **Google Fonts** - 字体
- **响应式设计** - 支持桌面端和移动端

## API 接口

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| POST | `/api/auth/register` | 用户注册 | - |
| POST | `/api/auth/login` | 用户登录 | - |
| GET  | `/api/auth/me` | 获取当前用户 | 需要 |
| POST | `/api/capsules` | 创建胶囊 | 需要 |
| GET  | `/api/capsules` | 获取我的胶囊列表 | 需要 |
| GET  | `/api/capsules/:id` | 获取胶囊详情 | 需要 |
| POST | `/api/capsules/:id/open` | 开启胶囊 | 需要 |
| DELETE | `/api/capsules/:id` | 删除胶囊 | 需要 |
| POST | `/api/upload` | 上传图片 | 需要 |
| GET  | `/api/gallery` | 公开胶囊广场 | - |
| GET  | `/api/stats` | 统计数据 | - |
| POST | `/api/ai/visual` | AI 生成专属外观（渐变色+主题词） | 需要 |

## 使用流程

1. **注册/登录**：创建账号，开始封存你的记忆
2. **记录记忆**：写下你想封存的话，上传照片。选择情感标签。
3. **设定时光**：选择胶囊的开启日期——生日、纪念日、或是随便一个未来的日子。
4. **等待惊喜**：胶囊会被安全封存。当日期到来，回忆将以最美的方式重现。

## 许可证

MIT License

---

用 AI 打造 - 世界很大，放手去造
