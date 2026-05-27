# 速记卡总览

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：速记卡是碎片化复习的最佳工具，帮助你在短时间内强化关键知识点的记忆。

## 如何使用速记卡

速记卡的核心理念是"间隔重复"——在即将遗忘时复习，记忆效果最佳。建议按照以下方式使用：

**日常复习（每天 10-15 分钟）**

随机抽取 3-5 张速记卡，尝试不看答案回忆要点。对于记不住的卡片，标记为"待加强"，第二天优先复习。

**面试前突击（面试前 1-2 天）**

按主题集中复习所有速记卡，重点关注标记为"待加强"的卡片。结合面试题库中的详细解释加深理解。

**自测方法**

看标题，尝试口述核心概念和关键参数。能流畅说出 80% 以上的内容，说明掌握良好；低于 60% 需要重新学习对应主题。

## 速记卡索引

| 主题 | 文件 | 关键词 |
|------|------|--------|
| volatile/const/static | [volatile-const-static.md](volatile-const-static.md) | 编译器优化、只读、作用域 |
| 中断优先级 | [interrupt-priority.md](interrupt-priority.md) | NVIC、抢占、分组 |
| HAL 库 vs LL 库 | [hal-vs-ll.md](hal-vs-ll.md) | 抽象层、性能、开发效率 |
| 看门狗 | [watchdog.md](watchdog.md) | IWDG、WWDG、喂狗 |
| UART 参数 | [uart-params.md](uart-params.md) | 波特率、数据位、校验 |
| I2C 地址与速率 | [i2c-addr-speed.md](i2c-addr-speed.md) | 7 位地址、100kHz、400kHz |
| SPI 模式 | [spi-modes.md](spi-modes.md) | CPOL、CPHA、Mode 0-3 |
| RC 时间常数 | [rc-time-const.md](rc-time-const.md) | tau=RC、滤波、充电曲线 |
| 电阻分压 | [voltage-divider.md](voltage-divider.md) | Vout 公式、负载效应 |
| 上拉下拉 | [pull-up-down.md](pull-up-down.md) | 浮空输入、默认电平 |
| CAN 帧格式 | [can-frame.md](can-frame.md) | 标准帧、扩展帧、仲裁 |
| ESP32 WiFi 模式 | [esp32-wifi-mode.md](esp32-wifi-mode.md) | STA、AP、重连 |

## 复习建议

- **先理解再记忆**：速记卡用于巩固已理解的知识，不适合学习全新概念
- **结合代码实践**：每个知识点尽量写一段小代码验证，加深印象
- **建立知识网络**：注意卡片之间的关联，如 UART 波特率与时钟精度的关系
- **定期更新**：随着学习深入，补充自己的理解和经验到速记卡中

## 面试问题

1. 你通常如何准备嵌入式技术面试？如何平衡深度学习和广度复习？
2. 如果让你设计一套嵌入式知识速记系统，你会包含哪些类别？
