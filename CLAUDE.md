# 嵌入式知识库维护规范

## 项目概述

这是一个基于 VitePress 的个人嵌入式工程师知识库，内容以 Markdown 文件组织。

## 目录结构

```
docs/
├── index.md              # 首页
├── guide/                # 入门指南
├── hardware/             # 硬件基础（电阻、电容、半导体、电源）
├── instruments/          # 仪器工具（万用表、示波器、逻辑分析仪）
├── c-language/           # C 语言（指针、内存、volatile、位操作）
├── data-structures/      # 数据结构（环形缓冲区、队列、状态机）
├── stm32/                # STM32（GPIO、定时器、UART、DMA）
├── esp32/                # ESP32（WiFi、BLE、FreeRTOS、OTA）
├── protocols/            # 通信协议（UART、I2C、SPI、CAN、USB、MQTT）
├── debug-playbooks/      # 调试手册（HardFault、启动失败、通信故障）
├── code-templates/       # 代码模板（状态机、ISR、驱动模板）
├── interview/            # 面试题库
└── flashcards/           # 速记卡
```

## 文章模板

每篇知识文章必须包含以下部分：

```markdown
# 主题名称

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：用一句话概括这个概念。

## 它解决什么问题？

解释核心问题和动机。

## 嵌入式常见场景

列举 2-3 个实际应用场景。

## 最小代码/电路示例

提供可运行的最小示例。

## 常见错误

列出 3-5 个初学者常犯的错误。

## 调试方法

如何验证和排查问题。

## 面试问题

2-3 个常见面试问题及简答。

## 相关链接

- [相关主题](../path/to/topic)
```

## 状态标记规则

- **ai-draft**: 所有 AI 直接生成、未经来源验证的内容
- **needs-datasheet**: 涉及具体芯片寄存器、引脚、电气参数时标记
- **verified**: 经过 datasheet 或实测验证的内容

禁止编造具体芯片参数。不确定的参数必须标记为"需要 datasheet 验证"。

## 侧边栏配置

添加新文章时，需要同步更新 `docs/.vitepress/config.mts` 中的 `sidebar` 配置。

## 命名规范

- 文件名使用小写英文 + 连字符：`ring-buffer.md`
- 目录名使用小写英文 + 连字符：`c-language/`
- 文章标题使用中文

## 代码示例规范

- 代码必须是最小可运行示例
- C 语言代码需包含必要的 `#include`
- 硬件描述需注明适用的芯片型号
- 涉及寄存器操作时必须标注"需要 datasheet 验证"

## 本地开发

```bash
npm run docs:dev    # 启动开发服务器
npm run docs:build  # 构建
npm run docs:preview # 预览
```

## 添加新文章流程

1. 在对应目录创建 `.md` 文件
2. 按照文章模板填写内容
3. 在 `config.mts` 的 sidebar 中添加链接
4. 设置正确的状态标记
5. 添加相关文章的交叉链接
