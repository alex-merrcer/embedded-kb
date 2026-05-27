# 嵌入式工程师知识库 (Embedded KB)

个人嵌入式工程师学习知识库，基于 VitePress 构建的本地文档网站。

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run docs:dev

# 构建静态文件
npm run docs:build

# 预览构建结果
npm run docs:preview
```

## 知识库结构

| 目录 | 内容 |
|------|------|
| `guide/` | 入门指南、学习路线、环境搭建 |
| `hardware/` | 电阻、电容、电感、二极管、MOSFET 等 |
| `instruments/` | 万用表、示波器、逻辑分析仪、烙铁 |
| `c-language/` | 指针、内存模型、volatile、位操作等 |
| `data-structures/` | 环形缓冲区、队列、状态机等 |
| `stm32/` | GPIO、定时器、UART、DMA、低功耗等 |
| `esp32/` | WiFi、BLE、FreeRTOS、OTA 等 |
| `protocols/` | UART、I2C、SPI、CAN、USB、MQTT 等 |
| `debug-playbooks/` | HardFault、启动失败、通信故障等 |
| `code-templates/` | 状态机、中断处理、驱动模板等 |
| `interview/` | C 语言、嵌入式系统、协议面试题 |
| `flashcards/` | 速记卡，快速复习关键概念 |

## 内容状态说明

每篇文章头部包含状态标记：

- **ai-draft** — AI 生成内容，未经验证
- **needs-datasheet** — 涉及具体芯片参数，需要 datasheet 验证
- **verified** — 经过验证的内容

## 维护说明

使用 Claude Code 维护本知识库时，请参考 `CLAUDE.md` 中的规范。
